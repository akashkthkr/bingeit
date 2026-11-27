import net from 'net';
import { describe, expect, it } from 'vitest';
import { connectTo, splitAddress } from './connect';

describe('splitAddress', () => {
  it('splits IPv4 and IPv6 peer addresses', () => {
    expect(splitAddress('1.2.3.4:6881')).toEqual({ host: '1.2.3.4', port: 6881 });
    expect(splitAddress('2001:db8::1:51413')).toEqual({ host: '2001:db8::1', port: 51413 });
    expect(splitAddress('[2001:db8::1]:51413')).toEqual({ host: '2001:db8::1', port: 51413 });
  });
});

describe('connectTo', () => {
  it('opens a TCP connection with a connect timeout', async () => {
    const server = net.createServer((s) => s.end());
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const socket = connectTo(`127.0.0.1:${(server.address() as net.AddressInfo).port}`);
    await new Promise((r) => socket.once('connect', r));
    socket.destroy();
    server.close();
  });

  it('gives up on a peer that does not answer', async () => {
    const socket = connectTo('10.255.255.1:6881', 50); // unroutable: never connects
    await new Promise((r) => socket.once('close', r));
    expect(socket.destroyed).toBe(true);
  });
});
