
const { WebSocketServer } = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const rooms = new Map();
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MEET_X = 48;
const MEET_Z = 48;

const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

const server = http.createServer((req, res) => {
  let pathname;

  try {
    pathname = decodeURIComponent(
      new URL(req.url, 'http://localhost').pathname
    );
  } catch {
    res.writeHead(400);
    return res.end('URL inválida');
  }

  if (pathname === '/') pathname = '/index.html';

  const file = path.resolve(__dirname, '.' + pathname);

  if (!file.startsWith(__dirname + path.sep)) {
    res.writeHead(403);
    return res.end('Acesso negado');
  }

  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Arquivo não encontrado: ' + pathname);
    }

    const type = mime[path.extname(file).toLowerCase()] || 'application/octet-stream';

    res.writeHead(200, {
      'content-type': type,
      'cache-control': 'no-cache'
    });

    res.end(data);
  });
});

const wss = new WebSocketServer({ server });

function makeCode() {
  let c;
  do {
    c = '';
    for (let i = 0; i < 6; i++) {
      c += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  } while (rooms.has(c));
  return c;
}

function send(ws, data) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(data));
  }
}

function players(room) {
  return [...room.players.values()].map(p => ({
    id: p.id,
    name: p.name,
    x: p.x,
    z: p.z,
    yaw: p.yaw
  }));
}

function broadcast(room, data, except = null) {
  for (const p of room.players.values()) {
    if (p.ws !== except) send(p.ws, data);
  }
}

function remove(ws) {
  const p = ws.player;
  if (!p) return;

  const room = rooms.get(p.code);
  ws.player = null;

  if (!room) return;

  room.players.delete(p.id);

  broadcast(room, {
    type: 'player-left',
    playerId: p.id,
    name: p.name,
    players: players(room)
  });

  if (room.players.size === 0) {
    rooms.delete(p.code);
  }
}

wss.on('connection', ws => {
  ws.on('message', raw => {
    let m;

    try {
      m = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (!m || typeof m.type !== 'string') return;

    if (m.type === 'create') {
      const code = makeCode();
      const id = crypto.randomUUID();
      const name = String(m.name || 'Batata').slice(0, 18);

      const room = { players: new Map() };

      const p = {
        id,
        name,
        x: MEET_X,
        z: MEET_Z,
        yaw: 0,
        code,
        ws
      };

      room.players.set(id, p);
      rooms.set(code, room);
      ws.player = p;

      send(ws, {
        type: 'created',
        code,
        playerId: id,
        players: players(room)
      });

      return;
    }

    if (m.type === 'join') {
      const code = String(m.code || '').toUpperCase();
      const room = rooms.get(code);

      if (!room) {
        send(ws, {
          type: 'error',
          message: 'SALA NÃO ENCONTRADA'
        });
        return;
      }

      const id = crypto.randomUUID();

      const p = {
        id,
        name: String(m.name || 'Batata').slice(0, 18),
        x: MEET_X,
        z: MEET_Z,
        yaw: 0,
        code,
        ws
      };

      room.players.set(id, p);
      ws.player = p;

      send(ws, {
        type: 'joined',
        code,
        playerId: id,
        players: players(room)
      });

      broadcast(room, {
        type: 'player-joined',
        player: p,
        players: players(room)
      }, ws);

      return;
    }

    if (m.type === 'move' && ws.player) {
      const p = ws.player;

      p.x = Number.isFinite(m.x)
        ? Math.max(-10000, Math.min(10000, m.x))
        : p.x;

      p.z = Number.isFinite(m.z)
        ? Math.max(-10000, Math.min(10000, m.z))
        : p.z;

      p.yaw = Number.isFinite(m.yaw) ? m.yaw : p.yaw;

      const room = rooms.get(p.code);

      if (room) {
        broadcast(room, {
          type: 'state',
          players: players(room)
        }, ws);
      }
    }
  });

  ws.on('close', () => remove(ws));
  ws.on('error', () => remove(ws));
});

const PORT = process.env.PORT || 8080;

server.listen(PORT, '0.0.0.0', () => {
  console.log('Cidade Batata multiplayer listening on ' + PORT);
});
