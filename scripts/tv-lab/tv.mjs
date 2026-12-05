// The TV's address: TV in the environment, or in .env.local at the repository's root (see .env.example).
import { existsSync, readFileSync } from 'node:fs';

const file = new URL('../../.env.local', import.meta.url);
const local = existsSync(file) ? /^TV=(.+)$/m.exec(readFileSync(file, 'utf8'))?.[1]?.trim() : undefined;
export const TV = process.env.TV || local;
if (!TV) throw new Error('Set TV to the address of your TV, in the environment or in .env.local (see .env.example)');
