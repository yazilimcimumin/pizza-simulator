import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState, dayPhase, handleAction, publicState, ROLES, targetPosition, tickGameState } from './gameState.js';

function setup(role = 'Kasiyer') {
  const state = createGameState();
  const position = {
    Kasiyer: [-7.2, 0, 5.3], Aşçı: [0, 0, -3.1], Paketleyici: [7.2, 0, -1.5],
    Kurye: [0, 0, 10.1], Tedarikçi: [9.1, 0, -8.7], Yönetici: [-9, 0, -3.4],
  }[role];
  state.players.player = { name: 'Deneme', role, position, rotation: 0, money: 0, heldItem: '' };
  const events = [];
  const io = { emit: (...args) => events.push(args) };
  return { state, events, io };
}

test('all six roles are available and a cashier creates a kitchen ticket', () => {
  assert.equal(ROLES.length, 6);
  const { state, io } = setup();
  const result = handleAction(state, io, 'player', 'order');
  assert.equal(result.ok, true);
  assert.equal(state.orders.length, 1);
  assert.equal(state.orders[0].stage, 'hamur');
  assert.ok(state.orders[0].house);
});

test('role restrictions and stock checks reject invalid kitchen actions', () => {
  const { state, io } = setup('Kurye');
  assert.equal(handleAction(state, io, 'player', 'order').error, 'Sipariş almak için kasaya geçmelisin.');
  state.players.player.role = 'Aşçı';
  state.players.player.position = [0, 0, -3.1];
  state.inventory.Hamur = 0;
  state.orders.push({ id: 1, recipe: 'Margarita', house: 'Güneş Sokak 12', stage: 'hamur', createdAt: Date.now() });
  assert.match(handleAction(state, io, 'player', 'prepare').error, /stoğu|tükendi/);
  assert.equal(state.orders[0].stage, 'hamur');
});

test('players must be at their assigned station before taking an action', () => {
  const { state, io } = setup();
  state.players.player.position = [0, 0, 0];
  assert.match(handleAction(state, io, 'player', 'order').error, /istasyonuna yaklaş/);
  assert.equal(state.orders.length, 0);
});

test('a courier can only finish their own delivery at the correct address', () => {
  const { state, io } = setup('Kurye');
  const position = targetPosition('Güneş Sokak 12');
  state.orders.push({ id: 1, recipe: 'Sucuklu', house: 'Güneş Sokak 12', stage: 'yolda', courierId: 'player' });
  assert.match(handleAction(state, io, 'player', 'deliver', { orderId: 1 }).error, /posta kutusuna yaklaş/);
  state.players.player.position = [position[0], 0, position[1]];
  assert.equal(handleAction(state, io, 'player', 'deliver', { orderId: 1 }).ok, true);
  assert.equal(state.orders.length, 0);
  assert.ok(state.players.player.money >= 24);
});

test('public state omits private per-connection fields', () => {
  const { state } = setup();
  state.players.player.secret = 'must not be broadcast';
  const output = publicState(state);
  assert.equal(output.players.player.secret, undefined);
  assert.equal(output.players.player.name, 'Deneme');
});

test('supplier restocks a valid ingredient and manager activates a timed bonus', () => {
  const { state, io } = setup('Tedarikçi');
  state.inventory.Hamur = 0;
  assert.equal(handleAction(state, io, 'player', 'supply', { item: 'Hamur' }).ok, true);
  assert.equal(state.inventory.Hamur, 8);
  state.players.player.role = 'Yönetici';
  state.players.player.position = [-9, 0, -3.4];
  assert.equal(handleAction(state, io, 'player', 'rush').ok, true);
  assert.ok(state.rushUntil > Date.now());
});

test('a ticket can be prepared, baked, boxed and delivered end to end', () => {
  const { state, io } = setup();
  assert.equal(handleAction(state, io, 'player', 'order').ok, true);
  const order = state.orders[0];
  order.vip = false;
  order.drink = null;
  state.players.player.role = 'Aşçı';
  state.players.player.position = [0, 0, -3.1];
  assert.equal(handleAction(state, io, 'player', 'prepare', { orderId: order.id }).ok, true);
  assert.equal(order.stage, 'sos');
  assert.equal(handleAction(state, io, 'player', 'prepare', { orderId: order.id }).ok, true);
  assert.equal(order.stage, 'malzeme');
  assert.equal(handleAction(state, io, 'player', 'prepare', { orderId: order.id }).ok, true);
  assert.equal(order.stage, 'fırın');
  order.bakedAt = Date.now() - 6000;
  assert.equal(handleAction(state, io, 'player', 'prepare', { orderId: order.id }).ok, true);
  assert.equal(order.stage, 'hazır');
  assert.equal(state.players.player.money, 0);
  state.players.player.role = 'Paketleyici';
  state.players.player.position = [7.2, 0, -1.5];
  assert.equal(handleAction(state, io, 'player', 'box', { orderId: order.id }).ok, true);
  state.players.player.role = 'Kurye';
  state.players.player.position = [0, 0, 10.1];
  assert.equal(handleAction(state, io, 'player', 'pickup', { orderId: order.id }).ok, true);
  const [x, z] = targetPosition(order.house);
  state.players.player.position = [x, 0, z];
  assert.equal(handleAction(state, io, 'player', 'deliver', { orderId: order.id }).ok, true);
  assert.equal(state.orders.length, 0);
  assert.ok(state.players.player.money >= 24);
  assert.equal(state.restaurantMoney, 312);
});

