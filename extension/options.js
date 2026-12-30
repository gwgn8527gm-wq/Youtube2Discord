const form = document.querySelector('#options');
const serverUrl = document.querySelector('#serverUrl');
const token = document.querySelector('#token');
const status = document.querySelector('#status');

async function loadOptions() {

  const settings = await chrome.storage.local.get({
    serverUrl: 'ws://127.0.0.1:8765',
    token: '',
  });

  serverUrl.value = settings.serverUrl;
  token.value = settings.token;
  
}

void loadOptions();

form.addEventListener('submit', async (event) => {

  event.preventDefault();

  try {
    
    const url = new URL(serverUrl.value);

    if (url.protocol !== 'ws:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
      throw new Error('The bridge URL must use ws:// and a loopback host.');
    }
    
    if (token.value.length < 16) throw new Error('The token must be at least 16 characters.');

    await chrome.storage.local.set({ serverUrl: url.href.replace(/\/$/, ''), token: token.value });
    
    status.textContent = 'Saved. Reconnecting…';

  } catch (error) {
    status.textContent = error.message;
  }
});
