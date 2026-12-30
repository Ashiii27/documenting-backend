// What happens to an error that nobody waits for? Each case runs in its own process.
//
//   node forgotten.mjs

import { spawnSync } from 'node:child_process';

const setup = `
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const fail = async (ms) => { await wait(ms); throw new Error('no connection'); };
  const ok = async (ms) => { await wait(ms); return 'ok'; };
`;
const cases = {
  'try without await': `
    try { fail(10); } catch { console.log('caught'); }
    await wait(50); console.log('still alive');`,
  'try with await': `
    try { await fail(10); } catch { console.log('caught'); }
    await wait(50); console.log('still alive');`,
  'forEach with async': `
    try { [1].forEach(async () => { await fail(10); }); } catch { console.log('caught'); }
    await wait(50); console.log('still alive');`,
  'started first, awaited later': `
    try { const a = ok(50); const b = fail(10); await a; await b; } catch { console.log('caught'); }
    await wait(50); console.log('still alive');`,
  'the same with Promise.all': `
    try { await Promise.all([ok(50), fail(10)]); } catch { console.log('caught'); }
    await wait(50); console.log('still alive');`,
};

for (const [name, code] of Object.entries(cases)) {
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', setup + code], { encoding: 'utf8' });
  const said = run.stdout.trim().split('\n').filter(Boolean).join(', ') || '(nothing)';
  console.log(`${name.padEnd(30)} ${said.padEnd(22)} ${run.status === 0 ? '' : `THE PROCESS ENDED with ${run.status}`}`.trimEnd());
}
