// Pono's bridge, run inside the sandbox (spec 007, proven as the relay of P1 and P7).
// It starts the agent's ACP adapter (stdio JSON-RPC) with only the environment Pono built, numbers
// every line the agent writes, keeps it in a file, and serves it over a WebSocket protected by a
// key. A client that comes back with ?since=<seq> receives what it missed. The agent keeps working
// while nobody is connected. The start message (pass, variables) is never written to the file.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');
const { WebSocketServer } = require('ws');

const KEY = process.env.BRIDGE_KEY;
const PORT = Number(process.env.BRIDGE_PORT || 8790);
const HOME = process.env.HOME;
const LOG = path.join(HOME, 'pono', 'bridge.jsonl');
const BIN = path.join(HOME, 'pono', 'node_modules', '.bin');

// Which bridge this is: Pono replaces one that is not its own version.
const VERSION = createHash('sha256').update(fs.readFileSync(process.argv[1])).digest('hex');

let agent = null; // { proc, adapter }
let seq = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).length : 0;
const clients = new Set();

function emit(entry) {
  seq += 1;
  const line = JSON.stringify({ seq, at: Date.now(), ...entry });
  fs.appendFileSync(LOG, line + '\n');
  for (const ws of clients) if (ws.readyState === 1) ws.send(line);
}

/** A message as the log keeps it: authorization headers (the agent's tools) never written. */
function redacted(msg) {
  const servers = msg && msg.params && msg.params.mcpServers;
  if (!Array.isArray(servers) || servers.length === 0) return msg;
  return {
    ...msg,
    params: {
      ...msg.params,
      mcpServers: servers.map((server) => ({
        ...server,
        headers: (server.headers || []).map((h) => ({ name: h.name, value: '[hidden]' })),
      })),
    },
  };
}

// The agent's commits, seen from the repository's reflog (spec 010). A line is written per
// commit; Pono captures the application then. Checked every second inside the sandbox only.
let watched = null;
function watchCommits(cwd) {
  const reflog = path.join(cwd, '.git', 'logs', 'HEAD');
  if (watched) fs.unwatchFile(watched.file);
  let seen = fs.existsSync(reflog)
    ? fs.readFileSync(reflog, 'utf8').split('\n').filter(Boolean).length
    : 0;
  watched = { file: reflog };
  fs.watchFile(reflog, { interval: 1000 }, () => {
    if (!fs.existsSync(reflog)) return;
    const lines = fs.readFileSync(reflog, 'utf8').split('\n').filter(Boolean);
    for (const line of lines.slice(seen)) {
      const [head, message = ''] = line.split('\t');
      if (!/^commit/.test(message)) continue;
      const sha = head.split(' ')[1];
      emit({ type: 'commit', sha, text: message.replace(/^commit[^:]*:\s*/, '').slice(0, 300) });
    }
    seen = lines.length;
  });
}

function stopAgent() {
  if (!agent) return;
  try {
    process.kill(-agent.proc.pid, 'SIGTERM');
  } catch {
    // already gone
  }
}

function startAgent(message) {
  if (agent) stopAgent();
  const env = message.env || {};
  const home = env.HOME || HOME;
  for (const file of message.files || []) {
    const target = path.join(home, file.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    // A picture comes in base64 (spec 055).
    fs.writeFileSync(target, file.content, { mode: 0o600, encoding: file.encoding || 'utf8' });
  }
  fs.mkdirSync(message.cwd, { recursive: true });
  watchCommits(message.cwd);
  // An adapter written as a plain script runs with this Node (tests, and hosts without shebangs).
  const file = path.join(BIN, message.adapter);
  const extra = message.args || [];
  const [command, args] = file.endsWith('.cjs')
    ? [process.execPath, [file, ...extra]]
    : [file, extra];
  const proc = spawn(command, args, {
    cwd: message.cwd,
    env, // only what Pono built: the bridge's own variables (its key) never reach the agent
    stdio: ['pipe', 'pipe', 'pipe'],
    detached: true, // its own process group: stopping the agent stops its children too
  });
  agent = { proc, adapter: message.adapter };
  let buffer = '';
  proc.stdout.on('data', (data) => {
    buffer += data.toString();
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i).trim();
      buffer = buffer.slice(i + 1);
      if (!line) continue;
      try {
        emit({ type: 'out', msg: JSON.parse(line) });
      } catch {
        emit({ type: 'stdout', text: line.slice(0, 2000) });
      }
    }
  });
  proc.stderr.on('data', (data) => emit({ type: 'stderr', text: data.toString().slice(0, 2000) }));
  proc.on('error', (error) => emit({ type: 'stderr', text: String(error.message).slice(0, 500) }));
  proc.on('exit', (code) => {
    emit({ type: 'exit', code });
    if (agent && agent.proc === proc) agent = null;
  });
  emit({ type: 'started', adapter: message.adapter, pid: proc.pid });
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.setHeader('content-type', 'application/json');
    return res.end(
      JSON.stringify({ ok: true, seq, agent: agent ? agent.adapter : null, version: VERSION }),
    );
  }
  res.statusCode = 404;
  res.end();
});
const wss = new WebSocketServer({ noServer: true });
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://bridge');
  if (!KEY || url.searchParams.get('key') !== KEY) {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    const since = Number(url.searchParams.get('since') || 0);
    if (fs.existsSync(LOG)) {
      for (const line of fs.readFileSync(LOG, 'utf8').split('\n')) {
        if (line && JSON.parse(line).seq > since) ws.send(line);
      }
    }
    clients.add(ws);
    ws.on('close', () => clients.delete(ws));
    ws.on('message', (data) => {
      let message;
      try {
        message = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (message.type === 'start') startAgent(message);
      else if (message.type === 'rpc') {
        if (!agent) return emit({ type: 'error', text: 'no agent running' });
        agent.proc.stdin.write(JSON.stringify(message.msg) + '\n');
        emit({ type: 'in', msg: redacted(message.msg) });
      } else if (message.type === 'stop') stopAgent();
      // A step Pono adds to the feed (the agent's share_progress), numbered with the rest.
      else if (message.type === 'note') {
        emit({
          type: 'note',
          key: String(message.key || '').slice(0, 64),
          text: String(message.text || '').slice(0, 500),
        });
      }
    });
  });
});
server.listen(PORT, () => emit({ type: 'bridge', port: PORT }));
