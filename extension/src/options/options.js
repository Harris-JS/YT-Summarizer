const endpointInput = document.getElementById('endpoint');
const saveButton = document.getElementById('save');
const savedMessage = document.getElementById('saved');

chrome.storage.sync.get('summaryEndpoint', ({ summaryEndpoint }) => {
  if (summaryEndpoint) {
    endpointInput.value = summaryEndpoint;
  }
});

saveButton.addEventListener('click', async () => {
  await chrome.storage.sync.set({ summaryEndpoint: endpointInput.value.trim() });
  savedMessage.textContent = 'Saved.';
});
