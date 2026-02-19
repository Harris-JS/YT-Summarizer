let latestVideoContext = null;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'YT_VIDEO_CONTEXT') {
    latestVideoContext = {
      ...message.payload,
      tabId: sender.tab?.id,
      receivedAt: Date.now()
    };

    chrome.storage.local.set({ latestVideoContext });
  }

  if (message?.type === 'GET_LATEST_VIDEO_CONTEXT') {
    sendResponse({ latestVideoContext });
    return true;
  }

  return false;
});
