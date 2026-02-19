import { getTranscript } from '../lib/transcript.js';

export function detectVideoIdFromUrl(url = globalThis?.location?.href ?? '') {
  if (!url) return null;

  const parsed = new URL(url, 'https://www.youtube.com');
  const watchVideoId = parsed.searchParams.get('v');
  if (watchVideoId) return watchVideoId;

  const shortsMatch = parsed.pathname.match(/\/shorts\/([^/?#]+)/);
  if (shortsMatch?.[1]) return shortsMatch[1];

  if (parsed.hostname.includes('youtu.be')) {
    const fromPath = parsed.pathname.replace(/^\//, '').split('/')[0];
    if (fromPath) return fromPath;
  }

  return null;
}

function extractFallbackTextFromPage() {
  const description =
    document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';

  const commentNodes = Array.from(document.querySelectorAll('#content-text, ytd-comment-thread-renderer #content-text'));
  const comments = commentNodes
    .map((node) => node?.textContent?.trim())
    .filter(Boolean)
    .slice(0, 20);

  return { description, comments };
}

export async function extractTranscriptFromCurrentPage({
  preferredLang,
  url = globalThis?.location?.href,
  playerResponse = globalThis?.ytInitialPlayerResponse,
} = {}) {
  const videoId = detectVideoIdFromUrl(url);

  return getTranscript({
    videoId,
    preferredLang,
    playerResponse,
    fallbackText: extractFallbackTextFromPage(),
  });
}
