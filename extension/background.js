const states = new Map();
let activeTabId = null;
let socket = null;
let authenticated = false;
let reconnectTimer = null;
let reconnectDelay = 1_000;

async function settings() {
  return chrome.storage.local.get({ serverUrl: 'ws://127.0.0.1:8765', token: '' });
}

function selectedState() {

  const entries = [...states.values()];
  const playing = entries
    .filter((entry) => entry.state.playing)
    .sort((a, b) => b.activeAt - a.activeAt || b.updatedAt - a.updatedAt);

  if (playing.length) return playing[0].state;
  if (activeTabId !== null && states.has(activeTabId)) return states.get(activeTabId).state;

  entries.sort((a, b) => b.updatedAt - a.updatedAt);

  return entries[0]?.state ?? null;
}

function sendSelectedState() {

  if (!authenticated || socket?.readyState !== WebSocket.OPEN) return;

  const state = selectedState();

  socket.send(JSON.stringify(state ? { type: 'state', state } : { type: 'clear' }));
}

function scheduleReconnect() {

  if (reconnectTimer !== null) return;

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void connect();
  }, reconnectDelay);

  reconnectDelay = Math.min(reconnectDelay * 2, 30_000);
}

async function connect() {

  const config = await settings();

  if (!config.token || (socket && socket.readyState <= WebSocket.OPEN)) return;

  clearTimeout(reconnectTimer);

  reconnectTimer = null;
  authenticated = false;

  try {
    socket = new WebSocket(config.serverUrl);
  } catch {
    scheduleReconnect();
    return;
  }

  const currentSocket = socket;

  currentSocket.addEventListener('open', () => {
    currentSocket.send(JSON.stringify({ type: 'hello', token: config.token }));
  });

  currentSocket.addEventListener('message', (event) => {

    if (currentSocket !== socket) return;

    let message;

    try { message = JSON.parse(event.data); } catch { return; }

    if (message.type === 'ready') {
      authenticated = true
      reconnectDelay = 1_000;
      sendSelectedState();
    }
    
  });
  currentSocket.addEventListener('close', () => {
    if (currentSocket !== socket) return;
    socket = null;
    authenticated = false;
    scheduleReconnect();
  });
  currentSocket.addEventListener('error', () => currentSocket.close());
}

chrome.runtime.onMessage.addListener((message, sender) => {
  const tabId = sender.tab?.id;
  if (tabId === undefined) return;
  const previous = states.get(tabId);
  if (message.type === 'clear') {
    states.delete(tabId);
  } else if (message.type === 'state' && message.state) {
    states.set(tabId, {
      state: message.state,
      updatedAt: Date.now(),
      activeAt: previous?.activeAt ?? (tabId === activeTabId ? Date.now() : 0),
    });
  } else {
    return;
  }
  sendSelectedState();
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  activeTabId = tabId;
  const entry = states.get(tabId);
  if (entry) entry.activeAt = Date.now();
  sendSelectedState();
});
chrome.tabs.onRemoved.addListener((tabId) => {
  states.delete(tabId);
  if (activeTabId === tabId) activeTabId = null;
  sendSelectedState();
});
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (!changeInfo.url) return;
  const url = new URL(changeInfo.url);
  if (url.pathname !== '/watch' || !url.searchParams.has('v')) {
    states.delete(tabId);
    sendSelectedState();
  }
});
chrome.storage.onChanged.addListener((changes) => {
  if (!changes.serverUrl && !changes.token) return;
  if (socket) socket.close();
  else void connect();
});
chrome.alarms.create('presence-refresh', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => {
  if (socket?.readyState === WebSocket.OPEN) sendSelectedState();
  else void connect();
});
chrome.runtime.onInstalled.addListener(() => { void connect(); });
chrome.runtime.onStartup.addListener(() => { void connect(); });
void connect();
