import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Stage only the browser files into `site/`. Shared by local checks and the
 * lowpoly-game hub CI. Run `npm run build` first.
 *
 * JS, CSS and every GLB get a content hash: the HTML references hashed JS/CSS,
 * and the model loader reads `manifest.json` to append `?v=` to GLB requests.
 * This removes manual `?v=` bumps and prevents stale GitHub Pages caches.
 */

const root = process.cwd();
const site = join(root, 'site');
const dist = join(root, 'dist');
const hash = (buffer) => createHash('sha256').update(buffer).digest('hex').slice(0, 10);

rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });

const styles = readFileSync(join(root, 'styles.css'));
const soundStyles = readFileSync(join(root, 'sound-test.css'));
const bundle = join(dist, 'game.js');
const soundBundle = join(dist, 'sound-test.js');
if (!existsSync(bundle)) throw new Error('dist/game.js missing; run npm run build first');
if (!existsSync(soundBundle)) throw new Error('dist/sound-test.js missing; run npm run build first');
const gameJs = readFileSync(bundle);
const soundJs = readFileSync(soundBundle);

copyFileSync(join(root, 'styles.css'), join(site, 'styles.css'));
copyFileSync(bundle, join(site, 'game.js'));
copyFileSync(join(root, 'sound-test.css'), join(site, 'sound-test.css'));
copyFileSync(soundBundle, join(site, 'sound-test.js'));
copyFileSync(join(root, 'favicon.svg'), join(site, 'favicon.svg'));

const models = join(root, 'assets', 'models', 'generated');
if (!existsSync(models)) throw new Error('assets/models/generated missing; run npm run models first');
const glbs = readdirSync(models).filter((file) => file.endsWith('.glb') && !file.startsWith('_'));
if (glbs.length < 10) throw new Error(`expected at least 10 model GLBs, found ${glbs.length}`);
const modelOut = join(site, 'assets', 'models', 'generated');
mkdirSync(modelOut, { recursive: true });
const manifest = {};
for (const file of glbs) {
  copyFileSync(join(models, file), join(modelOut, file));
  manifest[file] = hash(readFileSync(join(models, file)));
}
writeFileSync(join(modelOut, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

let html = readFileSync(join(root, 'game.html'), 'utf8');
html = html
  .replace(/styles\.css\?v=[^"']+/g, `styles.css?v=${hash(styles)}`)
  .replace(/game\.js\?v=[^"']+/g, `game.js?v=${hash(gameJs)}`);
writeFileSync(join(site, 'game.html'), html);

let soundHtml = readFileSync(join(root, 'sound-test.html'), 'utf8');
soundHtml = soundHtml
  .replace(/sound-test\.css\?v=[^"']+/g, `sound-test.css?v=${hash(soundStyles)}`)
  .replace(/sound-test\.js\?v=[^"']+/g, `sound-test.js?v=${hash(soundJs)}`);
writeFileSync(join(site, 'sound-test.html'), soundHtml);

// GitHub Pages otherwise runs Jekyll and can drop unknown files.
writeFileSync(join(site, '.nojekyll'), '');

let bytes = ['game.html', 'styles.css', 'game.js', 'sound-test.html', 'sound-test.css', 'sound-test.js', 'favicon.svg']
  .map((file) => statSync(join(site, file)).size)
  .reduce((sum, size) => sum + size, 0);
for (const file of glbs) bytes += statSync(join(modelOut, file)).size;
bytes += statSync(join(modelOut, 'manifest.json')).size;

console.log(`site staged: ${(bytes / 1024 / 1024).toFixed(2)} MB (${bytes} bytes)`);
console.log(`cache keys: game.js=${hash(gameJs)} styles.css=${hash(styles)} sound-test.js=${hash(soundJs)} models=${Object.keys(manifest).length}`);
if (bytes > 8 * 1024 * 1024) throw new Error('staged site unexpectedly large');
