import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import { parseClientMessage } from './protocol.js';

function tokensEqual(received, expected) {
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function createBridge({ host, port, token, onState, onClear, logger = console }) {
  const clients = new Set();
  let lastStateAt = 0;
  let hasState = false;
  let lastVideoId = null;

  const httpServer = http.createServer((request, response) => {
    if (request.url === '/health') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ ok: true }));
      return;``
    }
    response.writeHead(404);
    response.end();
  });

  const server = new WebSocketServer({ server: httpServer, maxPayload: 16_384 });

  function clearPresence() {
    if (!hasState) return;
    hasState = false;
    lastVideoId = null;
    onClear();
  }

  server.on('connection', (socket) => {
    const client = { socket, authenticated: false };
    clients.add(client);
    socket.isAlive = true;
    socket.on('pong', () => { socket.isAlive = true; });

    const authenticationTimeout = setTimeout(() => {
      if (!client.authenticated) socket.close(1008, 'Authentication required');
    }, 5_000);

    socket.on('message', (data, isBinary) => {
      if (isBinary) {
        socket.close(1003, 'Text messages only');
        return;
      }
      try {
        const message = parseClientMessage(data.toString());
        if (!client.authenticated) {
          if (message.type !== 'hello' || !tokensEqual(message.token, token)) {
            socket.close(1008, 'Invalid token');
            return;
          }
          client.authenticated = true;
          clearTimeout(authenticationTimeout);
          socket.send(JSON.stringify({ type: 'ready' }));
          return;
        }
        if (message.type === 'hello') return;
        if (message.type === 'clear') {
          clearPresence();
          return;
        }

        lastStateAt = Date.now();
        hasState = true;
        if (lastVideoId !== message.state.videoId) {
          logger.log(`Now ${message.state.playing ? 'playing' : 'watching'}: ${message.state.title}`);
          lastVideoId = message.state.videoId;
        }
        onState(message.state);
      } catch (error) {
        socket.send(JSON.stringify({ type: 'error', message: error.message }));
      }
    });

    socket.on('close', () => {
      clearTimeout(authenticationTimeout);
      clients.delete(client);
      if (clients.size === 0) clearPresence();
    });
    socket.on('error', (error) => logger.warn(`Browser connection error: ${error.message}`));
  });

  const heartbeat = setInterval(() => {
    for (const client of clients) {
      if (!client.socket.isAlive) {
        client.socket.terminate();
        continue;
      }
      client.socket.isAlive = false;
      client.socket.ping();
      if (client.authenticated) client.socket.send(JSON.stringify({ type: 'ping' }));
    }
    if (hasState && Date.now() - lastStateAt > 45_000) {
      logger.log('Browser updates stopped; clearing Rich Presence.');
      clearPresence();
    }
  }, 15_000);

  return {
    address: () => httpServer.address(),
    async listen() {
      await new Promise((resolve, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(port, host, () => {
          httpServer.off('error', reject);
          resolve();
        });
      });
      logger.log(`Listening for the browser extension on ws://${host}:${port}`);
    },
    async close() {
      clearInterval(heartbeat);
      for (const client of clients) client.socket.close(1001, 'Bridge shutting down');
      await new Promise((resolve) => server.close(resolve));
      if (httpServer.listening) {
        await new Promise((resolve) => httpServer.close(resolve));
      }
    },
  };
}
