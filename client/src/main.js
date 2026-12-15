import * as THREE from 'three';
import { io } from 'socket.io-client';
import { GraphicsEngine } from './core/GraphicsEngine.js';
import { RestaurantWorld } from './world/RestaurantWorld.js';
import { PlayerManager } from './entities/PlayerManager.js';
import { SoundFX } from './audio/SoundFX.js';
import './ui/app.css';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#world');
const engine = new GraphicsEngine(canvas);
const world = new RestaurantWorld(engine.scene);
const players = new PlayerManager(engine.scene);
const sound = new SoundFX();
const cameraTarget = new THREE.Vector3();
const keys = new Set();
const roles = ['Kasiyer', 'Aşçı', 'Paketleyici', 'Kurye', 'Tedarikçi', 'Yönetici'];
const roleHelp = {
  Kasiyer: 'Mahallenin siparişlerini kasadan al',
  Aşçı: 'Hamuru aç, sosla, taş fırını takip et',
  Paketleyici: 'Sıcak pizzayı kutula, adrese hazırla',
  Kurye: 'Paketini al, mahalleye güvenle yetiştir',
  Tedarikçi: 'Depodan mutfağa eksikleri tamamla',
  Yönetici: 'Ekibi izle, yoğun saat bonusunu başlat',
};

let socket;
let game = { players: {}, orders: [], inventory: {}, restaurantMoney: 0, fires: [], dayTime: 0, dayLength: 240000 };
let myId = null;
let myPosition = new THREE.Vector3(0, 0, 7);
let yaw = 0;
let pitch = -.13;
let lastMoveSent = 0;
let lastToast = '';
let lastRole = '';
let driving = false;
const vehicleVelocity = new THREE.Vector3();
let currentTarget = null;
let mouseDown = false;
let lastFrameTime = 0;
let lastSprayAt = 0;
let lastHornAt = 0;

function connect(address = window.location.origin) {
  if (socket) socket.disconnect();
  const endpoint = address.startsWith('http') ? address : `http://${address}`;
  socket = io(endpoint, { transports: ['polling', 'websocket'], timeout: 5000 });
  socket.on('connect', () => {
    myId = socket.id;
    players.setLocalId(myId);
    socket.emit('join', { name: $('#player-name').value.trim() || 'Şef', role: 'Kasiyer' });
    $('#lobby-message').textContent = 'Restorana bağlanılıyor…';
  });
  socket.on('connect_error', () => {
    $('#lobby-message').textContent = 'Bağlantı kurulamadı. Sunucu adresini ve ağ bağlantını kontrol et.';
    showToast('Sunucuya bağlanılamadı.');
  });
  socket.on('joined', ({ serverName }) => {
    $('#server-name').textContent = serverName.toLocaleUpperCase('tr-TR');
    $('#lobby').classList.add('hidden');
    $('#game-ui').classList.remove('hidden');
    $('#lobby-message').textContent = '';
    sound.play('sipariş');
  });
  socket.on('state', (state) => {
    const previousIds = new Set(Object.keys(game.players || {}));
    game = state;
    for (const player of Object.values(state.players)) {
      players.update(player);
      previousIds.delete(player.id);
      if (player.id === myId) {
        myPosition.set(...player.position);
        if (player.role !== lastRole) {
          lastRole = player.role;
          sound.engine(false);
          driving = false;
          vehicleVelocity.set(0, 0, 0);
          updateRole(player.role);
        }
      }
    }
    for (const id of previousIds) players.remove(id);
    updateHud();
  });
  socket.on('player-moved', ({ id, position, rotation, driving: isDriving }) => {
    const player = game.players[id];
    if (player) players.update({ ...player, position, rotation, driving: Boolean(isDriving) });
  });
  socket.on('player-left', (id) => players.remove(id));
  socket.on('toast', (message) => {
    showToast(message);
    sound.play(message);
  });
  socket.on('chat-message', (message) => appendChat(message));
  socket.on('foam', ({ position, fireId }) => {
    world.spawnFoam(position, fireId);
    sound.spray();
  });
  socket.on('horn', () => sound.horn());
  socket.on('payday', ({ players: paydayPlayers }) => {
    const total = paydayPlayers.reduce((sum, player) => sum + player.amount, 0);
    $('#payday-message').textContent = `Ekip maaşları ödendi · Toplam ₺${total.toLocaleString('tr-TR')}. Emeğinize sağlık!`;
    $('#payday-banner').classList.remove('hidden');
    sound.payday();
    clearTimeout(paydayBannerTimeout);
    paydayBannerTimeout = setTimeout(() => $('#payday-banner').classList.add('hidden'), 6500);
  });
  socket.on('vip-arrival', () => sound.vip());
  socket.on('alarm', ({ active }) => sound.alarm(active));
  socket.on('collision', ({ position }) => {
    myPosition.set(...position);
    vehicleVelocity.multiplyScalar(-.45);
    showToast('Kaldırıma çarptın! Scooter sarsıldı.');
  });
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  const earnings = message.match(/₺(\d+)/);
  if (earnings) {
    const popup = $('#money-pop');
    popup.textContent = `+₺${earnings[1]}`;
    popup.classList.remove('pop');
    requestAnimationFrame(() => popup.classList.add('pop'));
  }
  clearTimeout(lastToast);
  lastToast = setTimeout(() => toast.classList.remove('visible'), 3200);
}

