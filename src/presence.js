const WATCHING_ACTIVITY = 3;

export function buildActivity(state, { now = Date.now(), showTimestamps = true } = {}) {
  if (!state) return null;

  const activity = {
    name: 'YouTube',
    type: WATCHING_ACTIVITY,
    statusDisplayType: 2,
    details: state.title,
    state: state.playing ? state.channel : `Paused • ${state.channel}`,
    largeImageKey: state.thumbnail,
    largeImageText: state.title,
    smallImageKey: 'https://www.gstatic.com/youtube/img/branding/favicon/favicon_144x144.png',
    smallImageText: 'YouTube',
    buttons: [{ label: 'Watch on YouTube', url: state.url }],
  };

  if (state.playing && showTimestamps && state.duration) {
    const start = now - Math.round(state.position * 1000);
    activity.startTimestamp = start;
    activity.endTimestamp = start + Math.round(state.duration * 1000);
  }

  return activity;
}
