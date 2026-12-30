// Are the tests any good? Break the code on purpose and see if they notice.
// Works on copies in a temporary folder. Run: node mutants.mjs
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const here = import.meta.dirname;
const original = await readFile(path.join(here, 'cart.mjs'), 'utf8');
const MUTANTS = [
  ['cents < 0', 'cents <= 0'],
  ['percent <= 100', 'percent < 100'],
  ['percent >= 0', 'percent >= -5'],
  ['100 - percent', '100 + percent'],
  ['Math.round', 'Math.floor'],
  ['people < 1', 'people < 0'],
  ['i < extra', 'i <= extra'],
];

async function survives(testFile, [from, to]) {
  if (original.split(from).length !== 2) throw new Error(`"${from}" must appear exactly once`);
  const folder = await mkdtemp(path.join(tmpdir(), 'mutant-'));
  try {
    await writeFile(path.join(folder, 'cart.mjs'), original.replace(from, to));
    await copyFile(path.join(here, testFile), path.join(folder, testFile));
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    return await new Promise((resolve) => {
      execFile(process.execPath, ['--test', testFile], { cwd: folder, env, timeout: 30_000 }, (err) => resolve(!err));
    });
  } finally {
    await rm(folder, { recursive: true });
  }
}

for (const testFile of ['weak.mjs', 'cart.test.mjs']) {
  console.log(`\n${testFile}`);
  let caught = 0;
  for (const mutant of MUTANTS) {
    const alive = await survives(testFile, mutant);
    if (!alive) caught++;
    console.log(`  ${alive ? 'NOT NOTICED' : 'caught     '}  ${mutant.join('  →  ')}`);
  }
  console.log(`  ${caught} of ${MUTANTS.length} caught`);
}