let paydayBannerTimeout;

function appendChat(message) {
  const list = $('#chat-messages');
  const row = document.createElement('div');
  row.className = `chat-line${message.callout ? ' chat-callout' : ''}`;
  const who = document.createElement('strong');
  who.textContent = `${message.name} · ${message.role}`;
  const text = document.createElement('span');
  text.textContent = message.text;
  row.append(who, text);
  list.append(row);
  list.scrollTop = list.scrollHeight;
  while (list.children.length > 40) list.firstElementChild.remove();
}

function openChat() {
  $('#chat-panel').classList.remove('hidden');
  $('#chat-input').focus();
}

function updateRole(role) {
  $('#role-name').textContent = role;
  $('#role-subtitle').textContent = roleHelp[role] || '';
  $('#manager-card').classList.toggle('hidden', role !== 'Yönetici');
  $('#manager-card').classList.toggle('expanded', false);
  const options = $('#role-options');
  options.innerHTML = '';
  for (const choice of roles) {
    const button = document.createElement('button');
    button.className = `role-option${choice === role ? ' selected' : ''}`;
    button.innerHTML = `<span class="role-symbol">${['◎', '♨', '▱', '↗', '▦', '✦'][roles.indexOf(choice)]}</span><span>${choice}<small>${roleHelp[choice]}</small></span><span class="role-arrow">→</span>`;
    button.addEventListener('click', () => {
      socket?.emit('role', choice);
      $('#role-modal').classList.add('hidden');
      showToast(`Görev değişti: ${choice}`);
    });
    options.append(button);
  }
}

