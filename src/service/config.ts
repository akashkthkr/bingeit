// Engine settings for the TV (docs/tv-runtime.md explains the numbers).
import { PACKAGE_ID } from '../shared/protocol';

const MiB = 1048576;

export const CONFIG = {
  /** The app's own flash folder; Tizen deletes it on uninstall. /tmp is RAM on the TV. */
  dataDir: `/opt/usr/home/owner/apps_rw/${PACKAGE_ID}/data`,
  /** Rolling window for the title playing; 1 GiB was written and read back on the TV. */
  titleCacheBytes: 1024 * MiB,
  cacheBudgetBytes: 1536 * MiB,
  maxAgeMs: 7 * 24 * 3600 * 1000,
  /**
   * 4 threads verify 3-4x faster than one core, but the TV also decodes video
   * and draws the screens: 3 leave a core for them (docs/tv-runtime.md).
   */
  hashWorkers: 3,
  peerPort: 6881,
  trackers: [
    'udp://tracker.opentrackr.org:1337/announce',
    'udp://open.stealth.si:80/announce',
    'udp://tracker.torrent.eu.org:451/announce',
    'udp://explodie.org:6969/announce',
    'udp://tracker.openbittorrent.com:6969/announce',
    'udp://exodus.desync.com:6969/announce',
  ],
};
