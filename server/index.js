import express from 'express';
import { createServer } from 'node:http';
import dgram from 'node:dgram';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { createGameState, handleAction, publicState, ROLES, tickGameState } from './gameState.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const DISCOVERY_PORT = Number(process.env.DISCOVERY_PORT) || 41234;
const SERVER_NAME = process.env.SERVER_NAME || 'Hamurhane Mahalle Restoranı';
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: true }, maxHttpBufferSize: 1e5 });
const game = createGameState();
const CALL_OUTS = new Set(['Hamur Bitti!', 'Fırın Yanıyor!', 'Sipariş Hazır!', 'Kurye Lazım!']);
const chatCooldowns = new Map();

app.use(express.json({ limit: '16kb' }));
app.get('/api/lan-info', (req, res) => res.json({
  name: SERVER_NAME,
  host: getLocalIPv4(),
  port: PORT,
  players: Object.keys(game.players).length,
  rating: game.rating,
}));

const discovery = dgram.createSocket({ type: 'udp4', reuseAddr: true });
discovery.on('message', (message, remote) => {
  let packet;
  try { packet = JSON.parse(message.toString()); } catch { return; }
  if (packet.type !== 'HAMURHANE_DISCOVER') return;
  const response = Buffer.from(JSON.stringify({
    type: 'HAMURHANE_SERVER', name: SERVER_NAME, host: getLocalIPv4(),
    port: PORT, players: Object.keys(game.players).length, rating: game.rating,
  }));
  discovery.send(response, remote.port, remote.address);
});
discovery.on('error', (error) => console.error('LAN keşif UDP hatası:', error.message));
discovery.bind(DISCOVERY_PORT, '0.0.0.0', () => discovery.setBroadcast(true));

app.get('/api/lan-servers', (req, res) => {
  const found = new Map();
  const startedAt = Date.now();
  const scanner = dgram.createSocket('udp4');
  const timeout = setTimeout(() => {
    scanner.close();
    res.json([...found.values()]);
  }, 1400);
  scanner.on('message', (message, remote) => {
    try {
      const packet = JSON.parse(message.toString());
      if (packet.type !== 'HAMURHANE_SERVER' || !Number.isInteger(packet.port)) return;
      const host = isUsableLanAddress(packet.host) ? packet.host : remote.address;
      const address = `${host}:${packet.port}`;
      found.set(address, { ...packet, host, address, ping: Date.now() - startedAt });
    } catch { /* Ignore unrelated LAN broadcasts. */ }
  });
  scanner.on('error', (error) => {
    clearTimeout(timeout);
    scanner.close();
    if (!res.headersSent) res.status(503).json({ error: `LAN taraması başarısız: ${error.message}` });
  });
  scanner.bind(() => {
    scanner.setBroadcast(true);
    scanner.send(Buffer.from(JSON.stringify({ type: 'HAMURHANE_DISCOVER' })), DISCOVERY_PORT, '255.255.255.255');
    scanner.send(Buffer.from(JSON.stringify({ type: 'HAMURHANE_DISCOVER' })), DISCOVERY_PORT, '127.0.0.1');
  });
});

app.use(express.static(path.join(ROOT, 'dist')));
app.get('/{*path}', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(ROOT, 'dist', 'index.html'));
});