function updateHud() {
  const mine = game.players[myId];
  if (!mine) return;
  $('#player-count').textContent = `${Object.keys(game.players).length} OYUNCU`;
  $('#day-phase').textContent = `${(game.dayPhase || 'Sabah').toLocaleUpperCase('tr-TR')} · ${clockText(game.dayTime || 0)}`;
  $('#restaurant-rating').textContent = `★ ${Number(game.rating || 4.8).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}`;
  const paydaySeconds = Math.max(0, Math.ceil(((game.nextPaydayAt || Date.now()) - Date.now()) / 1000));
  $('#payday-countdown').textContent = `${String(Math.floor(paydaySeconds / 60)).padStart(2, '0')}:${String(paydaySeconds % 60).padStart(2, '0')}`;
  $('#restaurant-money').textContent = `₺${Math.round(game.restaurantMoney).toLocaleString('tr-TR')}`;
  $('#player-money').textContent = `₺${Math.round(mine.money).toLocaleString('tr-TR')}`;
  $('#held-item').textContent = mine.heldItem ? `ELİNDE  ·  ${mine.heldItem.toLocaleUpperCase('tr-TR')}` : 'ELİN BOŞ';
  $('#order-count').textContent = game.orders.length;
  const orderList = $('#order-list');
  if (!game.orders.length) {
    orderList.innerHTML = '<div class="empty-note">İlk siparişi bekliyoruz…</div>';
  } else {
    const labels = { hamur: 'HAMUR AÇ', sos: 'SOS EKLE', malzeme: 'ÜST MALZEME EKLE', fırın: 'PİŞİYOR', yanıyor: 'YANMIŞ · ÇÖPE AT', yangın: 'YANGIN · SÖNDÜR', hazır: 'PAKETLENECEK', paketli: 'TESLİMAT RAFINDA', yolda: 'YOLDA' };
    const colors = { hamur: 'amber', sos: 'amber', malzeme: 'amber', fırın: 'orange', yanıyor: 'orange', yangın: 'orange', hazır: 'green', paketli: 'blue', yolda: 'blue' };
    orderList.innerHTML = game.orders.map((order) => {
      const progress = order.patienceUntil ? Math.max(0, Math.round((order.patienceUntil - Date.now()) / (order.vip ? 550 : 1000))) : 100;
      const mood = order.mood === 'Kızgın' ? '😠 KIZGIN' : order.mood === 'Sabırsız' ? '⌛ SABIRSIZ' : order.vip ? '★ VIP' : '☻ MUTLU';
      const stageLabel = order.stage === 'fırın' ? order.bakeMood || labels.fırın : labels[order.stage] || order.stage;
      return `<article class="order-card ${order.vip ? 'vip-order' : ''}"><div class="order-top"><span class="order-number">#${String(order.id).padStart(3, '0')} · ${mood}</span><span class="order-stage ${colors[order.stage]}">${stageLabel}</span></div><strong>${order.recipe}${order.drink ? ` + ${order.drink}` : ''}</strong><div class="order-address">⌖ &nbsp;${order.house}</div><div class="patience-track"><span class="${order.mood === 'Kızgın' ? 'angry' : order.mood === 'Sabırsız' ? 'impatient' : 'patient'}" style="width:${progress}%"></span></div></article>`;
    }).join('');
  }
  $('#inventory-list').innerHTML = Object.entries(game.inventory).map(([name, count]) => {
    const amount = Math.min(100, count / 30 * 100);
    return `<div class="stock-row"><div><span>${name}</span><strong>${count}</strong></div><div class="stock-track"><i style="width:${amount}%;opacity:${count < 5 ? '.45' : '1'}"></i></div></div>`;
  }).join('');
  const station = world.nearestStation(mine.position, mine.role);
  const drinkStation = world.nearestDrinkStation(mine.position, mine.role);
  const atTrash = Math.hypot(mine.position[0] - 5.5, mine.position[2] + 3) < 3.2;
  const atExtinguisher = world.nearestExtinguisher(mine.position);
  $('#interaction-hint').textContent = mine.role === 'Kurye' && station?.id === 'courier'
    ? driving ? 'F  ·  SCOOTERDEN İN  •  W A S D  SÜRÜŞ' : 'F  ·  SCOOTERA BİN  •  W A S D  SÜRÜŞ'
    : mine.extinguishers ? 'SOL TIK / BOŞLUK  ·  KÖPÜK SIK' : atExtinguisher ? 'E  ·  YANGIN SÖNDÜRÜCÜ AL' : atTrash ? 'E  ·  YANMIŞ PİZZAYI ÇÖPE AT' : drinkStation ? 'E  ·  İÇECEK SEÇ' : 'W A S D  ·  HAREKET  •  SAHNEYE TIKLA  ·  FAREYLE BAKIŞ';
  const delivery = mine.role === 'Kurye' && game.orders.find((order) => order.stage === 'yolda' && game.players[order.courierId]?.id === myId);
  const house = delivery ? world.houseLabels?.find((item) => item.house.name === delivery.house) : null;
  currentTarget = delivery || station;
  if (delivery && house) {
    const targetX = house.house.position[0] + (house.house.position[0] < 0 ? -4.2 : 4.2);
    const targetZ = house.house.position[1] + 5.1;
    const d = Math.hypot(mine.position[0] - targetX, mine.position[2] - targetZ);
    $('#action-hint').classList.add('active');
    $('#action-hint').innerHTML = `<kbd>E</kbd><span>${d < 5 ? 'Teslimatı tamamla' : `${delivery.house} · ${Math.round(d)} m`}</span>`;
    house.address.material.color.set(d < 6 ? '#bce2ad' : '#ffe6ad');
  } else {
    $('#action-hint').classList.toggle('active', Boolean(station));
    $('#action-hint').innerHTML = station ? `<kbd>E</kbd><span>${station.label.split('·')[1]?.trim() || 'Etkileş'}</span>` : '<span>Görev istasyonuna yaklaş</span>';
  }
  if (game.rushUntil > Date.now()) {
    $('#rush-button').textContent = `KAMPANYA AKTİF · ${Math.ceil((game.rushUntil - Date.now()) / 1000)} sn`;
    $('#rush-button').disabled = true;
  } else {
    $('#rush-button').textContent = 'Yoğun Saat Kampanyası';
    $('#rush-button').disabled = false;
  }
  const teamSummary = roles.map((role) => `${role} ${game.roles?.[role] || 0}`).join('  ·  ');
  $('#team-summary').textContent = `${teamSummary}\nCiro ₺${Math.round(game.revenue || 0).toLocaleString('tr-TR')} · Gider ₺${Math.round(game.expenses || 0).toLocaleString('tr-TR')}`;
  const select = $('#employee-select');
  const selected = select.value;
  const teammateList = Object.values(game.players).filter((player) => player.id !== myId);
  if ([...select.options].map((option) => option.value).join('|') !== teammateList.map((player) => player.id).join('|')) {
    select.replaceChildren(new Option('Ekip arkadaşını seç', ''));
    for (const player of teammateList) select.add(new Option(`${player.name} · ${player.role}`, player.id));
    if (teammateList.some((player) => player.id === selected)) select.value = selected;
  }
  $('#fire-alert').classList.toggle('hidden', !game.fires?.length);
  const gps = $('#gps-card');
  gps.classList.toggle('hidden', mine.role !== 'Kurye');
  if (mine.role === 'Kurye') {
    const deliveryOrder = game.orders.find((order) => order.stage === 'yolda' && order.courierId === myId) || game.orders.find((order) => order.stage === 'paketli');
    const destination = deliveryOrder && world.houseLabels?.find((item) => item.house.name === deliveryOrder.house);
    if (destination) {
    const targetX = destination.house.position[0] + (destination.house.position[0] < 0 ? -4.2 : 4.2);
    const targetZ = destination.house.position[1] + 5.1;
    const dx = targetX - mine.position[0];
    const dz = targetZ - mine.position[2];
      const bearing = Math.atan2(dx, -dz) - yaw;
      $('#gps-direction').style.transform = `rotate(${bearing}rad)`;
      $('#gps-address').textContent = destination.house.name.toLocaleUpperCase('tr-TR');
      $('#gps-distance').textContent = `${Math.round(Math.hypot(dx, dz))} M · ${deliveryOrder.stage === 'paketli' ? 'PAKETİ AL' : 'ADRESE GİT'}`;
    } else {
      $('#gps-address').textContent = 'TESLİMAT RAFINA GİT';
      $('#gps-distance').textContent = 'PAKETLENMİŞ SİPARİŞ BEKLENİYOR';
    }
  }
}

