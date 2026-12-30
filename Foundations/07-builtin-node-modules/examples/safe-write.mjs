// Replace a file so that nobody ever sees half of it.     node safe-write.mjs
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

export async function safeWrite(file, data) {
  const draft = `${file}.${crypto.randomUUID()}.tmp`;     // in the same folder!
  try {
    await writeFile(draft, data);
    await rename(draft, file);                             // all or nothing
  } catch (error) {
    await rm(draft, { force: true });
    throw error;
  }
}

if (import.meta.main) {
  const folder = await mkdtemp(path.join(tmpdir(), 'safe-write-'));
  for (const [name, write] of [['writeFile', writeFile], ['safeWrite', safeWrite]]) {
    const file = path.join(folder, 'settings.json');
    const full = JSON.stringify({ list: Array(400_000).fill('tea') });
    await writeFile(file, full);
    let broken = 0;
    let writing = true;
    const reader = (async () => {
      while (writing) try { JSON.parse(await readFile(file, 'utf8')); } catch { broken++; }
    })();
    for (let i = 0; i < 40; i++) await write(file, full);
    writing = false;
    await reader;
    console.log(`${name}: ${broken > 0 ? `somebody read a broken file ${broken} times` : 'never broken'}`);
  }
  await rm(folder, { recursive: true });                   // only the folder created above
}
