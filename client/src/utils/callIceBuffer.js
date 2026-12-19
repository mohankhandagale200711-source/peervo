const pending = new Map();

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
