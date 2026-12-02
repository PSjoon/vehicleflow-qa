import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { execFileSync } from 'node:child_process';
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const api = path.resolve(web, '../vehicleflow-qa-api');

fs.mkdirSync(path.join(web, 'artifacts'), { recursive: true });

const log = fs.createWriteStream(path.join(web, 'artifacts/e2e-services.log'), {
  flags: 'w',
});

const revisions = {};

for (const [name, cwd] of [
  ['interface', web],
  ['api', api],
]) {
  revisions[name] = {
    commit: execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd,
      encoding: 'utf8',
    }).trim(),
    dirty: !!execFileSync('git', ['status', '--porcelain'], {
      cwd,
      encoding: 'utf8',
    }).trim(),
  };
}

fs.writeFileSync(
  path.join(web, 'artifacts/revisions.json'),
  JSON.stringify(revisions, null, 2),
);

const env = {
  ...process.env,
  API_PORT: '3301',
  SIMULATOR_PORT: '3302',
  SIMULATOR_BASE_URL: 'http://127.0.0.1:3302',
  API_INTERNAL_BASE_URL: 'http://127.0.0.1:3301',
  WEB_ORIGIN: 'http://127.0.0.1:5175',
  ENABLE_DEMO_CONTROLS: 'true',
  COMMAND_TIMEOUT_MS: '5000',
};

const children = [];
const streams = new Set();
let blocked = false;
let closing = false;

function stop(code = 0) {
  if (closing) return;
  closing = true;
  for (const c of children) c.kill();
  for (const res of streams) res.destroy();
  proxy.close();
  log.end();
  process.exitCode = code;
}

function start(args, cwd, extra = {}) {
  const child = spawn(process.execPath, args, {
    cwd,
    env: { ...env, ...extra },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  children.push(child);
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });

  child.on('exit', (code) => {
    if (!closing) stop(code ?? 1);
  });

  return child;
}

async function ready(url) {
  for (let i = 0; i < 100 && !closing; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}

    await delay(100);
  }

  throw new Error('Serviço indisponível: ' + url);
}

const proxy = http.createServer((req, res) => {
  if (req.url === '/__test/sse/off' || req.url === '/__test/sse/on') {
    blocked = req.url.endsWith('/off');
    if (blocked) for (const peer of streams) peer.destroy();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{}');
    return;
  }

  const sse = req.url?.includes('/stream');

  if (sse && blocked) {
    res.writeHead(503);
    res.end();
    return;
  }

  const upstream = http.request(
    {
      hostname: '127.0.0.1',
      port: 3301,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: '127.0.0.1:3301' },
    },
    (incoming) => {
      res.writeHead(incoming.statusCode ?? 502, incoming.headers);

      if (sse) {
        streams.add(res);
        res.flushHeaders();
      }

      incoming.pipe(res);

      res.on('close', () => {
        streams.delete(res);
        incoming.destroy();
        upstream.destroy();
      });
    },
  );

  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502);
    res.end();
  });

  req.pipe(upstream);
});

process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

try {
  await new Promise((resolve, reject) => {
    proxy.once('error', reject);
    proxy.listen(3303, '127.0.0.1', resolve);
  });
  start(['--import', 'tsx', 'src/simulator/server.ts'], api);
  await ready('http://127.0.0.1:3302/health');
  start(['--import', 'tsx', 'src/api/server.ts'], api);
  await ready('http://127.0.0.1:3301/ready');
  start(
    [
      path.join(web, 'node_modules/vite/bin/vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      '5175',
      '--strictPort',
    ],
    web,
    { VITE_API_BASE_URL: 'http://127.0.0.1:3303', VEHICLEFLOW_E2E: 'true' },
  );
} catch (error) {
  console.error(error);
  stop(1);
}
