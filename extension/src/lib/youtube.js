export function getVideoId(url = window.location.href) {
  const parsed = new URL(url);
  return parsed.searchParams.get('v');
}

export function getVideoDetailsFromDom(doc = document) {
  const title = doc.querySelector('h1.ytd-watch-metadata yt-formatted-string')?.textContent?.trim() || doc.title;
  const channel = doc.querySelector('#channel-name a')?.textContent?.trim() || '';

  return {
    title,
    channel,
    url: window.location.href,
    videoId: getVideoId()
  };
}
