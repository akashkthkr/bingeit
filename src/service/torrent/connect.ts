import net from 'net';

/** "1.2.3.4:6881", "[2001:db8::1]:6881" or the bare IPv6 form trackers send. */
export function splitAddress(address: string): { host: string; port: number } {
  const colon = address.lastIndexOf(':');
  return { host: address.slice(0, colon).replace(/^\[|\]$/g, ''), port: Number(address.slice(colon + 1)) };
}

/** Connects to a peer; one that does not answer within `timeoutMs` is dropped. */
export function connectTo(address: string, timeoutMs = 3000): net.Socket {
  const { host, port } = splitAddress(address);
  const socket = net.connect({ host, port });
  socket.setTimeout(timeoutMs, () => socket.destroy());
  socket.once('connect', () => socket.setTimeout(0));
  return socket;
}
