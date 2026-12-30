import test from 'node:test';
import assert from 'node:assert/strict';
import { buildActivity } from '../src/presence.js';

const state = {
  videoId: 'dQw4w9WgXcQ',
  title: 'A video',
  channel: 'A channel',
  playing: true,
  position: 10,
  duration: 65,
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
};

test('uses the video thumbnail and playback timestamps', () => {
  const activity = buildActivity(state, { now: 100_000 });
  assert.equal(activity.largeImageKey, state.thumbnail);
  assert.equal(activity.startTimestamp, 90_000);
  assert.equal(activity.endTimestamp, 155_000);
  assert.equal(activity.buttons[0].url, state.url);
  assert.equal(activity.smallImageKey, undefined);
});

test('paused videos and disabled timestamps do not show elapsed time', () => {
  const paused = buildActivity({ ...state, playing: false }, { now: 100_000 });
  assert.equal(paused.state, 'Paused • A channel');
  assert.equal(paused.startTimestamp, undefined);
  assert.equal(paused.endTimestamp, undefined);
  assert.equal(buildActivity(state, { now: 100_000, showTimestamps: false }).startTimestamp, undefined);
  assert.equal(buildActivity(null), null);
});
