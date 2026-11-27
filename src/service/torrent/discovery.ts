// Finds peers for a torrent through its trackers and the DHT.
import Discovery from 'torrent-discovery';
import type { DiscoveryLike } from './session';

export interface DiscoveryOptions {
  infoHash: string;
  peerId: string;
  announce: string[];
  port: number;
  dht?: boolean;
  tracker?: boolean;
}

type DiscoveryClass = new (options: Record<string, unknown>) => Discovery;

export function createDiscovery(
  { infoHash, peerId, announce, port, dht = true, tracker = true }: DiscoveryOptions,
  Impl: DiscoveryClass = Discovery,
): DiscoveryLike {
  const discovery = new Impl({ infoHash, peerId, port, announce, dht, tracker, lsd: false });
  // Unreachable trackers and DHT hiccups are routine; peers still come from the others.
  discovery.on('warning', () => {});
  discovery.on('error', () => {});
  return {
    on: (_event, listener) => {
      discovery.on('peer', (peer: unknown) => {
        if (typeof peer === 'string') listener(peer); // WebRTC peers arrive as objects; TCP only here
      });
    },
    destroy: () => discovery.destroy(),
  };
}
