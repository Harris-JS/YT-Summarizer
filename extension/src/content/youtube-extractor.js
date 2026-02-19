import { getVideoDetailsFromDom } from '../lib/youtube.js';

function emitVideoDetails() {
  const payload = getVideoDetailsFromDom();
  chrome.runtime.sendMessage({ type: 'YT_VIDEO_CONTEXT', payload });
}

emitVideoDetails();

const observer = new MutationObserver(() => {
  if (location.pathname === '/watch') {
    emitVideoDetails();
  }
});

observer.observe(document.body, { childList: true, subtree: true });
