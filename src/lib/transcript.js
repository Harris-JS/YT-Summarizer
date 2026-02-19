const TRANSCRIPT_CACHE_PREFIX = 'transcript';

export const TRANSCRIPT_ERROR_CODES = {
  NO_VIDEO_ID: 'NO_VIDEO_ID',
  NO_CAPTIONS: 'NO_CAPTIONS',
  FETCH_FAILED: 'FETCH_FAILED',
  RATE_LIMITED: 'RATE_LIMITED',
};

export function createTranscriptError(code, message, details = {}) {
  return {
    code,
    message,
    details,
  };
}

function getStorageArea() {
  return globalThis?.chrome?.storage?.local ?? null;
}

function toCacheKey(videoId, lang) {
  return `${TRANSCRIPT_CACHE_PREFIX}:${videoId}:${lang}`;
}

async function readFromCache(videoId, lang) {
  const storage = getStorageArea();
  if (!storage || !videoId || !lang) return null;

  const key = toCacheKey(videoId, lang);
  const result = await storage.get(key);
  return result?.[key] ?? null;
}

async function writeToCache(videoId, lang, value) {
  const storage = getStorageArea();
  if (!storage || !videoId || !lang || !value) return;

  const key = toCacheKey(videoId, lang);
  await storage.set({ [key]: value });
}

function normalizeLanguageCode(value) {
  if (!value || typeof value !== 'string') return null;
  return value.toLowerCase();
}

export function resolveLanguagePreference(preferredLang) {
  const browserLanguages = [
    ...(Array.isArray(globalThis?.navigator?.languages) ? globalThis.navigator.languages : []),
    globalThis?.navigator?.language,
  ].filter(Boolean);

  const candidates = [preferredLang, ...browserLanguages, 'en']
    .map(normalizeLanguageCode)
    .filter(Boolean);

  const deduped = [];
  for (const code of candidates) {
    if (!deduped.includes(code)) deduped.push(code);
  }

  return deduped;
}

export function getCaptionTracksFromPlayerResponse(playerResponse) {
  return (
    playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? []
  );
}

export function selectCaptionTrack(captionTracks, preferredLanguages = []) {
  if (!Array.isArray(captionTracks) || captionTracks.length === 0) return null;

  const normalizedPreferences = preferredLanguages
    .map(normalizeLanguageCode)
    .filter(Boolean);

  for (const lang of normalizedPreferences) {
    const exactMatch = captionTracks.find(
      (track) => normalizeLanguageCode(track?.languageCode) === lang,
    );
    if (exactMatch) return exactMatch;

    const languageFamily = lang.split('-')[0];
    const familyMatch = captionTracks.find((track) => {
      const trackLang = normalizeLanguageCode(track?.languageCode);
      return trackLang && trackLang.split('-')[0] === languageFamily;
    });
    if (familyMatch) return familyMatch;
  }

  return captionTracks[0] ?? null;
}

function buildTimedTextUrl(baseUrl) {
  if (!baseUrl) return null;

  const parsed = new URL(baseUrl, globalThis?.location?.origin ?? 'https://www.youtube.com');
  parsed.searchParams.set('fmt', 'json3');
  return parsed.toString();
}

export function normalizeTranscriptSegmentsFromJson3(payload) {
  const events = Array.isArray(payload?.events) ? payload.events : [];

  return events
    .map((event) => {
      const text = (event?.segs ?? [])
        .map((segment) => segment?.utf8 ?? '')
        .join('')
        .replace(/\s+/g, ' ')
        .trim();

      if (!text) return null;

      return {
        startSec: Math.max(0, Number(event?.tStartMs ?? 0) / 1000),
        durationSec: Math.max(0, Number(event?.dDurationMs ?? 0) / 1000),
        text,
      };
    })
    .filter(Boolean);
}

export async function fetchTimedTextTranscript(track) {
  const timedTextUrl = buildTimedTextUrl(track?.baseUrl);
  if (!timedTextUrl) {
    throw createTranscriptError(
      TRANSCRIPT_ERROR_CODES.FETCH_FAILED,
      'Caption track did not contain a valid timedtext URL.',
      { track },
    );
  }

  let response;
  try {
    response = await fetch(timedTextUrl, { credentials: 'include' });
  } catch (cause) {
    throw createTranscriptError(
      TRANSCRIPT_ERROR_CODES.FETCH_FAILED,
      'Failed to fetch timedtext transcript endpoint.',
      { cause: String(cause), timedTextUrl },
    );
  }

  if (response.status === 429) {
    throw createTranscriptError(
      TRANSCRIPT_ERROR_CODES.RATE_LIMITED,
      'Timedtext endpoint rate limited the request.',
      { status: response.status, timedTextUrl },
    );
  }

  if (!response.ok) {
    throw createTranscriptError(
      TRANSCRIPT_ERROR_CODES.FETCH_FAILED,
      'Timedtext endpoint returned a non-success status.',
      { status: response.status, timedTextUrl },
    );
  }

  const payload = await response.json();
  const segments = normalizeTranscriptSegmentsFromJson3(payload);
  if (!segments.length) {
    throw createTranscriptError(
      TRANSCRIPT_ERROR_CODES.NO_CAPTIONS,
      'No transcript segments were present in timedtext response.',
      { timedTextUrl },
    );
  }

  return segments;
}