function clockText(dayTime) {
  const hours = Math.floor(dayTime / (game.dayLength || 240000) * 24);
  return `${String(hours).padStart(2, '0')}:00`;
}

function interact() {
  if (!socket || !myId) return;
  const mine = game.players[myId];
  if (!mine) return;
  if (world.nearestExtinguisher(mine.position)) {
    socket.emit('action', { action: 'extinguisher' });
    return;
  }
  if (Math.hypot(mine.position[0] - 5.5, mine.position[2] + 3) < 3.2) {
    const burnt = game.orders.find((order) => ['yanıyor', 'yangın'].includes(order.stage));
    if (burnt) socket.emit('action', { action: 'discard', orderId: burnt.id });
    else showToast('Çöp kutusu boş. Yanmış pizzalar buraya atılır.');
    return;
  }
  const drinkStation = world.nearestDrinkStation(mine.position, mine.role);
  if (drinkStation) {
    const item = ['Kola', 'Ayran', 'Gazoz'][Math.floor(Math.random() * 3)];
    socket.emit('action', { action: 'drink', item });
    return;
  }
  if (mine.extinguishers > 0) {
    showToast('Söndürücü elinde. Alevlere bakıp sol tıkla veya Boşluk tuşla.');
    return;
  }
  if (mine.role === 'Kurye') {
    const delivery = game.orders.find((order) => order.stage === 'yolda' && order.courierId === myId);
    if (delivery) {
      socket.emit('action', { action: 'deliver', orderId: delivery.id });
      return;
    }
  }
  const station = world.nearestStation(mine.position, mine.role);
  if (!station) {
    showToast('Görev istasyonuna yaklaşınca E tuşuyla etkileşebilirsin.');
    return;
  }
  const actions = { cashier: 'order', kitchen: 'prepare', boxing: 'box', courier: 'pickup', supply: 'supply', manager: 'rush' };
  socket.emit('action', { action: actions[station.id] });
  if (station.id === 'cashier') sound.play('sipariş');
  if (station.id === 'kitchen') sound.play('fırın');
  if (station.id === 'boxing') sound.play('kutu');
}

