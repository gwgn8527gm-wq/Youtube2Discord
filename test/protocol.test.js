import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVideoState, parseClientMessage, ProtocolError } from '../src/protocol.js';

const input = {
  videoId: 'dQw4w9WgXcQ',
  title: 'A video',
  channel: 'A channel',
  playing: true,
  position: 12.5,
  duration: 60,
};

test('normalizes state and derives trusted YouTube URLs', () => {
  const state = normalizeVideoState({ ...input, thumbnail: 'https://example.com/tracker' });
  assert.equal(state.url, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(state.thumbnail, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  assert.equal(state.position, 12.5);
});

test('rejects malformed video IDs and playback values', () => {
  assert.throws(() => normalizeVideoState({ ...input, videoId: 'bad' }), ProtocolError);
  assert.throws(() => normalizeVideoState({ ...input, playing: 'yes' }), ProtocolError);
  assert.throws(() => normalizeVideoState({ ...input, position: -1 }), ProtocolError);
});

test('parses state and clear messages but rejects oversized payloads', () => {
  assert.equal(parseClientMessage(JSON.stringify({ type: 'state', state: input })).state.videoId, input.videoId);
  assert.deepEqual(parseClientMessage('{"type":"clear"}'), { type: 'clear' });
  assert.throws(() => parseClientMessage('x'.repeat(16_385)), ProtocolError);
});
