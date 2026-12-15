export const ROLES = ['Kasiyer', 'Aşçı', 'Paketleyici', 'Kurye', 'Tedarikçi', 'Yönetici'];
export const RECIPES = ['Margarita', 'Sucuklu', 'Karışık', 'Mantarlı'];
const HOUSES = ['Güneş Sokak 12', 'Papatya Caddesi 8', 'Çınar Yolu 24', 'Sahil Bulvarı 5'];
const STATIONS = {
  order: ['Kasiyer', -7.2, 5.3],
  prepare: ['Aşçı', 0, -3.1],
  box: ['Paketleyici', 7.2, -1.5],
  pickup: ['Kurye', 0, 10.1],
  supply: ['Tedarikçi', 9.1, -8.7],
  manager: ['Yönetici', -9, -3.4],
};
export const DAY_LENGTH = 240000;
export const PAYDAY_INTERVAL = 210000;
export const EXTINGUISHER_RACKS = [[10.9, -4.8], [-11, 6.4]];

export function createGameState() {
  return {
    players: {},
    orders: [],
    inventory: { Hamur: 12, Sos: 16, Peynir: 18, Sucuk: 10, Mantar: 10, Kutular: 12, Kola: 10, Ayran: 10, Gazoz: 10 },
    restaurantMoney: 280,
    rating: 4.8,
    rushUntil: 0,
    nextOrderAt: Date.now() + 18000,
    nextOrderId: 1,
    startedAt: Date.now(),
    nextPaydayAt: Date.now() + PAYDAY_INTERVAL,
    nextVisitorAt: Date.now() + 22000,
    fires: [],
    disabledUntil: {},
    emergencyCrates: 0,
    employeeOfMonthId: null,
    employeeUntil: 0,
    revenue: 0,
    expenses: 0,
    lastTickAt: Date.now(),
    nextFireId: 1,
  };
}

export function dayPhase(now, startedAt) {
  const dayTime = (now - startedAt) % DAY_LENGTH;
  const phases = ['Sabah', 'Öğle', 'Altın Saat', 'Gece'];
  return { dayTime, phase: phases[Math.floor(dayTime / (DAY_LENGTH / phases.length))] };
}

export function publicState(state) {
  const now = Date.now();
  const { dayTime, phase } = dayPhase(now, state.startedAt);
  return {
    players: Object.fromEntries(Object.entries(state.players).map(([id, player]) => [id, {
      id, name: player.name, role: player.role, position: player.position,
      rotation: player.rotation, money: player.money, heldItem: player.heldItem,
      extinguishers: player.extinguishers || 0, deliveries: player.deliveries || 0,
      callout: player.callout || null, calloutUntil: player.calloutUntil || 0, driving: Boolean(player.driving),
    }])),
    orders: state.orders.map(({ id, recipe, house, stage, createdAt, bakedAt, cookId, courierId, vip, drink, patienceUntil, mood, ovenId, perfectAnnounced }) => ({
      id, recipe, house, stage, createdAt, bakedAt, cookId, courierId, vip, drink,
      patienceUntil, mood, ovenId, perfectAnnounced,
      bakeMood: stage === 'fırın' ? (now - bakedAt >= 8000 ? 'Mükemmel!' : 'Pişiyor') : stage === 'yanıyor' ? 'Yanıyor!' : stage === 'yangın' ? 'YANGIN!' : null,
    })),
    inventory: { ...state.inventory },
    restaurantMoney: state.restaurantMoney,
    rating: state.rating,
    rushUntil: state.rushUntil,
    rushRate: state.rushUntil > now ? 2 : 1,
    employeeOfMonthId: state.employeeUntil > now ? state.employeeOfMonthId : null,
    employeeUntil: state.employeeUntil,
    fires: state.fires.map((fire) => ({ ...fire })),
    disabledUntil: { ...state.disabledUntil },
    emergencyCrates: state.emergencyCrates,
    revenue: state.revenue,
    expenses: state.expenses,
    roles: Object.fromEntries(ROLES.map((role) => [role, Object.values(state.players).filter((player) => player.role === role).length])),
    dayTime,
    dayLength: DAY_LENGTH,
    dayPhase: phase,
    nextPaydayAt: state.nextPaydayAt,
    serverTime: now,
  };
}