function sentenceSplit(value) {
  return value
    .split(/(?<=[.!?])\s+/)
    .map((segment) => segment.trim())
    .filter(Boolean);
}

export function buildLowConfidenceTranscript({ description = '', comments = [] } = {}) {
  const commentText = comments.filter(Boolean).join(' ');
  const combined = `${description} ${commentText}`.replace(/\s+/g, ' ').trim();
  if (!combined) return [];

  const fragments = sentenceSplit(combined);
  if (!fragments.length) return [];

  const avgDurationSec = 4;
  return fragments.map((text, index) => ({
    startSec: index * avgDurationSec,
    durationSec: avgDurationSec,
    text,
  }));
}

export async function getTranscript({
  videoId,
  preferredLang,
  playerResponse = globalThis?.ytInitialPlayerResponse,
  fallbackText = {},
} = {}) {
  if (!videoId) {
    return {
      ok: false,
      error: createTranscriptError(
        TRANSCRIPT_ERROR_CODES.NO_VIDEO_ID,
        'Cannot retrieve transcript without a video id.',
      ),
    };
  }

  const preferredLanguages = resolveLanguagePreference(preferredLang);

  for (const lang of preferredLanguages) {
    const cached = await readFromCache(videoId, lang);
    if (cached) {
      return {
        ok: true,
        source: 'cache',
        confidence: cached.confidence ?? 'high',
        lang: cached.lang ?? lang,
        segments: cached.segments,
      };
    }
  }

  const captionTracks = getCaptionTracksFromPlayerResponse(playerResponse);
  const selectedTrack = selectCaptionTrack(captionTracks, preferredLanguages);

  if (selectedTrack) {
    try {
      const segments = await fetchTimedTextTranscript(selectedTrack);
      const lang = normalizeLanguageCode(selectedTrack.languageCode) ?? preferredLanguages[0] ?? 'en';
      const payload = {
        lang,
        confidence: 'high',
        source: 'captions',
        segments,
      };

      await writeToCache(videoId, lang, payload);

      return {
        ok: true,
        ...payload,
      };
    } catch (error) {
      if (error?.code === TRANSCRIPT_ERROR_CODES.RATE_LIMITED) {
        return { ok: false, error };
      }

      const lowConfidenceSegments = buildLowConfidenceTranscript(fallbackText);
      if (lowConfidenceSegments.length) {
        const lang = preferredLanguages[0] ?? 'en';
        const payload = {
          lang,
          confidence: 'low',
          source: 'page_fallback',
          segments: lowConfidenceSegments,
        };

        await writeToCache(videoId, lang, payload);

        return {
          ok: true,
          warning: error,
          ...payload,
        };
      }

      return {
        ok: false,
        error:
          error?.code
            ? error
            : createTranscriptError(
                TRANSCRIPT_ERROR_CODES.FETCH_FAILED,
                'Transcript retrieval failed.',
                { cause: String(error) },
              ),
      };
    }
  }

  const lowConfidenceSegments = buildLowConfidenceTranscript(fallbackText);
  if (lowConfidenceSegments.length) {
    const lang = preferredLanguages[0] ?? 'en';
    const payload = {
      lang,
      confidence: 'low',
      source: 'page_fallback',
      segments: lowConfidenceSegments,
    };

    await writeToCache(videoId, lang, payload);

    return {
      ok: true,
      warning: createTranscriptError(
        TRANSCRIPT_ERROR_CODES.NO_CAPTIONS,
        'No YouTube captions available; used low-confidence page text fallback.',
      ),
      ...payload,
    };
  }

  return {
    ok: false,
    error: createTranscriptError(
      TRANSCRIPT_ERROR_CODES.NO_CAPTIONS,
      'No caption tracks were available and fallback text was empty.',
      { preferredLanguages },
    ),
  };
}