io.on('connection', (socket) => {
  socket.emit('state', publicState(game));
  socket.on('join', (payload = {}) => {
    const name = String(payload.name || 'Şef').trim().slice(0, 18) || 'Şef';
    const role = ROLES.includes(payload.role) ? payload.role : 'Kasiyer';
    game.players[socket.id] = {
      name, role, position: [0, 0, 7], rotation: 0, money: 0, heldItem: '',
      lastMove: Date.now(), extinguishers: 0, deliveries: 0, driving: false,
    };
    socket.emit('joined', { id: socket.id, serverName: SERVER_NAME });
    io.emit('toast', `${name} restorana katıldı.`);
    io.emit('state', publicState(game));
  });
  socket.on('role', (role) => {
    const player = game.players[socket.id];
    if (!player || !ROLES.includes(role)) return;
    player.role = role;
    io.emit('state', publicState(game));
  });
  socket.on('move', (position = {}) => {
    const player = game.players[socket.id];
    if (!player || !Array.isArray(position.position) || position.position.length !== 3) return;
    const now = Date.now();
    const elapsed = Math.max(0.016, Math.min(0.25, (now - player.lastMove) / 1000));
    const [x, y, z] = position.position.map(Number);
    if (![x, y, z].every(Number.isFinite)) return;
    const previousX = player.position[0];
    const previousZ = player.position[2];
    const dx = x - previousX;
    const dz = z - previousZ;
    const driving = Boolean(position.driving && player.role === 'Kurye');
    const maxDistance = elapsed * (driving ? 10 : 6) + 0.2;
    const distance = Math.hypot(dx, dz);
    const scale = distance > maxDistance ? maxDistance / distance : 1;
    const candidate = [
      Math.max(-38, Math.min(38, player.position[0] + dx * scale)),
      0,
      Math.max(-34, Math.min(24, player.position[2] + dz * scale)),
    ];
    const houses = [[-30, -16], [-19, -25], [19, -18], [31, -27]];
    const hitsHouse = houses.some(([houseX, houseZ]) => Math.abs(candidate[0] - houseX) < 4.9 && Math.abs(candidate[2] - houseZ) < 3.9);
    const hitsCurb = candidate[2] < -28.8 || candidate[2] > 19;
    if (driving && (hitsHouse || hitsCurb || Math.abs(candidate[0]) > 36)) {
      player.position = [previousX - dx * scale * .16, 0, previousZ - dz * scale * .16];
      socket.emit('collision', { position: player.position });
    } else {
      player.position = candidate;
    }
    player.rotation = Number.isFinite(position.rotation) ? position.rotation : player.rotation;
    player.driving = driving;
    player.lastMove = now;
    socket.broadcast.emit('player-moved', { id: socket.id, position: player.position, rotation: player.rotation, driving: player.driving });
  });
  socket.on('action', (data = {}) => {
    const result = handleAction(game, io, socket.id, data.action, data);
    if (result.error) socket.emit('toast', result.error);
    else io.emit('state', publicState(game));
  });
  socket.on('chat', (payload = {}) => {
    const player = game.players[socket.id];
    if (!player) return;
    const now = Date.now();
    if (now - (chatCooldowns.get(socket.id) || 0) < 500) return;
    chatCooldowns.set(socket.id, now);
    const text = String(payload.text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 180);
    if (!text) return;
    io.emit('chat-message', { id: socket.id, name: player.name, role: player.role, text, time: now });
  });
  socket.on('callout', (message) => {
    const player = game.players[socket.id];
    if (!player || !CALL_OUTS.has(message)) return;
    const now = Date.now();
    player.callout = message;
    player.calloutUntil = now + 3800;
    io.emit('chat-message', { id: socket.id, name: player.name, role: player.role, text: message, time: now, callout: true });
    io.emit('callout', { playerId: socket.id, message, until: player.calloutUntil });
    io.emit('state', publicState(game));
  });
  socket.on('horn', () => {
    const player = game.players[socket.id];
    if (!player || player.role !== 'Kurye' || !player.driving) return;
    socket.broadcast.emit('horn', { playerId: socket.id });
  });
  socket.on('disconnect', () => {
    const player = game.players[socket.id];
    if (!player) return;
    delete game.players[socket.id];
    chatCooldowns.delete(socket.id);
    io.emit('player-left', socket.id);
    io.emit('state', publicState(game));
  });
});

setInterval(() => {
  const previousState = publicState(game);
  tickGameState(game, io);
  for (const player of Object.values(game.players)) {
    if (player.calloutUntil && Date.now() > player.calloutUntil) { player.callout = null; player.calloutUntil = 0; }
  }
  const nextState = publicState(game);
  if (JSON.stringify(previousState) !== JSON.stringify(nextState)) io.emit('state', nextState);
}, 1000).unref();

const beacon = setInterval(() => {
  const packet = Buffer.from(JSON.stringify({ type: 'HAMURHANE_SERVER', name: SERVER_NAME, host: getLocalIPv4(), port: PORT, players: Object.keys(game.players).length, rating: game.rating }));
  discovery.send(packet, DISCOVERY_PORT, '255.255.255.255');
}, 5000);
beacon.unref();

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Hamurhane hazır: http://${getLocalIPv4()}:${PORT}`);
});

function getLocalIPv4() {
  let other = null;
  for (const interfaces of Object.values(os.networkInterfaces())) {
    for (const network of interfaces || []) {
      if (network.family !== 'IPv4' || network.internal) continue;
      if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(network.address)) return network.address;
      if (isUsableLanAddress(network.address)) other ??= network.address;
    }
  }
  return other || '127.0.0.1';
}

function isUsableLanAddress(address) {
  return typeof address === 'string' && address !== '127.0.0.1' && !address.startsWith('169.254.');
}

function shutdown() {
  clearInterval(beacon);
  discovery.close();
  httpServer.close(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