test('oven tickets show their baking window and reward only a golden bake', () => {
  const { state, io, events } = setup('Aşçı');
  const now = Date.now();
  state.orders.push({
    id: 8, recipe: 'Margarita', house: 'Güneş Sokak 12', stage: 'fırın',
    createdAt: now, bakedAt: now - 8000, patienceUntil: now + 60000,
    cookId: 'player', ovenId: 0,
  });
  assert.equal(publicState(state).orders[0].bakeMood, 'Mükemmel!');
  tickGameState(state, io, now);
  assert.ok(events.some(([event, message]) => event === 'toast' && message.includes('Mükemmel!')));
  state.orders[0].bakedAt = Date.now() - 10000;
  assert.equal(handleAction(state, io, 'player', 'prepare', { orderId: 8 }).ok, true);
  assert.equal(state.players.player.money, 8);
});

test('day cycle and customer moods advance in sync with server time', () => {
  const start = 1000;
  assert.equal(dayPhase(start, start).phase, 'Sabah');
  assert.equal(dayPhase(start + 60000, start).phase, 'Öğle');
  assert.equal(dayPhase(start + 120000, start).phase, 'Altın Saat');
  assert.equal(dayPhase(start + 180000, start).phase, 'Gece');
  const { state, io } = setup();
  const now = Date.now();
  state.orders.push({ id: 1, recipe: 'Margarita', house: 'Güneş Sokak 12', stage: 'hamur', createdAt: now, patienceUntil: now + 20000, mood: 'Mutlu' });
  tickGameState(state, io, now + 1);
  assert.equal(state.orders[0].mood, 'Sabırsız');
  tickGameState(state, io, now + 12000);
  assert.equal(state.orders[0].mood, 'Kızgın');
});

test('burning pizzas ignite nearby counters and extinguisher foam clears the fire', () => {
  const { state, io } = setup();
  const now = Date.now();
  state.orders.push({ id: 4, recipe: 'Margarita', house: 'Güneş Sokak 12', stage: 'fırın', createdAt: now, bakedAt: now - 19000, patienceUntil: now + 60000, cookId: 'player', ovenId: 0 });
  tickGameState(state, io, now + 10);
  assert.equal(state.orders[0].stage, 'yanıyor');
  tickGameState(state, io, now + 6010);
  assert.equal(state.orders[0].stage, 'yangın');
  assert.equal(state.fires.length, 1);
  state.players.player.position = [10.9, 0, -4.8];
  assert.equal(handleAction(state, io, 'player', 'extinguisher').ok, true);
  state.players.player.position = [-1.4, 0, -6.45];
  for (let hit = 0; hit < 4; hit++) assert.equal(handleAction(state, io, 'player', 'spray', { fireId: state.fires[0].id }).ok, true);
  assert.equal(state.fires.length, 0);
  assert.equal(state.players.player.extinguishers, 0);
});

test('VIP delivery increases restaurant rating and payday distributes wages', () => {
  const { state, io, events } = setup('Kurye');
  const [x, z] = targetPosition('Güneş Sokak 12');
  state.players.player.position = [x, 0, z];
  state.orders.push({
    id: 7, recipe: 'Karışık', house: 'Güneş Sokak 12',
    stage: 'yolda', courierId: 'player', vip: true, drink: 'Ayran',
    patienceUntil: Date.now() + 30000,
  });
  assert.equal(handleAction(state, io, 'player', 'deliver', { orderId: 7 }).ok, true);
  assert.equal(state.players.player.money, 75);
  assert.equal(state.rating, 4.95);
  state.nextPaydayAt = Date.now() - 1;
  tickGameState(state, io);
  assert.equal(state.players.player.money, 128);
  assert.ok(events.some(([event]) => event === 'payday'));
});

test('manager can award a teammate, request supplies, and non-managers cannot', () => {
  const { state, io } = setup('Yönetici');
  state.players.teammate = { name: 'Ekibim', role: 'Aşçı', position: [0, 0, 0], money: 0 };
  assert.equal(handleAction(state, io, 'player', 'employee', { targetId: 'teammate' }).ok, true);
  assert.equal(state.employeeOfMonthId, 'teammate');
  assert.equal(handleAction(state, io, 'player', 'emergency-supply').ok, true);
  assert.equal(state.emergencyCrates, 4);
  state.players.teammate.role = 'Aşçı';
  assert.match(handleAction(state, io, 'teammate', 'rush').error, /yalnızca yönetici/);
});
