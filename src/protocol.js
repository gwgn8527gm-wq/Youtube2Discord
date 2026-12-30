const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export class ProtocolError extends Error {}

function cleanText(value, fallback, maximumLength) {
  if (typeof value !== 'string') return fallback;
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maximumLength) || fallback;
}

export function normalizeVideoState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ProtocolError('State must be an object.');
  }
  if (typeof value.videoId !== 'string' || !VIDEO_ID_PATTERN.test(value.videoId)) {
    throw new ProtocolError('Invalid YouTube video ID.');
  }
  if (typeof value.playing !== 'boolean') {
    throw new ProtocolError('Playback state must be a boolean.');
  }

  const position = Number(value.position);
  const rawDuration = Number(value.duration);
  if (!Number.isFinite(position) || position < 0 || position > 86400) {
    throw new ProtocolError('Invalid playback position.');
  }
  if (!Number.isFinite(rawDuration) || rawDuration < 0 || rawDuration > 86400) {
    throw new ProtocolError('Invalid video duration.');
  }

  const duration = rawDuration > 0 ? rawDuration : null;
  return {
    videoId: value.videoId,
    title: cleanText(value.title, 'YouTube video', 128),
    channel: cleanText(value.channel, 'Unknown channel', 119),
    playing: value.playing,
    position: Math.min(position, duration ?? position),
    duration,
    url: `https://www.youtube.com/watch?v=${value.videoId}`,
    thumbnail: `https://i.ytimg.com/vi/${value.videoId}/hqdefault.jpg`,
  };
}

export function parseClientMessage(text) {
  if (typeof text !== 'string' || text.length > 16_384) {
    throw new ProtocolError('Message is missing or too large.');
  }

  let message;
  try {
    message = JSON.parse(text);
  } catch {
    throw new ProtocolError('Message must be valid JSON.');
  }
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    throw new ProtocolError('Message must be an object.');
  }

  if (message.type === 'clear') return { type: 'clear' };
  if (message.type === 'state') {
    return { type: 'state', state: normalizeVideoState(message.state) };
  }
  if (message.type === 'hello') {
    if (typeof message.token !== 'string' || message.token.length > 512) {
      throw new ProtocolError('Invalid authentication token.');
    }
    return { type: 'hello', token: message.token };
  }
  throw new ProtocolError('Unknown message type.');
}
