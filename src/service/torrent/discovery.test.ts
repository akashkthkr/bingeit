import { EventEmitter } from 'events';
import { describe, expect, it } from 'vitest';
import { createDiscovery } from './discovery';

const options = { infoHash: 'a'.repeat(40), peerId: 'b'.repeat(40), announce: ['udp://t:1'], port: 6881 };

class FakeDiscovery extends EventEmitter {
  static last: FakeDiscovery;
  destroyed = false;
  constructor(readonly options: Record<string, unknown>) {
    super();
    FakeDiscovery.last = this;
  }
  destroy(): void {
    this.destroyed = true;
  }
}

describe('createDiscovery', () => {
  it('announces on trackers and the DHT, passes on TCP peers only, and shrugs off warnings and errors', () => {
    const discovery = createDiscovery(options, FakeDiscovery as never);
    const fake = FakeDiscovery.last;
    expect(fake.options).toMatchObject({ ...options, dht: true, tracker: true, lsd: false });
    const found: string[] = [];
    discovery.on('peer', (peer) => found.push(peer));
    fake.emit('peer', '1.2.3.4:5000', 'tracker');
    fake.emit('peer', { webrtc: true });
    fake.emit('warning', new Error('tracker down'));
    fake.emit('error', new Error('dht failed'));
    expect(found).toEqual(['1.2.3.4:5000']);
    discovery.destroy();
    expect(fake.destroyed).toBe(true);
  });

  it('builds the real discovery client by default', () => {
    const discovery = createDiscovery({ ...options, dht: false, tracker: false });
    discovery.destroy();
  });
});
