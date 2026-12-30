import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';

const SERVER = new URL('server.mjs', import.meta.url).pathname;

test('finishes a running request before it stops', async () => {
  const child = spawn(process.execPath, [SERVER], { env: { ...process.env, PORT: 0, DRAIN_MS: 50, VERSION: 'test' } });
  const [line] = await once(child.stdout, 'data');
  const base = `http://localhost:${String(line).match(/port (\d+)/)[1]}`;
  assert.equal((await fetch(`${base}/ready`)).status, 200);

  const running = fetch(base); // takes 300 ms
  await new Promise((done) => setTimeout(done, 100));
  child.kill('SIGTERM');
  assert.equal(await (await running).text(), 'hello from test\n');
  const [code] = await once(child, 'exit');
  assert.equal(code, 0);
});
