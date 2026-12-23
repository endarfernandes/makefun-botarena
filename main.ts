// BotArena — make.fun entrypoint (Node 22, standard library only).
//
// The app is this directory's game/ folder: one static index.html a desktop
// browser loads offline (inline CSS/JS, no network request). This program
// hands it in: it copies game/ and screenshots/ from beside this file to
// /output and writes /output/dossier.json with the vendored make.fun library.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Open the app by opening game/index.html in a browser (file:// works), or
// serve the folder with any static file server.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/* ---- preflight: fail loudly here, where the reason is readable, instead
   of handing the scorer an entry it would refuse. The app must be fully
   offline, so any external reference in game/index.html is a hard error;
   screenshots must be 3-4 JPEG/PNG files of at most 256 KiB each. ---- */
function preflight(): string[] {
  const problems: string[] = [];
  const indexPath = join(here, 'game', 'index.html');
  if (!existsSync(indexPath)) {
    problems.push('game/index.html is missing (the page a browser opens, at game/ root)');
  } else {
    const html = readFileSync(indexPath, 'utf8');
    const external = [
      /\b(?:src|href)\s*=\s*["'](?:https?:)?\/\//i,
      /url\(\s*["']?(?:https?:)?\/\//i,
      /@import\s/i,
      /\bfetch\s*\(/,
      /XMLHttpRequest/,
    ];
    for (const pattern of external) {
      if (pattern.test(html)) {
        problems.push(`game/index.html matches ${pattern} — the app must make no network request`);
      }
    }
  }
  const shotsDir = join(here, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort()
    : [];
  if (shots.length < 3 || shots.length > 4) {
    problems.push(`screenshots/ holds ${shots.length} file(s); the entry needs 3 or 4`);
  }
  for (const name of shots) {
    const path = join(shotsDir, name);
    const bytes = statSync(path).size;
    if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
    const buf = readFileSync(path);
    const head = buf.subarray(0, 3);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e;
    if (!isJpeg && !isPng) problems.push(`screenshots/${name} is neither a JPEG nor a PNG`);
    // The grading gate refuses any screenshot whose long side exceeds
    // 1280 pixels, so read the JPEG frame header and refuse it here
    // first, while the shot can still be retaken at 1280x800.
    if (isJpeg) {
      let at = 2;
      while (at + 9 < buf.length && buf[at] === 0xff) {
        const marker = buf[at + 1];
        const length = buf.readUInt16BE(at + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          const height = buf.readUInt16BE(at + 5);
          const width = buf.readUInt16BE(at + 7);
          if (Math.max(width, height) > 1280) {
            problems.push(`screenshots/${name} is ${width}x${height}; its long side is over 1280 pixels`);
          }
          break;
        }
        at += 2 + length;
      }
    }
  }
  return problems;
}

const problems = preflight();
if (problems.length > 0) {
  console.error('BotArena: preflight failed, nothing copied:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

// Replace, never merge: a stale file left in the output from an earlier run
// would be handed in as if it were part of this entry.
mkdirSync(out, { recursive: true });
for (const part of ['game', 'screenshots']) {
  rmSync(join(out, part), { recursive: true, force: true });
}
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots or
// one over 256 KiB, an oversized game/ tree or path).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  // Verify what landed on disk, not just what was built in memory: the
  // scorer requires dossier.json to equal buildDossier's bytes for the
  // game/ and screenshots/ beside it.
  const onDisk = readFileSync(join(out, 'dossier.json'));
  if (!onDisk.equals(Buffer.from(dossier))) {
    console.error('BotArena: dossier.json on disk differs from the built dossier.');
    process.exit(1);
  }
  const parsed = JSON.parse(onDisk.toString('utf8')) as { images?: unknown[] };
  const shotNames = readdirSync(join(out, 'screenshots')).sort();
  const gameBytes = statSync(join(out, 'game', 'index.html')).size;
  console.log(`BotArena: handed in to ${out}`);
  console.log(`  game/index.html  ${gameBytes} bytes (single file, offline)`);
  console.log(`  screenshots/     ${shotNames.join(', ')}`);
  console.log(`  dossier.json     ${onDisk.length} bytes, ${parsed.images?.length ?? 0} images, verified on disk`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`BotArena: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
