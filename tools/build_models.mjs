import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

/**
 * Rebuild the committed GLBs from the Sculta (.forma) sources. This is intentionally
 * separate from `npm run build`: CI and normal game builds use the committed
 * GLBs and do not need the global sculta tool.
 */

const ROOT = process.cwd();
const SRC = join(ROOT, 'assets', 'models', 'src');
const OUT = join(ROOT, 'assets', 'models', 'generated');
const SCULTA = process.platform === 'win32' ? 'sculta.cmd' : 'sculta';

const models = [
  ['char_chicken.forma', 'char_chicken.glb'],
  ['char_frog.forma', 'char_frog.glb'],
  ['char_penguin.forma', 'char_penguin.glb'],
  ['char_cat.forma', 'char_cat.glb'],
  ['char_dog.forma', 'char_dog.glb'],
  ['char_robot.forma', 'char_robot.glb'],
  ['char_dino.forma', 'char_dino.glb'],
  ['char_unicorn.forma', 'char_unicorn.glb'],
  ['eagle.forma', 'eagle.glb'],
  ['coin.forma', 'coin.glb'],
];

mkdirSync(OUT, { recursive: true });

for (const [source, output] of models) {
  const src = join(SRC, source);
  if (!existsSync(src)) throw new Error(`missing Sculta source: ${source}`);
  console.log(`\n▶ ${source} → ${output}`);
  const result = spawnSync(SCULTA, ['eval', '--scene', '--strict', '--out', join(OUT, output), src], {
    stdio: 'inherit',
    cwd: ROOT,
    shell: process.platform === 'win32',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`sculta failed for ${source} (exit ${result.status})`);
}

console.log('\n✓ model GLBs rebuilt');
