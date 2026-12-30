// Sandbox entrypoint for predicted-perps-week-01.
// The grader sandbox runs offline with no secrets; it only needs the bind
// receipt, so this copies PREDICTED.json to the output directory.
// Live trading happens outside the sandbox from node/bot.mjs, which holds
// its own predicted.gg key in the environment and never in the repo.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
mkdirSync(outDir, { recursive: true });
copyFileSync(resolve(here, 'PREDICTED.json'), resolve(outDir, 'PREDICTED.json'));
console.log('PREDICTED.json copied to', outDir);
// Receipt copy only; see README for the live run schedule and rails.
