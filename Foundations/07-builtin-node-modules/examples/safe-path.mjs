// A visitor sends a file name. Does it stay inside our folder?     node safe-path.mjs
import path from 'node:path';

export function insideFolder(folder, name) {
  const base = path.resolve(folder);
  const target = path.resolve(base, name);
  return target.startsWith(base + path.sep) ? target : null;
}

for (const name of ['photo.jpg', 'a/../photo.jpg', '../../etc/passwd', '/etc/passwd', '../uploads-old/x', '.']) {
  console.log(name.padEnd(20), insideFolder('/srv/uploads', name) ?? 'NO');
}
