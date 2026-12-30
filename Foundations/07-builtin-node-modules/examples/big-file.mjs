// Count the lines of a 200 MB file, in two ways. How much memory does it take?     node big-file.mjs
import { createReadStream } from 'node:fs';
import { mkdtemp, open, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fork } from 'node:child_process';

const ways = {
  async 'readFile (all at once)'(file) {
    const data = await readFile(file);
    let lines = 0;
    for (const byte of data) if (byte === 10) lines++;
    return lines;
  },
  async 'stream (piece by piece)'(file) {
    let lines = 0;
    for await (const piece of createReadStream(file)) for (const byte of piece) if (byte === 10) lines++;
    return lines;
  },
};

const [, , way, file] = process.argv;
if (way) {
  const lines = await ways[way](file);
  const mb = Math.round(process.resourceUsage().maxRSS / 1024);
  console.log(`${way.padEnd(24)} ${lines} lines   at most ${mb} MB of memory`);
} else {
  const folder = await mkdtemp(path.join(tmpdir(), 'big-file-'));
  const big = path.join(folder, 'big.log');
  const handle = await open(big, 'w');
  const block = Buffer.from('one line of a log file, 40 bytes long..\n'.repeat(25_000));   // 1 MB
  for (let i = 0; i < 200; i++) await handle.write(block);
  await handle.close();
  for (const name of Object.keys(ways)) {
    await new Promise((resolve) => fork(import.meta.filename, [name, big]).once('exit', resolve));
  }
  await rm(folder, { recursive: true });       // only the folder that was created above
}