function say(io, message) {
  io.emit('toast', message);
}

function orderByStage(state, stage) {
  return state.orders.find((order) => order.stage === stage);
}

function makeOrder(state, { vip = Math.random() < 0.12, drink = Math.random() < 0.58 } = {}) {
  const now = Date.now();
  const id = state.nextOrderId++;
  return {
    id,
    recipe: RECIPES[Math.floor(Math.random() * RECIPES.length)],
    house: HOUSES[(id - 1) % HOUSES.length],
    stage: 'hamur', createdAt: now, cookId: null, perfectAnnounced: false,
    vip, drink: drink ? ['Kola', 'Ayran', 'Gazoz'][Math.floor(Math.random() * 3)] : null,
    patienceUntil: now + (vip ? 55000 : 100000), mood: 'Mutlu', ovenId: id % 2,
  };
}

function isNear(player, point, range = 3.2) {
  return Math.hypot(player.position[0] - point[0], player.position[2] - point[1]) <= range;
}

function addRevenue(state, amount) {
  state.restaurantMoney += amount;
  state.revenue += amount;
}

function addFire(state, io, x, z, sourceOrderId = null, kind = 'Fırın') {
  if (state.fires.some((fire) => Math.hypot(fire.x - x, fire.z - z) < 3)) return;
  const fire = { id: state.nextFireId++, x, z, startedAt: Date.now(), kind, sourceOrderId, spread: false };
  state.fires.push(fire);
  say(io, 'YANGIN! Mutfakta alevler var. Yangın söndürücüyü alıp köpük sık!');
  io.emit('alarm', { active: true });
}

