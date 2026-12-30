// Replace version 1 with version 2 while people are using it. How many of them notice?
// Run: node deploy.mjs
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

const SERVER = new URL('server.mjs', import.meta.url).pathname;

async function start(version, graceful) {
  const child = spawn(process.execPath, [SERVER], {
    env: { ...process.env, VERSION: version, PORT: 0, GRACEFUL: graceful ? 'yes' : 'no' }, stdio: ['ignore', 'pipe', 'inherit'] });
  const [line] = await once(child.stdout, 'data');
  return { child, port: Number(String(line).match(/port (\d+)/)[1]), ready: true, version };
}

/** A very small load balancer: asks each server "are you ready?" and takes turns. */
function balancer(servers) {
  let turn = 0;
  const checks = setInterval(() => servers.forEach(async (s) => {
    s.ready = await fetch(`http://localhost:${s.port}/ready`).then((res) => res.ok, () => false);
  }), 200);
  const proxy = http.createServer((req, res) => {
    const ready = servers.filter((s) => s.ready);
    if (ready.length === 0) return res.writeHead(503).end();
    const { port } = ready[turn++ % ready.length];
    const forward = http.request({ port, path: req.url, agent: false }, (answer) => {
      res.writeHead(answer.statusCode);
      answer.pipe(res);
    });
    forward.on('error', () => res.writeHead(502).end());
    forward.end();
  }).listen(0);
  return { proxy, stop: () => { clearInterval(checks); proxy.closeAllConnections(); proxy.close(); } };
}

async function deploy(name, { graceful, startNewFirst }) {
  const servers = [await start('v1', graceful)];
  const { proxy, stop } = balancer(servers);
  await once(proxy, 'listening');
  const results = {};
  let busy = true;
  const visitors = Array.from({ length: 20 }, async () => {
    while (busy) {
      const status = await fetch(`http://localhost:${proxy.address().port}/`).then((res) => res.text().then(() => res.status), () => 'broken');
      results[status] = (results[status] ?? 0) + 1;
      await sleep(20);
    }
  });
  await sleep(800);
  const [old] = servers;
  const gone = once(old.child, 'exit');
  if (startNewFirst) {
    servers.push(await start('v2', graceful));
    old.child.kill('SIGTERM');
    await gone;
  } else {
    old.child.kill('SIGTERM');
    await gone;
    servers.push(await start('v2', graceful));
  }
  servers.shift();
  await sleep(800);
  busy = false;
  await Promise.all(visitors);
  servers[0].child.kill('SIGKILL');
  stop();
  const good = results[200] ?? 0;
  const failed = Object.entries(results).filter(([status]) => status !== '200').map(([status, n]) => `${n} × ${status}`).join(', ');
  console.log(`${name.padEnd(42)} ${String(good).padStart(4)} ok   failed: ${failed || 'none'}`);
}

await deploy('stop the old one, then start the new', { graceful: false, startNewFirst: false });
await deploy('start the new one first', { graceful: false, startNewFirst: true });
await deploy('start the new one first, and stop politely', { graceful: true, startNewFirst: true });
