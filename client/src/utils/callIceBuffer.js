const pending = new Map();

// Older servers send signals without a chat ID.
export function matchesCallChat(payload, chatId) {
  return !payload?.chatId || (chatId != null && payload.chatId.toString() === chatId.toString());
}

export function startCallIceBuffer(type) {
  pending.set(type, []);
}

export function bufferCallIceCandidate(type, candidate) {
  if (candidate && pending.has(type)) pending.get(type).push(candidate);
}

export function takeCallIceCandidates(type) {
  const candidates = pending.get(type) || [];
  pending.delete(type);
  return candidates;
}