export function tickGameState(state, io, now = Date.now()) {
  state.lastTickAt = now;
  let changed = false;
  const burnAt = 18000;
  const fireAt = 24000;
  for (const order of [...state.orders]) {
    if (order.stage === 'fırın') {
      const elapsed = now - order.bakedAt;
      if (elapsed >= 8000 && !order.perfectAnnounced) {
        order.perfectAnnounced = true;
        say(io, 'Mükemmel! Pizzanın altın rengi tam kıvamında; şimdi fırından al!');
        changed = true;
      }
      if (elapsed >= burnAt && elapsed < fireAt) {
        order.stage = 'yanıyor';
        order.burntAt = now;
        if (state.players[order.cookId]) state.players[order.cookId].heldItem = 'Yanmış pizza';
        say(io, 'Yanıyor! Pizzayı fırından çıkarıp çöpe at; alevlere dikkat!');
        changed = true;
      }
    } else if (order.stage === 'yanıyor' && now - order.burntAt >= fireAt - burnAt) {
      addFire(state, io, order.ovenId === 0 ? -1.4 : 1.4, -6.45, order.id);
      order.stage = 'yangın';
      changed = true;
    }

    if (!['yolda', 'teslim edildi', 'yanıyor', 'yangın'].includes(order.stage) && now >= order.patienceUntil) {
      state.orders = state.orders.filter((item) => item.id !== order.id);
      state.rating = Math.max(1, Number((state.rating - (order.vip ? .45 : .16)).toFixed(2)));
      say(io, order.vip ? 'VIP müşteri beklemeden ayrıldı! Restoran puanı düştü.' : 'Müşteri beklemekten sıkıldı; siparişi iptal etti.');
      changed = true;
      continue;
    }
    if (now >= order.patienceUntil - 25000 && order.mood === 'Mutlu') { order.mood = 'Sabırsız'; changed = true; }
    if (now >= order.patienceUntil - 10000 && order.mood !== 'Kızgın') { order.mood = 'Kızgın'; changed = true; }
  }

  for (const fire of [...state.fires]) {
    const elapsed = now - fire.startedAt;
    if (!fire.spread && elapsed >= 16000) {
      fire.spread = true;
      addFire(state, io, fire.x + (fire.x < 0 ? 2.8 : -2.8), fire.z + 2.1, null, 'Hazırlık Tezgâhı');
      changed = true;
    }
    if (elapsed >= 32000 && !fire.disabled) {
      const station = fire.kind === 'Fırın' ? 'fırın' : 'mutfak';
      state.disabledUntil[station] = Math.max(state.disabledUntil[station] || 0, now + 18000);
      say(io, `${fire.kind} geçici olarak devre dışı! Yangını söndürüp soğumasını bekleyin.`);
      fire.disabled = true;
      changed = true;
    }
    if (elapsed >= 52000) {
      state.fires = state.fires.filter((item) => item.id !== fire.id);
      state.disabledUntil[fire.kind === 'Fırın' ? 'fırın' : 'mutfak'] = Math.max(state.disabledUntil[fire.kind === 'Fırın' ? 'fırın' : 'mutfak'] || 0, now + 18000);
      say(io, 'Yangın kendi kendine söndü; istasyon soğuyana kadar kullanılamaz.');
      if (!state.fires.length) io.emit('alarm', { active: false });
      changed = true;
    }
  }

  if (now >= state.nextVisitorAt && Object.keys(state.players).length && state.orders.length < 8) {
    const visitor = makeOrder(state);
    state.orders.push(visitor);
    const rate = state.rushUntil > now ? 2 : 1;
    state.nextVisitorAt = now + (visitor.vip ? 36000 : 52000) / rate;
    say(io, visitor.vip ? `VIP müşteri geldi! ${visitor.recipe} ve ${visitor.drink || 'içecek yok'} istiyor; acele et!` : `Yeni müşteri geldi: ${visitor.recipe}${visitor.drink ? ` ve ${visitor.drink}` : ''}.`);
    if (visitor.vip) io.emit('vip-arrival', { orderId: visitor.id });
    changed = true;
  }

  if (now >= state.nextPaydayAt && Object.keys(state.players).length) {
    const pays = [];
    for (const [id, player] of Object.entries(state.players)) {
      const bonus = Math.min(90, (player.deliveries || 0) * 8 + (player.role === 'Aşçı' ? 8 : 0));
      const wage = 45 + bonus;
      player.money += wage;
      player.deliveries = 0;
      pays.push({ name: player.name, amount: wage });
      state.expenses += wage;
    }
    state.restaurantMoney = Math.max(0, state.restaurantMoney - pays.reduce((sum, item) => sum + item.amount, 0));
    state.nextPaydayAt = now + PAYDAY_INTERVAL;
    io.emit('payday', { players: pays, nextPaydayAt: state.nextPaydayAt });
    changed = true;
  }
  if (state.rushUntil && now >= state.rushUntil) { state.rushUntil = 0; say(io, 'Yoğun Saat Kampanyası sona erdi. Ekibe ellerine sağlık!'); changed = true; }
  if (state.employeeUntil && now >= state.employeeUntil) { state.employeeOfMonthId = null; state.employeeUntil = 0; say(io, 'Ayın Çalışanı ödülünün süresi sona erdi.'); changed = true; }
  return changed;
}