function sprayFoam(now = performance.now()) {
  if (!socket || now - lastSprayAt < 220 || !game.players[myId]?.extinguishers || !game.fires?.length) return;
  const mine = game.players[myId];
  const fire = [...game.fires].sort((a, b) => Math.hypot(a.x - mine.position[0], a.z - mine.position[2]) - Math.hypot(b.x - mine.position[0], b.z - mine.position[2]))[0];
  socket.emit('action', { action: 'spray', fireId: fire.id });
  lastSprayAt = now;
}

function showManagementPanel() {
  if (game.players[myId]?.role !== 'Yönetici') return;
  $('#manager-card').classList.toggle('expanded');
}

function changeRole() {
  if (!socket) return;
  const mine = game.players[myId];
  const index = roles.indexOf(mine?.role);
  socket.emit('role', roles[(index + 1) % roles.length]);
}

function updateMovement(dt, now) {
  if (!myId || $('#game-ui').classList.contains('hidden')) return;
  const forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
  const side = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  if (!forward && !side && !driving) return;
  const employeeBoost = game.employeeOfMonthId === myId ? 1.16 : 1;
  let speed = 5.3 * employeeBoost;
  if (driving) {
    yaw -= side * dt * (1.35 + Math.min(vehicleVelocity.length() / 8, 1) * .55);
    if (forward) {
      const direction = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(Math.sign(forward));
      vehicleVelocity.addScaledVector(direction, 17 * dt);
    }
    vehicleVelocity.multiplyScalar(forward ? 1 : Math.exp(-2.7 * dt));
    vehicleVelocity.clampLength(0, 8.25 * employeeBoost);
    speed = vehicleVelocity.length();
    myPosition.addScaledVector(vehicleVelocity, dt);
  } else if (forward || side) {
    const direction = new THREE.Vector3(
      Math.sin(yaw) * forward + Math.cos(yaw) * side,
      0,
      -Math.cos(yaw) * forward + Math.sin(yaw) * side,
    ).normalize();
    myPosition.addScaledVector(direction, speed * dt);
    vehicleVelocity.set(0, 0, 0);
  } else return;
  myPosition.x = THREE.MathUtils.clamp(myPosition.x, -38, 38);
  myPosition.z = THREE.MathUtils.clamp(myPosition.z, -34, 24);
  if (driving) {
    const houses = world.houseLabels?.map((item) => item.house.position) || [];
    const hitsHouse = houses.some(([x, z]) => Math.abs(myPosition.x - x) < 4.9 && Math.abs(myPosition.z - z) < 3.9);
    const hitsCurb = myPosition.z < -28.8 || myPosition.z > 19 || Math.abs(myPosition.x) > 36;
    if (hitsHouse || hitsCurb) {
      myPosition.x -= vehicleVelocity.x * dt * 1.16;
      myPosition.z -= vehicleVelocity.z * dt * 1.16;
      vehicleVelocity.multiplyScalar(-.38);
      sound.tone(105, .11, 'triangle', .025, 65);
    }
  }
  const mine = players.players.get(myId);
  if (mine) {
    mine.group.position.copy(myPosition);
    mine.group.userData.moving = true;
    mine.group.rotation.y = -yaw;
  }
  if (driving && world.scooter) {
    world.scooter.position.set(myPosition.x, 0, myPosition.z);
    world.scooter.rotation.y = Math.PI - yaw;
    world.scooter.userData.wheels.forEach((wheel, index) => {
      wheel.rotation.x += dt * speed;
      if (index === 0) wheel.rotation.y = side * .2;
    });
    world.scooter.userData.brakeLight.material.emissiveIntensity = forward ? .22 : .9;
  }
  if (now - lastMoveSent > 65) {
    socket?.emit('move', { position: myPosition.toArray(), rotation: yaw, driving });
    lastMoveSent = now;
  }
}

