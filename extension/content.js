(() => {
  if (window.top !== window) return;
  let lastSignature = null;

  function videoId() {
    if (location.pathname !== '/watch') return null;
    const id = new URL(location.href).searchParams.get('v');
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  }

  function text(selectors, fallback) {
    for (const selector of selectors) {
      const value = document.querySelector(selector)?.textContent?.trim();
      if (value) return value;
    }
    return fallback;
  }

  function publish(force = false) {
    const id = videoId();
    if (!id) {
      if (lastSignature !== null) chrome.runtime.sendMessage({ type: 'clear' }).catch(() => {});
      lastSignature = null;
      return;
    }

    const player = document.querySelector('video.html5-main-video') || document.querySelector('video');
    const state = {
      videoId: id,
      title: text([
        'h1.ytd-watch-metadata yt-formatted-string',
        'h1.title yt-formatted-string',
      ], document.title.replace(/ - YouTube$/, '') || 'YouTube video'),
      channel: text([
        'ytd-watch-metadata ytd-channel-name yt-formatted-string a',
        '#owner ytd-channel-name a',
        '#channel-name a',
      ], 'Unknown channel'),
      playing: player ? !player.paused && !player.ended : false,
      position: Number.isFinite(player?.currentTime) ? player.currentTime : 0,
      duration: Number.isFinite(player?.duration) ? player.duration : 0,
    };
    const signature = JSON.stringify({
      id: state.videoId,
      title: state.title,
      channel: state.channel,
      playing: state.playing,
      duration: state.duration,
    });
    if (force || signature !== lastSignature) {
      chrome.runtime.sendMessage({ type: 'state', state }).catch(() => {});
      lastSignature = signature;
    }
  }

  for (const event of ['play', 'pause', 'ended', 'seeked', 'loadedmetadata', 'durationchange']) {
    document.addEventListener(event, () => publish(true), true);
  }
  document.addEventListener('timeupdate', () => publish(false), true);
  window.addEventListener('yt-navigate-finish', () => {
    lastSignature = null;
    setTimeout(() => publish(true), 100);
  });
  window.addEventListener('pageshow', () => publish(true));
  window.addEventListener('pagehide', () => {
    chrome.runtime.sendMessage({ type: 'clear' }).catch(() => {});
    lastSignature = null;
  });
  setInterval(() => publish(true), 15_000);
  publish(true);
})();
