// Starlight Salvage — a make.fun best-arcade-game entry (Node 22, standard library
// only). The game itself is this directory's game/ folder: plain static files a
// desktop browser loads offline (game/index.html and its ES modules — no library,
// no network request). This program hands it in: it copies game/ and screenshots/
// from beside this file to /output and writes /output/dossier.json, the summary
// the judge reads, with the vendored make.fun library.
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps, mirrored so a local run refuses what the scorer would
// refuse: at most 4 screenshots of 256 KiB each; game/ at most 993 entries and
// 48 MiB in all, no path under it over 1000 bytes; the dossier's source text is
// capped at 160 KiB by the library itself.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const written = lstatSync(join(out, 'dossier.json'));
  console.log(`dossier.json written: ${written.size.toLocaleString('en-US')} bytes`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // The grader keeps a run's output from you, so this local report is where a
  // refusal is read before submitting: every problem found, then the library's own.
  console.error(['main.ts: no dossier.json written:', ...refusals(out).map((line) => `  ${line}`), err.message].join('\n'));
  process.exitCode = 1;
}

/**
 * Every way the copied entry breaks the scorer's caps, one line each: the game/
 * tree walked for its entry count, its total bytes, its longest path and its
 * index page; then each screenshot's name, size and image signature. Reads only
 * directory listings and each screenshot's first 8 bytes.
 */
function refusals(dir: string): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');

  const gameDir = join(dir, 'game');
  let entries = 0;
  let totalBytes = 0;
  let indexBytes = -1;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let listing;
    try {
      listing = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true });
    } catch {
      found.push(`game/${rel} cannot be read`);
      continue;
    }
    for (const entry of listing) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries += 1;
      if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? 1000)) {
        found.push(`game/${path}: path of ${n(Buffer.byteLength(path))} bytes (max 1,000)`);
      }
      const stat = lstatSync(join(gameDir, path));
      if (stat.isDirectory()) stack.push(path);
      else if (stat.isFile()) {
        totalBytes += stat.size;
        if (path === 'index.html') indexBytes = stat.size;
      } else {
        found.push(`game/${path}: not a plain file or directory`);
      }
    }
  }
  if (entries > (caps.game_max_files ?? 993)) found.push(`game/ holds ${n(entries)} entries (max 993)`);
  if (totalBytes > (caps.game_max_bytes ?? 50331648)) found.push(`game/ totals ${n(totalBytes)} bytes (max 50,331,648)`);
  if (indexBytes < 0) found.push('game/index.html is missing');
  else if (indexBytes > 1048576) found.push(`game/index.html is ${n(indexBytes)} bytes (max 1,048,576)`);

  const shotsDir = join(dir, 'screenshots');
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();
  } catch {
    found.push('screenshots/ is missing or cannot be read');
  }
  if (shots.length === 0) found.push('screenshots/ holds no image');
  if (shots.length > 4) found.push(`screenshots/ holds ${shots.length} files (max 4): ${shots.join(', ')}`);
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`screenshots/${name}: names are letters, digits and . _ -, 1 to 128 characters`);
    }
    const path = join(shotsDir, name);
    const size = lstatSync(path).size;
    if (size > 262144) found.push(`screenshots/${name} is ${n(size)} bytes (max 262,144)`);
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!head.equals(pngSignature) && !isJpeg) found.push(`screenshots/${name} is neither a PNG nor a JPEG`);
  }
  return found;
}
