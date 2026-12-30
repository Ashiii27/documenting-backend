// Keeps the parts of a program apart: a module may only use another one through its front door.
// Run: node boundaries.mjs <folder>     (exits with 1 if a rule is broken, so CI can use it)
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? 'shop');
const ALLOWED = JSON.parse(await readFile(path.join(root, 'modules.json'), 'utf8')); // who may use whom
let problems = 0;

for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.mjs')) continue;
  const file = path.join(entry.parentPath, entry.name);
  const [from] = path.relative(root, file).split(path.sep);
  for (const [, target] of (await readFile(file, 'utf8')).matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
    const [to, ...inside] = path.relative(root, path.resolve(path.dirname(file), target)).split(path.sep);
    if (to === from) continue;
    const where = path.relative(root, file);
    if (!ALLOWED[from]?.includes(to)) report(`${where}: "${from}" may not use "${to}"`);
    else if (inside.join('/') !== 'index.mjs') report(`${where}: use ${to}/index.mjs, not ${to}/${inside.join('/')}`);
  }
}
function report(text) { problems++; console.log(`✗ ${text}`); }
console.log(problems ? `${problems} broken rules` : 'all modules keep to the rules');
process.exit(problems ? 1 : 0);