function updateCamera() {
  const target = new THREE.Vector3(myPosition.x, myPosition.y + 1.05, myPosition.z);
  const distance = driving ? 5.6 : 5.2;
  const desired = new THREE.Vector3(
    myPosition.x - Math.sin(yaw) * Math.cos(pitch) * distance,
    myPosition.y + 2.45 - Math.sin(pitch) * distance,
    myPosition.z + Math.cos(yaw) * Math.cos(pitch) * distance,
  );
  engine.camera.position.lerp(desired, .16);
  cameraTarget.copy(target);
  engine.camera.lookAt(cameraTarget);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = lastFrameTime ? Math.min(.05, (now - lastFrameTime) / 1000) : 1 / 60;
  lastFrameTime = now;
  const seconds = now / 1000;
  updateMovement(dt, now);
  updateCamera();
  engine.update(dt);
  if (game.dayLength) {
    const syncedDayTime = ((game.dayTime || 0) + Math.max(0, Date.now() - (game.serverTime || Date.now()))) % game.dayLength;
    engine.updateDayCycle(syncedDayTime, game.dayLength);
  }
  world.update(seconds, game);
  players.animate(seconds, dt);
  if (now - lastMoveSent > 500) {
    for (const entry of players.players.values()) entry.group.userData.moving = false;
  }
  engine.render();
}

