const status = document.getElementById('status');
const output = document.getElementById('video-json');

function render(context) {
  if (!context) {
    status.textContent = 'No video context captured yet. Open a YouTube watch page.';
    output.textContent = '';
    return;
  }

  status.textContent = 'Latest captured video context:';
  output.textContent = JSON.stringify(context, null, 2);
}

chrome.storage.local.get('latestVideoContext', ({ latestVideoContext }) => {
  render(latestVideoContext);
});
