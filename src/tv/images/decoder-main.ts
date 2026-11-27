// The image thread's entry (see decoder-thread.ts).
import { serveDecodes } from './decoder-thread';
import { workerDecoder } from './sized-texture';

serveDecodes(self as never, workerDecoder);