export function handleAction(state, io, playerId, action, data = {}) {
  const player = state.players[playerId];
  if (!player) return { error: 'Oyuncu bulunamadı.' };
  const order = data.orderId ? state.orders.find((item) => item.id === data.orderId) : null;
  const station = STATIONS[action];
  if (station && player.role === station[0] && Math.hypot(player.position[0] - station[1], player.position[2] - station[2]) > 3.2) {
    return { error: 'Bu işlem için görev istasyonuna yaklaşmalısın.' };
  }
  if (['rush', 'employee', 'emergency-supply'].includes(action) && player.role === 'Yönetici' && !isNear(player, [-9, -3.4])) {
    return { error: 'Yönetim panelini kullanmak için yönetici masasına yaklaşmalısın.' };
  }
  if (action === 'drink') {
    const point = player.role === 'Kasiyer' ? [-3.2, 5.3] : [7.2, -1.5];
    if (!isNear(player, point, 3.4)) return { error: 'İçecek makinesine yaklaşmalısın.' };
  }
  if (action === 'extinguisher') {
    if (!EXTINGUISHER_RACKS.some((point) => isNear(player, point, 3.5))) return { error: 'Yangın söndürücü almak için duvar askısına yaklaş.' };
    player.extinguishers = Math.min(3, (player.extinguishers || 0) + 1);
    player.heldItem = 'Yangın Söndürücü';
    say(io, `${player.name} yangın söndürücü aldı. Sol tık veya Boşluk ile köpük sık!`);
    return { ok: true };
  }
  if (action === 'spray') {
    if (!player.extinguishers) return { error: 'Önce duvar askısından yangın söndürücü al.' };
    const target = state.fires.find((fire) => fire.id === Number(data.fireId));
    if (!target) return { error: 'Burada söndürülecek yangın yok.' };
    if (Math.hypot(player.position[0] - target.x, player.position[2] - target.z) > 10) return { error: 'Yangına yaklaşmadan köpük yetişmez.' };
    target.foamUntil = Date.now() + 1400;
    target.foamHits = (target.foamHits || 0) + 1;
    io.emit('foam', { playerId, fireId: target.id, position: player.position });
    if (target.foamHits >= 4) {
      state.fires = state.fires.filter((fire) => fire.id !== target.id);
      player.extinguishers--;
      if (!player.extinguishers) player.heldItem = '';
      state.disabledUntil[target.kind === 'Fırın' ? 'fırın' : 'mutfak'] = Date.now() + 8000;
      say(io, `${player.name} yangını söndürdü! İstasyon 8 saniye soğuyacak.`);
      io.emit('alarm', { active: state.fires.length > 0 });
    }
    return { ok: true };
  }

  if (action === 'discard') {
    const burnt = order || state.orders.find((item) => ['yanıyor', 'yangın'].includes(item.stage));
    if (!burnt || !['yanıyor', 'yangın'].includes(burnt.stage)) return { error: 'Atılacak yanmış pizza yok.' };
    if (!isNear(player, [5.5, -3], 3.8)) return { error: 'Yanmış pizzayı atmak için çöp kutusuna yaklaş.' };
    state.orders = state.orders.filter((item) => item.id !== burnt.id);
    if (player.heldItem === 'Yanmış pizza') player.heldItem = '';
    say(io, 'Yanmış pizza çöpe atıldı. Yangın varsa söndürmeyi unutma!');
    return { ok: true };
  }

  if (['order', 'prepare', 'box', 'pickup'].includes(action) && (
    state.disabledUntil[action === 'prepare' ? 'fırın' : action === 'box' ? 'mutfak' : action] > Date.now()
    || (action === 'prepare' && state.disabledUntil.mutfak > Date.now())
  )) {
    return { error: 'Bu istasyon yangın nedeniyle soğumaya bırakıldı.' };
  }

  switch (action) {
    case 'order': {
      if (player.role !== 'Kasiyer') return { error: 'Sipariş almak için kasaya geçmelisin.' };
      if (state.orders.length >= 8) return { error: 'Sipariş kuyruğu dolu; önce mutfağı rahatlatın.' };
      const created = makeOrder(state);
      state.orders.push(created);
      player.heldItem = 'Sipariş fişi';
      say(io, `${created.vip ? 'VIP · ' : ''}${created.recipe}${created.drink ? ` ve ${created.drink}` : ''} siparişi geldi!`);
      if (created.vip) io.emit('vip-arrival', { orderId: created.id });
      break;
    }
    case 'prepare': {
      if (player.role !== 'Aşçı') return { error: 'Hamuru yalnızca aşçı hazırlayabilir.' };
      const target = order || orderByStage(state, 'hamur') || orderByStage(state, 'sos') || orderByStage(state, 'malzeme');
      if (!target) return { error: 'Hazırlanacak sipariş yok; kasadan yeni sipariş alın.' };
      if (target.stage === 'hamur') {
        if (state.inventory.Hamur < 1) return { error: 'Hamur stoğu tükendi; tedarikçi çağırın.' };
        state.inventory.Hamur--;
        target.stage = 'sos';
        player.heldItem = 'Açılmış hamur';
        say(io, 'Hamur güzelce açıldı. Şimdi domates sosunu ekle.');
      } else if (target.stage === 'sos') {
        if (state.inventory.Sos < 1) return { error: 'Sos stoğu tükendi; tedarikçi çağırın.' };
        state.inventory.Sos--;
        target.stage = 'malzeme';
        player.heldItem = 'Soslanmış hamur';
        say(io, 'Sosu ekledin. Tarifin malzemelerini tamamla.');
        } else if (target.stage === 'malzeme') {
        const ingredients = {
          Margarita: ['Peynir'],
          Sucuklu: ['Peynir', 'Sucuk'],
          Karışık: ['Peynir', 'Sucuk', 'Mantar'],
          Mantarlı: ['Peynir', 'Mantar'],
        }[target.recipe];
        const missing = ingredients.find((ingredient) => state.inventory[ingredient] < 1);
        if (missing) return { error: `${missing} stoğu tükendi; tedarikçi çağırın.` };
        if (target.drink && state.inventory[target.drink] < 1) return { error: `${target.drink} stoğu bitti; tedarikçi çağırın.` };
        ingredients.forEach((ingredient) => state.inventory[ingredient]--);
        if (target.drink) state.inventory[target.drink]--;
        target.stage = 'fırın'; target.bakedAt = Date.now(); target.cookId = playerId;
        target.perfectAnnounced = false;
        player.heldItem = `${target.recipe} pizzası`;
        say(io, `${target.recipe} hazırlandı, taş fırına girdi! Altın rengi için fırını takip et.`);
      } else if (target.stage === 'fırın') {
        const elapsed = Date.now() - target.bakedAt;
        if (elapsed < 5000) return { error: 'Biraz daha pişsin… altın renk için bekle.' };
        if (elapsed >= 18000) return { error: 'Pizzanın kenarları yandı! Çöp kutusuna at.' };
        target.stage = 'hazır'; delete target.bakedAt;
        player.heldItem = 'Sıcak pizza';
        const perfectTip = elapsed >= 8000 ? 8 * (target.vip ? 2.5 : 1) : 0;
        player.money += perfectTip;
        say(io, perfectTip ? `Mükemmel! Pizza altın renginde fırından çıktı. +₺${perfectTip} kalite primi.` : 'Pizza biraz erken çıktı; altın renk kalite primini kaçırdın.');
      } else return { error: 'Bu sipariş şu an pişirme aşamasında değil.' };
      break;
    }
    case 'box': {
      if (player.role !== 'Paketleyici') return { error: 'Kutulama için paketleme tezgâhına geç.' };
      const target = order || orderByStage(state, 'hazır');
      if (!target || target.stage !== 'hazır') return { error: 'Paketlenecek sıcak pizza yok.' };
      if (state.inventory.Kutular < 1) return { error: 'Kutu stoğu tükendi; depodan kutu al.' };
      state.inventory.Kutular--; target.stage = 'paketli';
      player.heldItem = 'Paketlenmiş pizza';
      player.money += 5;
      if (target.drink) target.drinkBoxed = true;
      say(io, `${target.house} adresli pizza teslimat rafında!`);
      break;
    }
    case 'pickup': {
      if (player.role !== 'Kurye') return { error: 'Siparişi teslimat için kurye alabilir.' };
      const target = order || orderByStage(state, 'paketli');
      if (!target || target.stage !== 'paketli') return { error: 'Raflarda alınacak paket yok.' };
      target.stage = 'yolda'; target.courierId = playerId;
      player.heldItem = 'Teslimat paketi';
      say(io, `${target.house} adresine doğru yola çık!`);
      break;
    }
    case 'deliver': {
      if (player.role !== 'Kurye') return { error: 'Teslimat için kurye olmalısın.' };
      const target = order || state.orders.find((item) => item.stage === 'yolda' && item.courierId === playerId);
      if (!target || target.stage !== 'yolda' || target.courierId !== playerId) return { error: 'Önce teslimat rafından bir sipariş al.' };
      const [x, z] = targetPosition(target.house);
      if (Math.hypot(player.position[0] - x, player.position[2] - z) > 5) return { error: `${target.house} adresindeki parlayan posta kutusuna yaklaş.` };
      const timely = Date.now() < target.patienceUntil;
      const multiplier = (target.vip ? 2.5 : 1) * (Date.now() < state.rushUntil ? 1.5 : 1) * (state.employeeUntil > Date.now() && state.employeeOfMonthId === playerId ? 1.2 : 1);
      const tip = Math.round((24 + (target.drink ? 6 : 0)) * multiplier);
      player.money += tip; addRevenue(state, target.vip ? 80 : 32);
      player.deliveries = (player.deliveries || 0) + 1;
      state.orders = state.orders.filter((item) => item.id !== target.id);
      player.heldItem = '';
      state.rating = Math.min(5, Number((state.rating + (target.vip ? .15 : timely ? .025 : .005)).toFixed(2)));
      say(io, `Teslim edildi! ${target.vip ? 'VIP müşteri çok memnun. ' : ''}+₺${tip} bahşiş kazandın.`);
      break;
    }
    case 'supply': {
      if (player.role !== 'Tedarikçi') return { error: 'Stokları tedarikçi yeniler.' };
      const items = Object.keys(state.inventory);
      const item = data.item && items.includes(data.item) ? data.item : items[Math.floor(Math.random() * items.length)];
      if (state.inventory[item] >= 30) return { error: `${item} stoğu zaten dolu.` };
      state.inventory[item] = Math.min(30, state.inventory[item] + 8);
      player.heldItem = `${item} kasası`;
      say(io, `${item} stoğu depodan yenilendi.`);
      break;
    }
    case 'rush': {
      if (player.role !== 'Yönetici') return { error: 'Yoğun saat bonusunu yalnızca yönetici başlatabilir.' };
      if (state.rushUntil > Date.now()) return { error: 'Yoğun saat bonusu zaten aktif.' };
      state.rushUntil = Date.now() + 60000;
      state.nextVisitorAt = Math.min(state.nextVisitorAt, Date.now() + 500);
      say(io, 'Yoğun Saat Kampanyası başladı! Müşteriler 2 kat hızlı, bahşişler 1,5 kat fazla — 60 saniye.');
      break;
    }
    case 'employee': {
      if (player.role !== 'Yönetici') return { error: 'Ayın Çalışanı ödülünü yalnızca yönetici verebilir.' };
      if (!state.players[data.targetId]) return { error: 'Ödül verilecek ekip arkadaşı bulunamadı.' };
      if (state.employeeUntil > Date.now()) return { error: 'Ayın Çalışanı ödülü zaten aktif.' };
      state.employeeOfMonthId = data.targetId;
      state.employeeUntil = Date.now() + 90000;
      say(io, `${state.players[data.targetId].name}, Ayın Çalışanı seçildi! 90 saniye hız ve bahşiş bonusu kazandı.`);
      break;
    }
    case 'emergency-supply': {
      if (player.role !== 'Yönetici') return { error: 'Acil sevkiyatı yalnızca yönetici çağırabilir.' };
      if (state.restaurantMoney < 60) return { error: 'Acil sevkiyat için kasada en az ₺60 olmalı.' };
      state.restaurantMoney -= 60; state.expenses += 60;
      state.emergencyCrates += 4;
      for (const item of ['Hamur', 'Sos', 'Peynir', 'Sucuk', 'Mantar', 'Kutular']) state.inventory[item] = Math.min(30, state.inventory[item] + 4);
      say(io, 'Acil Tedarik Sevkiyatı rampaya ulaştı! ₺60 harcandı, stoklar yenilendi.');
      break;
    }
    case 'drink': {
      if (!['Kasiyer', 'Paketleyici'].includes(player.role)) return { error: 'İçecek makinesini kasiyer veya paketleyici kullanabilir.' };
      if (!['Kola', 'Ayran', 'Gazoz'].includes(data.item)) return { error: 'İçecek seçimi geçersiz.' };
      if (state.inventory[data.item] < 1) return { error: `${data.item} stoğu tükendi.` };
      state.inventory[data.item]--;
      player.heldItem = data.item;
      say(io, `${data.item} hazır. Siparişle birlikte rafa bırak.`);
      break;
      break;
    }
    default: return { error: 'Bu etkileşim tanınmadı.' };
  }
  return { ok: true };
}

export function targetPosition(house) {
  const index = Math.max(0, HOUSES.indexOf(house));
  const [x, z] = [[-30, -16], [-19, -25], [19, -18], [31, -27]][index];
  return [x + (x < 0 ? -4.2 : 4.2), z + 5.1];
}