$('#host-button').addEventListener('click', () => { sound.unlock(); connect(); });
$('#manual-join').addEventListener('click', () => {
  const address = $('#server-address').value.trim();
  if (!address) { $('#lobby-message').textContent = 'Önce sunucu IP adresini yaz.'; return; }
  sound.unlock();
  connect(address.includes('://') ? address : `http://${address}`);
});
$('#discover-button').addEventListener('click', async () => {
  const button = $('#discover-button');
  const list = $('#server-list');
  button.disabled = true; button.innerHTML = '<span class="radar-dot scanning"></span> LAN AĞI TARANIYOR…';
  list.innerHTML = '<div class="empty-note">Aynı ağdaki restoranlar aranıyor…</div>';
  try {
    const started = performance.now();
    const response = await fetch('/api/lan-servers');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'LAN sunucuları bulunamadı.');
    if (!data.length) list.innerHTML = '<div class="empty-note">Henüz restoran bulunamadı.<br />Arkadaşından sunucuyu açmasını iste veya adresini elle gir.</div>';
    else {
      list.replaceChildren();
      for (const server of data) {
        const row = document.createElement('div'); row.className = 'server-row';
        const light = document.createElement('div'); light.className = 'server-light';
        const info = document.createElement('div'); info.className = 'server-info';
        const name = document.createElement('strong'); name.textContent = server.name || 'Hamurhane';
        const detail = document.createElement('small'); detail.textContent = `${server.host}:${server.port} · ${server.players} oyuncu · ★ ${server.rating}`;
        const ping = document.createElement('span'); ping.className = 'server-ping'; ping.textContent = `${server.ping ?? Math.round(performance.now() - started)} ms`;
        const join = document.createElement('button'); join.className = 'button button-small'; join.textContent = 'Katıl';
        join.addEventListener('click', () => { sound.unlock(); connect(`${server.host}:${server.port}`); });
        info.append(name, detail); row.append(light, info, ping, join); list.append(row);
      }
    }
  } catch (error) {
    list.innerHTML = `<div class="empty-note">${error.message}</div>`;
  } finally {
    button.disabled = false; button.innerHTML = '<span class="radar-dot"></span> LAN Sunucularını Bul';
  }
});
$('#leave-button').addEventListener('click', () => {
  sound.engine(false);
  socket?.disconnect(); socket = null; myId = null; $('#game-ui').classList.add('hidden'); $('#lobby').classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
});
$('#role-button').addEventListener('click', () => $('#role-modal').classList.remove('hidden'));
$('#close-roles').addEventListener('click', () => $('#role-modal').classList.add('hidden'));
$('#role-modal').addEventListener('click', (event) => {
  if (event.target === $('#role-modal')) $('#role-modal').classList.add('hidden');
});
$('#rush-button').addEventListener('click', () => socket?.emit('action', { action: 'rush' }));
$('#employee-button').addEventListener('click', () => {
  const targetId = $('#employee-select').value;
  if (!targetId) { showToast('Önce ekip arkadaşını seç.'); return; }
  socket?.emit('action', { action: 'employee', targetId });
});
$('#supply-button').addEventListener('click', () => socket?.emit('action', { action: 'emergency-supply' }));
$('#manager-card .panel-heading').addEventListener('click', showManagementPanel);
$('#chat-toggle').addEventListener('click', openChat);
$('#chat-close').addEventListener('click', () => $('#chat-panel').classList.add('hidden'));
$('#chat-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = $('#chat-input');
  const text = input.value.trim();
  if (text) socket?.emit('chat', { text });
  input.value = '';
  input.focus();
});
document.querySelectorAll('[data-callout]').forEach((button) => {
  button.addEventListener('click', () => socket?.emit('callout', button.dataset.callout));
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Enter' && !event.repeat) {
    if ($('#chat-panel').classList.contains('hidden')) {
      event.preventDefault();
      openChat();
    } else if (document.activeElement !== $('#chat-input')) {
      event.preventDefault();
      $('#chat-input').focus();
    }
    return;
  }
  if (event.code === 'Escape' && !$('#chat-panel').classList.contains('hidden')) {
    $('#chat-panel').classList.add('hidden');
    $('#chat-input').blur();
    return;
  }
  if (document.activeElement === $('#chat-input')) return;
  if (event.code === 'Tab') {
    event.preventDefault();
    if (!$('#game-ui').classList.contains('hidden')) changeRole();
  }
  if (event.code === 'KeyE' && !event.repeat) interact();
  if (event.code === 'KeyM' && !event.repeat) showManagementPanel();
  if (event.code === 'Space' && !event.repeat) {
    if (game.players[myId]?.extinguishers) sprayFoam();
    else if (driving) vehicleVelocity.multiplyScalar(.48);
  }
  if (event.code === 'KeyF' && !event.repeat && game.players[myId]?.role === 'Kurye') {
    const station = world.nearestStation(myPosition.toArray(), 'Kurye');
    if (station) {
      driving = !driving;
      if (!driving) vehicleVelocity.set(0, 0, 0);
      sound.engine(driving);
      showToast(driving ? 'Scootera bindin. W A S D ile sür, F ile in.' : 'Scooterden indin.');
    } else showToast('Scootera binmek için teslimat garajına yaklaş.');
  }
  if (event.code === 'KeyH' && !event.repeat && driving && game.players[myId]?.role === 'Kurye' && performance.now() - lastHornAt > 650) {
    socket?.emit('horn');
    sound.horn();
    lastHornAt = performance.now();
  }
  keys.add(event.code);
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('click', () => {
  if (!$('#game-ui').classList.contains('hidden') && !document.pointerLockElement) canvas.requestPointerLock?.();
});
window.addEventListener('mousedown', (event) => {
  if (event.button === 0 && event.target === canvas && game.players[myId]?.extinguishers) sprayFoam();
});
document.addEventListener('pointerlockchange', () => {
  mouseDown = Boolean(document.pointerLockElement);
});
document.addEventListener('mousemove', (event) => {
  if (!mouseDown) return;
  yaw -= event.movementX * .0024;
  pitch = THREE.MathUtils.clamp(pitch - event.movementY * .0018, -.46, .22);
});

requestAnimationFrame(frame);
