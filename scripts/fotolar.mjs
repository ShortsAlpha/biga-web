/**
 * Puts the pictures for the shop walls into the worker, as text in worker/ozel/fotolar.ts. They must not lie in
 * client/public or dist: everything there can be opened without the group code. The folder is not in the repository; on a
 * computer without the photos the list is simply empty. Runs by itself before dev, build, deploy and the server tests.
 * The words on the plates of the friend's car take the same way, from data/ref/golf-plaka.txt.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const FROM = 'data/ref/ikikapili';
const NAMES = ['foto-portre.jpg', 'foto-salon.jpg', 'foto-uyku.jpg'];
const found = NAMES.filter((n) => existsSync(`${FROM}/${n}`));
const text = `/** Made by scripts/fotolar.mjs. Personal, never commit. */\nexport const PHOTOS: Record<string, string> = {\n${found.map((n) => `  '${n.replace(/\.\w+$/, '')}': '${readFileSync(`${FROM}/${n}`).toString('base64')}',\n`).join('')}};\n`;
const PLATE_FILE = 'data/ref/golf-plaka.txt';
const plate = existsSync(PLATE_FILE) ? readFileSync(PLATE_FILE, 'utf8').trim() : '';
mkdirSync('worker/ozel', { recursive: true });
const all = `${text}export const PLATE: string = ${JSON.stringify(plate)};\n`;
const file = 'worker/ozel/fotolar.ts';
if (!existsSync(file) || readFileSync(file, 'utf8') !== all) writeFileSync(file, all);
if (process.argv.includes('--list')) console.log(found.join(' ') || 'fotoğraf yok');
