import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createBridge } from '../src/bridge.js';

const state = {
  videoId: 'dQw4w9WgXcQ', title: 'A video', channel: 'A channel',
  playing: true, position: 0, duration: 60,
};

test('authenticates the extension and forwards state and clear messages', async (t) => {
  const states = [];
  let clears = 0;
  const bridge = createBridge({
    host: '127.0.0.1', port: 0, token: 'test-token-at-least-16',
    onState: (value) => states.push(value), onClear: () => { clears += 1; },
    logger: { log() {}, warn() {} },
  });
  await bridge.listen();
  t.after(() => bridge.close());
  const socket = new WebSocket(`ws://127.0.0.1:${bridge.address().port}`);
  t.after(() => socket.close());
  await once(socket, 'open');

  socket.send(JSON.stringify({ type: 'hello', token: 'test-token-at-least-16' }));
  assert.equal((await once(socket, 'message'))[0].toString(), '{"type":"ready"}');
  socket.send(JSON.stringify({ type: 'state', state: { ...state, videoId: 'bad' } }));
  assert.equal((await once(socket, 'message'))[0].toString(), '{"type":"error","message":"Invalid YouTube video ID."}');
  socket.send(JSON.stringify({ type: 'state', state }));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(states.length, 1);
  assert.equal(states[0].thumbnail, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

  socket.send('{"type":"clear"}');
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(clears, 1);
});

test('rejects an invalid token', async (t) => {
  const bridge = createBridge({
    host: '127.0.0.1', port: 0, token: 'test-token-at-least-16',
    onState() {}, onClear() {}, logger: { log() {}, warn() {} },
  });
  await bridge.listen();
  t.after(() => bridge.close());
  const socket = new WebSocket(`ws://127.0.0.1:${bridge.address().port}`);
  await once(socket, 'open');
  const closed = once(socket, 'close');
  socket.send(JSON.stringify({ type: 'hello', token: 'wrong' }));
  const [code] = await closed;
  assert.equal(code, 1008);
});
