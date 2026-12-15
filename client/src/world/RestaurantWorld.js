import * as THREE from 'three';

const stations = [
  { id: 'cashier', label: 'KASA  ·  SİPARİŞ AL', position: [-7.2, 0, 5.3], role: 'Kasiyer' },
  { id: 'kitchen', label: 'TAŞ FIRIN  ·  PİŞİR', position: [0, 0, -3.1], role: 'Aşçı' },
  { id: 'boxing', label: 'PAKETLEME  ·  SICAK RAF', position: [7.2, 0, -1.5], role: 'Paketleyici' },
  { id: 'supply', label: 'DEPO  ·  STOK YENİLE', position: [9.1, 0, -8.7], role: 'Tedarikçi' },
  { id: 'courier', label: 'TESLİMAT GARAJI', position: [0, 0, 10.1], role: 'Kurye' },
  { id: 'manager', label: 'YÖNETİCİ MASASI', position: [-9, 0, -3.4], role: 'Yönetici' },
];

const houses = [
  { name: 'Güneş Sokak 12', position: [-30, -16], color: '#b57c62' },
  { name: 'Papatya Caddesi 8', position: [-19, -25], color: '#d8b274' },
  { name: 'Çınar Yolu 24', position: [19, -18], color: '#688276' },
  { name: 'Sahil Bulvarı 5', position: [31, -27], color: '#bf795b' },
];

export class RestaurantWorld {
  constructor(scene) {
    this.scene = scene;
    this.stationMeshes = [];
    this.ovenGlow = [];
    this.interiorLights = [];
    this.streetLights = [];
    this.fireVisuals = new Map();
    this.foamParticles = [];
    this.customers = new Map();
    this.drinkStations = [{ id: 'drink-cashier', position: [-3.2, 0, 5.3], role: 'Kasiyer' }, { id: 'drink-boxing', position: [10.2, 0, -1.5], role: 'Paketleyici' }];
    this.extinguisherRacks = [[10.9, -4.8], [-11, 6.4]];
    this.neon = null;
    this.buildMaterials();
    this.buildRestaurant();
    this.buildNeighborhood();
    this.buildDecor();
  }
  buildSafetyAndDrinks() {
    this.box(this.scene, 'Çöp kutusu', [1.05, 1.1, .9], [5.5, .52, -3], this.dark);
    this.box(this.scene, 'Çöp kutusu kapağı', [1.12, .12, .96], [5.5, 1.12, -3], this.steel);
    this.label('ÇÖP KUTUSU · YANMIŞ PİZZA', [5.5, 2, -3], { color: '#e8b395', scale: 3.1 });
    for (const [index, [x, z]] of this.extinguisherRacks.entries()) {
      this.box(this.scene, 'Yangın söndürücü duvar askısı', [.68, 1.18, .16], [x, 1.35, z], this.steel);
      this.cylinder(this.scene, .19, .22, .76, [x, 1.3, z - .15], new THREE.MeshStandardMaterial({ color: '#c54d3d', metalness: .25, roughness: .4 }), 16);
      this.box(this.scene, 'Söndürücü kolu', [.29, .11, .13], [x, 1.82, z - .15], this.dark);
      this.label('YANGIN SÖNDÜRÜCÜ · E', [x, 2.45, z], { color: '#ffc0a5', scale: 3 });
      this.label(index ? 'KORİDOR' : 'MUTFAK', [x, 2.05, z], { color: '#f0d7bd', scale: 1.8 });
    }
    for (const [index, station] of this.drinkStations.entries()) {
      const [x, , z] = station.position;
      this.box(this.scene, 'İçecek makinesi', [1.25, 1.75, .9], [x, .88, z], this.dark);
      this.box(this.scene, 'İçecek makinesi ekranı', [.64, .62, .08], [x, 1.42, z - .49], new THREE.MeshStandardMaterial({ color: '#6f9d83', emissive: '#5d986c', emissiveIntensity: .35, roughness: .26 }));
      this.box(this.scene, 'İçecek makinesi rafı', [.7, .12, .15], [x, .48, z - .5], this.steel);
      this.label(`İÇECEK MAKİNESİ · E  ${index ? 'PAKET' : 'KASA'}`, [x, 2.1, z], { color: '#b8d7c1', scale: 3.2 });
      for (let i = 0; i < 3; i++) this.cylinder(this.scene, .1, .11, .35, [x - .27 + i * .27, .73, z - .57], new THREE.MeshStandardMaterial({ color: ['#bf604b', '#93b5a0', '#dbb96c'][i], roughness: .32 }), 12);
    }
  }

  buildMaterials() {
    const wood = this.canvasTexture((ctx, size) => {
      ctx.fillStyle = '#795238'; ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 80; i++) {
        ctx.strokeStyle = i % 4 ? 'rgba(255,195,120,.075)' : 'rgba(35,17,10,.16)';
        ctx.lineWidth = 2 + Math.random() * 5;
        const y = Math.random() * size;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(size * .25, y - 10, size * .72, y + 15, size, y - 4); ctx.stroke();
      }
      ctx.globalAlpha = .15;
      for (let i = 0; i < 1400; i++) { ctx.fillStyle = i % 2 ? '#f9ddad' : '#1c1010'; ctx.fillRect(Math.random() * size, Math.random() * size, 1, 1); }
      ctx.globalAlpha = 1;
    }, 512);
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    wood.repeat.set(2, 1);
    this.wood = new THREE.MeshStandardMaterial({ map: wood, bumpMap: wood, bumpScale: .055, roughness: .48 });
    const tile = this.canvasTexture((ctx, size) => {
      ctx.fillStyle = '#ba9d7e'; ctx.fillRect(0, 0, size, size);
      const step = size / 8;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        ctx.fillStyle = ['#d7c3a6', '#ceb99b', '#c4ae8e', '#e1cdae'][(x * 7 + y * 11) % 4];
        ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      }
    }, 512);
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.repeat.set(5, 4);
    this.tile = new THREE.MeshStandardMaterial({ map: tile, bumpMap: tile, bumpScale: .025, roughness: .84 });
    const brick = this.canvasTexture((ctx, size) => {
      ctx.fillStyle = '#b7876e'; ctx.fillRect(0, 0, size, size);
      const brickHeight = size / 8;
      for (let row = 0; row < 8; row++) {
        const offset = row % 2 ? size / 6 : 0;
        for (let col = -1; col < 7; col++) {
          ctx.fillStyle = ['#9b5540', '#a66048', '#aa6d52', '#92513e'][(row * 3 + col * 5 + 32) % 4];
          ctx.fillRect(col * size / 6 + offset + 2, row * brickHeight + 2, size / 6 - 4, brickHeight - 4);
        }
      }
    }, 512);
    this.brick = new THREE.MeshStandardMaterial({ map: brick, bumpMap: brick, bumpScale: .07, roughness: .95 });
    const steelGrain = this.canvasTexture((ctx, size) => {
      ctx.fillStyle = '#a4aaa8'; ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 250; i++) {
        ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(30,40,39,.07)';
        ctx.lineWidth = 1; const y = Math.random() * size;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y + (Math.random() - .5) * 3); ctx.stroke();
      }
    }, 512);
    this.steel = new THREE.MeshStandardMaterial({ map: steelGrain, bumpMap: steelGrain, bumpScale: .014, metalness: .78, roughness: .3 });
    this.cream = new THREE.MeshStandardMaterial({ color: '#e9d8bd', roughness: .88 });
    this.dark = new THREE.MeshStandardMaterial({ color: '#273133', roughness: .62 });
    this.green = new THREE.MeshStandardMaterial({ color: '#344943', roughness: .85 });
  }

  canvasTexture(draw, size = 256) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    draw(canvas.getContext('2d'), size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  box(parent, name, size, position, material, options = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.name = name;
    mesh.position.set(...position);
    mesh.castShadow = options.castShadow !== false;
    mesh.receiveShadow = options.receiveShadow !== false;
    parent.add(mesh);
    return mesh;
  }

  cylinder(parent, radiusTop, radiusBottom, height, position, material, segments = 16) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
    mesh.position.set(...position); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }

  label(text, position, { color = '#fff4df', background = 'rgba(30,34,32,.78)', width = 512, scale = 2.8 } = {}) {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = 96;
    const context = canvas.getContext('2d');
    context.fillStyle = background; context.beginPath(); context.roundRect(8, 8, width - 16, 80, 20); context.fill();
    context.font = '700 27px system-ui, sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillStyle = color;
    context.fillText(text, width / 2, 49, width - 30);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
    sprite.position.set(...position); sprite.scale.set(scale, scale * .19, 1); this.scene.add(sprite); return sprite;
  }

  buildRestaurant() {
    this.box(this.scene, 'Zemin', [25, .35, 21], [0, -.2, 0], this.tile);
    const grass = this.canvasTexture((ctx, size) => {
      ctx.fillStyle = '#66715a'; ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = ['#7d805e', '#495f4c', '#85805c', '#667755'][i % 4];
        ctx.globalAlpha = .25 + Math.random() * .45;
        ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 5);
      }
      ctx.globalAlpha = 1;
    }, 256);
    grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(28, 28);
    const outside = new THREE.MeshStandardMaterial({ map: grass, bumpMap: grass, bumpScale: .04, roughness: .96 });
    this.box(this.scene, 'Bahçe', [100, .25, 100], [0, -.55, -10], outside, { castShadow: false });
    this.box(this.scene, 'Arka duvar', [25, 7, .55], [0, 3.2, -10.6], this.cream);
    this.box(this.scene, 'Sol duvar', [.55, 7, 21], [-12.2, 3.2, 0], this.cream);
    this.box(this.scene, 'Sağ duvar', [.55, 7, 21], [12.2, 3.2, 0], this.cream);
    this.box(this.scene, 'Kiriş', [25, .45, .55], [0, 6.7, -10.5], this.wood);
    this.box(this.scene, 'Kiriş', [.55, .45, 21], [-12.1, 6.7, 0], this.wood);
    this.box(this.scene, 'Kiriş', [.55, .45, 21], [12.1, 6.7, 0], this.wood);
    for (let x = -10; x <= 10; x += 2) this.box(this.scene, 'Tavan çıtası', [.06, .12, 21], [x, 6.35, 0], this.wood, { castShadow: false });
    this.box(this.scene, 'Servis tezgâhı', [9, 1.15, 1.25], [-7.2, .65, 5.3], this.wood);
    this.box(this.scene, 'Tezgâh mermeri', [9.3, .15, 1.45], [-7.2, 1.3, 5.3], this.cream);
    this.box(this.scene, 'Kasa ekranı', [.55, .55, .13], [-7, 1.68, 5.05], this.dark);
    this.box(this.scene, 'Kasa ekranı', [.55, .55, .13], [-9, 1.68, 5.05], this.dark);
    this.box(this.scene, 'Restoran tabelası', [7.4, 1.1, .32], [0, 5.65, -10.18], this.dark);
    this.neon = this.label('✳  PİZZA', [0, 5.7, -9.95], { color: '#ffb578', background: 'rgba(35,20,17,.2)', scale: 5.4 });

    this.station({ id: 'cashier', label: 'KASA  ·  SİPARİŞ AL', position: [-7.2, 0, 5.3], role: 'Kasiyer' });
    this.station({ id: 'kitchen', label: 'TAŞ FIRIN  ·  PİŞİR', position: [0, 0, -3.1], role: 'Aşçı' });
    this.station({ id: 'boxing', label: 'PAKETLEME  ·  SICAK RAF', position: [7.2, 0, -1.5], role: 'Paketleyici' });
    this.station({ id: 'supply', label: 'DEPO  ·  STOK YENİLE', position: [9.1, 0, -8.7], role: 'Tedarikçi' });
    this.station({ id: 'courier', label: 'TESLİMAT GARAJI', position: [0, 0, 10.1], role: 'Kurye' });
    this.station({ id: 'manager', label: 'YÖNETİCİ MASASI', position: [-9, 0, -3.4], role: 'Yönetici' });
    this.buildOven();
    this.buildKitchenPrep();
    this.buildDining();
    this.buildWarehouse();
    this.buildScooter();
    this.buildCeilingLights();
    this.buildSafetyAndDrinks();
  }

  station(data) {
    this.stationMeshes.push(data);
    const color = data.role === 'Aşçı' ? '#f3a05f' : data.role === 'Kurye' ? '#6cb4a0' : '#d8c29e';
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, .035, 8, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .7 }));
    ring.rotation.x = Math.PI / 2; ring.position.set(data.position[0], .04, data.position[2]); this.scene.add(ring);
    this.label(data.label, [data.position[0], 2.65, data.position[2]], { color, scale: data.id === 'boxing' ? 3.2 : 2.8 });
  }

  buildOven() {
    for (let i = 0; i < 2; i++) {
      const x = -1.4 + i * 2.8;
      this.box(this.scene, 'Taş fırın gövdesi', [2.4, 2.7, 2.1], [x, 1.35, -7.65], this.brick);
      this.box(this.scene, 'Fırın içi', [1.35, .9, .12], [x, 1.05, -6.55], new THREE.MeshStandardMaterial({ color: '#281a18', emissive: '#e65023', emissiveIntensity: .4 }));
      this.box(this.scene, 'Fırın ağzı', [1.58, .14, .2], [x, 1.56, -6.48], this.cream);
      this.box(this.scene, 'Fırın cam kapağı', [1.3, .72, .035], [x, 1.09, -6.4], new THREE.MeshPhysicalMaterial({ color: '#e2bd91', emissive: '#f37b36', emissiveIntensity: .08, transparent: true, opacity: .3, roughness: .12, metalness: .08 }));
      const glow = new THREE.PointLight('#ff6330', 2.8, 5); glow.position.set(x, 1.1, -6.7); this.scene.add(glow); this.ovenGlow.push(glow);
      this.box(this.scene, 'Fırın bacası', [.55, 2.3, .55], [x, 3.65, -8.1], this.brick);
      this.box(this.scene, 'Fırın tezgâhı', [2.65, .25, 2.3], [x, .1, -7.7], this.steel);
    }
    this.label('TAŞ FIRINLAR', [0, 3.35, -6.3], { color: '#ffd299', scale: 3.1 });
    const bakeIndicator = this.label('FIRIN ISINIYOR', [0, 2.4, -5.8], { color: '#ffbc77', background: 'rgba(80,34,22,.75)', scale: 3.1 });
    this.bakeIndicator = bakeIndicator;
  }

  buildKitchenPrep() {
    for (let i = 0; i < 5; i++) {
      const x = -4.8 + i * 2.4;
      this.box(this.scene, 'Hazırlık masası', [2, .85, 1.05], [x, .57, -3.2], this.steel);
      this.box(this.scene, 'Hamur tahtası', [1.7, .08, .83], [x, 1.05, -3.2], this.wood);
      const colors = ['#dfc99e', '#d6573d', '#f4d15d', '#bb4d3e', '#d7b993'];
      this.cylinder(this.scene, .39, .39, .25, [x, 1.28, -3.2], new THREE.MeshStandardMaterial({ color: colors[i], roughness: .72 }), 24);
      this.label(['HAMUR', 'SOS', 'PEYNİR', 'SUCUK', 'MANTAR'][i], [x, 2, -3.2], { color: '#f4e3c9', scale: 1.7 });
    }
    this.box(this.scene, 'Paket tezgâhı', [5.1, 1, 1.25], [7, .5, -1.5], this.wood);
    this.box(this.scene, 'Paket tezgâhı üstü', [5.4, .14, 1.5], [7, 1.1, -1.5], this.cream);
    for (let i = 0; i < 3; i++) {
      const box = this.box(this.scene, 'Pizza kutusu', [1.3, .18, 1.25], [5.5 + i * .85, 1.28, -1.5], new THREE.MeshStandardMaterial({ color: i === 1 ? '#c89363' : '#dec59d', roughness: .8 }));
      box.rotation.y = .14 * i;
    }
    for (let x = 5; x <= 9; x += 2) {
      this.cylinder(this.scene, .045, .045, 2.2, [x, 2.35, -2.05], this.steel);
      const lamp = new THREE.PointLight('#ffd18c', 1.1, 5); lamp.position.set(x, 2.3, -1.6); this.scene.add(lamp);
    }
    this.box(this.scene, 'Yönetici masası', [2.5, .85, 1.25], [-9, .55, -3.5], this.wood);
    this.box(this.scene, 'Menü panosu', [5.7, 2.4, .18], [-7, 3.85, -10.1], this.dark);
    this.label('MAHALLE MENÜSÜ  ·  SICAK PİZZA, GÜZEL GÜN', [-7, 3.85, -9.95], { color: '#f4d4a0', scale: 4.1 });
  }

  buildDining() {
    const tableMaterial = new THREE.MeshStandardMaterial({ color: '#b6764d', roughness: .72 });
    this.windowMaterials = [];
    for (const [x, z] of [[-8, .2], [-3.6, 2.6], [3.7, 3.6], [8, 4.4]]) {
      this.box(this.scene, 'Ahşap yemek masası', [2, .18, 1.2], [x, 1.1, z], tableMaterial);
      this.cylinder(this.scene, .13, .18, 1.02, [x, .54, z], this.dark);
      for (const side of [-1, 1]) {
        this.box(this.scene, 'Deri bank', [2.5, .7, .65], [x, .48, z + side * 1.1], this.green);
        this.box(this.scene, 'Deri sırtlık', [2.5, .8, .17], [x, .96, z + side * 1.36], this.green);
      }
      const bottle = this.cylinder(this.scene, .09, .12, .4, [x + .42, 1.39, z], new THREE.MeshStandardMaterial({ color: '#54876b', roughness: .22 }), 12);
      bottle.castShadow = false;
    }
    this.box(this.scene, 'Giriş kapısı', [2.8, 3.2, .18], [-.3, 1.6, 10.35], this.wood);
    this.box(this.scene, 'Cam kapı', [1.05, 2.45, .05], [-.3, 1.58, 10.22], new THREE.MeshPhysicalMaterial({ color: '#b5d4cb', transmission: .72, roughness: .14, transparent: true, opacity: .8 }));
    this.label('HOŞ GELDİNİZ', [-.3, 3.8, 9.8], { color: '#f4e3c9', scale: 2.2 });
    const speech = this.label('Margarita, lütfen!', [-7.2, 2.4, 3.7], { color: '#ffffff', background: 'rgba(39,53,49,.9)', scale: 2.1 });
    this.speech = speech;
    this.createNpc(-9.1, 0, 4.2, '#c98762', '#4b7680');
    this.createNpc(-5.4, 0, 3.2, '#b47960', '#597a55');
  }

  createNpc(x, y, z, skin, clothing) {
    const group = new THREE.Group(); group.position.set(x, y, z); this.scene.add(group);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.29, .72, 4, 8), new THREE.MeshStandardMaterial({ color: clothing, roughness: .82 }));
    torso.position.y = .94; torso.castShadow = true; group.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.24, 16, 12), new THREE.MeshStandardMaterial({ color: skin, roughness: .8 }));
    head.position.y = 1.7; head.castShadow = true; group.add(head);
    group.userData.phase = Math.random() * Math.PI * 2;
    (this.npcs ??= []).push(group);
    return group;
  }

  nearestDrinkStation(position, role) {
    const station = this.drinkStations
      .filter((item) => item.role === role)
      .map((item) => ({ ...item, distance: Math.hypot(position[0] - item.position[0], position[2] - item.position[2]) }))
      .sort((a, b) => a.distance - b.distance)[0];
    return station?.distance < 2.8 ? station : null;
  }

  nearestExtinguisher(position) {
    return this.extinguisherRacks.some(([x, z]) => Math.hypot(position[0] - x, position[2] - z) < 2.8);
  }

  syncCustomers(orders) {
    const active = orders.filter((order) => !['teslim edildi', 'yanıyor', 'yangın', 'yolda'].includes(order.stage));
    for (const order of active) {
      let customer = this.customers.get(order.id);
      if (!customer) {
        const group = new THREE.Group();
        const skin = new THREE.MeshStandardMaterial({ color: '#c98d6a', roughness: .82 });
        const coat = new THREE.MeshStandardMaterial({ color: order.vip ? '#80632e' : ['#4b7680', '#597a55', '#8a6379'][order.id % 3], roughness: .82 });
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(.29, .72, 4, 8), coat); body.position.y = .94; body.castShadow = true; group.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(.24, 16, 12), skin); head.position.y = 1.7; head.castShadow = true; group.add(head);
        const speech = this.makeCustomerLabel('');
        speech.position.y = 2.45; group.add(speech);
        let aura = null;
        if (order.vip) {
          aura = new THREE.Mesh(new THREE.TorusGeometry(.48, .045, 8, 24), new THREE.MeshBasicMaterial({ color: '#ffd36e', transparent: true, opacity: .8 }));
          aura.rotation.x = Math.PI / 2; aura.position.y = .09; group.add(aura);
          const hat = new THREE.Mesh(new THREE.CylinderGeometry(.23, .3, .15, 16), new THREE.MeshStandardMaterial({ color: '#d5a843', metalness: .5, roughness: .3 }));
          hat.position.y = 2.02; group.add(hat);
          const halo = new THREE.PointLight('#ffc64d', 1.2, 4); halo.position.y = 2.2; group.add(halo);
        }
        group.position.set(-7.2 + ((order.id % 3) - 1) * 1.15, 0, 4.2 + (order.id % 2) * .8);
        group.userData.phase = order.id * .73;
        this.scene.add(group);
        customer = { group, speech, aura, texture: null };
        this.customers.set(order.id, customer);
      }
      const status = order.mood === 'Kızgın' ? '😠 KIZGIN' : order.mood === 'Sabırsız' ? '⌛ SABIRSIZ' : order.vip ? '★ VIP · MUTLU' : '☻ MUTLU';
      const recipe = `${order.recipe}${order.drink ? ` + ${order.drink}` : ''}`;
      const text = `${status}  ·  ${recipe}`;
      if (customer.text !== text) {
        customer.speech.material.map?.dispose();
        customer.speech.material.map = this.labelTexture(text, order.mood === 'Kızgın' ? '#ffae91' : order.vip ? '#ffdc88' : '#fff4df');
        customer.speech.material.needsUpdate = true;
        customer.text = text;
      }
    }
    for (const [id, customer] of this.customers) {
      if (active.some((order) => order.id === id)) continue;
      this.scene.remove(customer.group);
      customer.speech.material.map?.dispose();
      this.customers.delete(id);
    }
  }

  makeCustomerLabel(text) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.labelTexture(text, '#fff4df'), transparent: true, depthTest: false }));
    sprite.scale.set(3.2, .62, 1);
    return sprite;
  }

  syncFires(fires, time) {
    const activeIds = new Set(fires.map((fire) => fire.id));
    for (const fire of fires) {
      let visual = this.fireVisuals.get(fire.id);
      if (!visual) {
        const group = new THREE.Group();
        const flames = [];
        for (let i = 0; i < 7; i++) {
          const material = new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffad45' : '#f05232', transparent: true, opacity: .88 });
          const flame = new THREE.Mesh(new THREE.ConeGeometry(.16 + Math.random() * .1, .65 + Math.random() * .55, 6), material);
          flame.position.set((Math.random() - .5) * 1.3, .48, (Math.random() - .5) * .8);
          group.add(flame); flames.push(flame);
        }
        const light = new THREE.PointLight('#ff522c', 5, 9); light.position.y = 1; group.add(light);
        group.position.set(fire.x, .1, fire.z);
        group.userData.fireId = fire.id;
        this.scene.add(group);
        visual = { group, flames, light };
        this.fireVisuals.set(fire.id, visual);
      }
      visual.flames.forEach((flame, index) => {
        flame.scale.y = .72 + Math.sin(time * 8 + index * 2 + fire.startedAt) * .27;
        flame.rotation.y += .025;
      });
      visual.light.intensity = 4.5 + Math.sin(time * 9 + fire.id) * 1.5;
    }
    for (const [id, visual] of this.fireVisuals) {
      if (activeIds.has(id)) continue;
      this.scene.remove(visual.group);
      visual.group.traverse((child) => { if (child.isMesh) child.material.dispose(); });
      this.fireVisuals.delete(id);
    }
  }

  spawnFoam(position, fireId) {
    const fire = [...this.fireVisuals.values()].find((visual) => visual.group.userData.fireId === fireId);
    const target = fire?.group.position || new THREE.Vector3(position[0], 1, position[2] - 2);
    for (let i = 0; i < 26; i++) {
      const particle = new THREE.Mesh(new THREE.SphereGeometry(.07 + Math.random() * .08, 6, 6), new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: .9 }));
      particle.position.set(position[0], 1.2 + Math.random(), position[2]);
      particle.userData.velocity = new THREE.Vector3((target.x - position[0]) * .85 + (Math.random() - .5) * 2, Math.random() * 2, (target.z - position[2]) * .85 + (Math.random() - .5) * 2);
      particle.userData.life = .8 + Math.random() * .8;
      this.scene.add(particle); this.foamParticles.push(particle);
    }
  }

  buildWarehouse() {
    this.emergencyCrateVisuals = [];
    for (let row = 0; row < 2; row++) {
      for (let level = 0; level < 3; level++) {
        const x = row === 0 ? 9.2 : 10.8, z = -7 - level * 1.15;
        this.box(this.scene, 'Depo rafı', [1.1, .1, 5], [x - .75, .7 + level * 1.2, z], this.steel);
      }
      for (let i = 0; i < 6; i++) {
        const colors = ['#c75d43', '#dcac4c', '#70947b'];
        const crate = this.box(this.scene, 'Renkli malzeme kasası', [.8, .68, .75], [(row === 0 ? 8.45 : 10.05) - .75, .42 + Math.floor(i / 2) * 1.2, -8.5 + (i % 2) * 2.5], new THREE.MeshStandardMaterial({ color: colors[i % 3], roughness: .84 }));
        crate.userData.phase = i;
      }
    }
    this.box(this.scene, 'Yükleme rampası', [4, .45, 2.3], [8.8, .1, -10], this.dark);
    this.label('TEDARİK DEPOSU', [9.5, 4.1, -7.4], { color: '#dfc99e', scale: 3.1 });
  }

  updateEmergencyCrates(count) {
    const targetCount = Math.min(12, Math.max(0, count));
    while (this.emergencyCrateVisuals.length < targetCount) {
      const index = this.emergencyCrateVisuals.length;
      const crate = this.box(this.scene, 'Acil sevkiyat kasası', [.76, .64, .72], [6.8 + (index % 2) * .85, .45 + Math.floor(index / 2) * .66, -9.4 + (index % 3) * .76], new THREE.MeshStandardMaterial({ color: ['#c75d43', '#dcac4c', '#70947b'][index % 3], roughness: .82 }));
      crate.rotation.y = (index % 2 ? .14 : -.1);
      this.emergencyCrateVisuals.push(crate);
    }
  }

  buildScooter() {
    const group = new THREE.Group(); group.position.set(-1.7, 0, 9.1); group.rotation.y = Math.PI;
    const body = this.box(group, 'Teslimat scooterı', [1, .55, 1.75], [0, .8, 0], new THREE.MeshStandardMaterial({ color: '#d35442', metalness: .32, roughness: .35 }));
    body.rotation.x = -.06;
    this.box(group, 'Sele', [.72, .2, .72], [0, 1.2, .2], this.dark);
    this.box(group, 'Kurye kasası', [1.05, .8, .8], [0, 1.68, -.42], new THREE.MeshStandardMaterial({ color: '#e2c89d', roughness: .7 }));
    const wheels = [];
    for (const z of [-.65, .72]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(.36, .12, 10, 20), this.dark);
      wheel.rotation.y = Math.PI / 2; wheel.position.set(0, .38, z); group.add(wheel); wheels.push(wheel);
    }
    const headlight = new THREE.SpotLight('#fff0c8', 4, 13, .54, .7, 1);
    headlight.position.set(0, 1.04, -.92); headlight.target.position.set(0, .3, -5);
    group.add(headlight, headlight.target);
    const brakeLight = this.box(group, 'Scooter stop lambası', [.28, .18, .07], [0, 1.05, .91], new THREE.MeshStandardMaterial({ color: '#a4322d', emissive: '#df2824', emissiveIntensity: .25 }));
    group.userData.wheels = wheels; group.userData.headlight = headlight; group.userData.brakeLight = brakeLight;
    this.scene.add(group); this.scooter = group;
  }

  buildCeilingLights() {
    for (const [x, z] of [[-7, 0], [0, 1], [7, 1], [0, -6]]) {
      const cord = this.cylinder(this.scene, .018, .018, 1.3, [x, 5.65, z], this.dark, 8);
      cord.castShadow = false;
      const shade = this.cylinder(this.scene, .25, .52, .35, [x, 4.9, z], new THREE.MeshStandardMaterial({ color: '#b47b50', roughness: .75 }), 20);
      const bulb = this.cylinder(this.scene, .2, .2, .05, [x, 4.69, z], new THREE.MeshBasicMaterial({ color: '#ffd18c' }));
      shade.castShadow = false; bulb.castShadow = false;
      const light = new THREE.PointLight('#ffbf77', 33, 12, 1.8); light.position.set(x, 4.75, z); this.scene.add(light);
      this.interiorLights.push({ light, shade, bulb });
    }
    const outsideLight = new THREE.PointLight('#e89e66', 16, 30); outsideLight.position.set(0, 10, 0); this.scene.add(outsideLight);
  }

  buildNeighborhood() {
    const asphalt = this.canvasTexture((ctx, size) => {
      ctx.fillStyle = '#3a3f40'; ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 4200; i++) {
        const shade = Math.floor(45 + Math.random() * 45);
        ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 3},${Math.random() * .28})`;
        ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
      }
    }, 256);
    asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping; asphalt.repeat.set(18, 3);
    const road = new THREE.MeshStandardMaterial({ map: asphalt, bumpMap: asphalt, bumpScale: .025, roughness: .94 });
    this.box(this.scene, 'Mahalle yolu', [100, .12, 10], [0, -.34, -22], road, { castShadow: false });
    const paint = new THREE.MeshBasicMaterial({ color: '#e5c692' });
    for (let x = -46; x < 48; x += 8) this.box(this.scene, 'Yol çizgisi', [4, .025, .09], [x, -.26, -22], paint, { castShadow: false });
    this.box(this.scene, 'Kaldırım', [90, .28, 1.4], [0, -.15, -16], this.cream, { castShadow: false });
    this.box(this.scene, 'Kaldırım', [90, .28, 1.4], [0, -.15, -28], this.cream, { castShadow: false });
    for (const house of houses) this.buildHouse(house);
    for (let x = -36; x <= 36; x += 12) {
      this.cylinder(this.scene, .1, .13, 4.4, [x, 1.8, -15.1], this.dark);
      const arm = this.box(this.scene, 'Sokak lambası kolu', [.95, .09, .1], [x + .38, 3.75, -15.1], this.dark);
      const bulb = new THREE.PointLight('#ffca88', 4.5, 10); bulb.position.set(x + .65, 3.62, -15.1); this.scene.add(bulb);
      this.cylinder(this.scene, .13, .15, .12, [x + .65, 3.6, -15.1], new THREE.MeshBasicMaterial({ color: '#ffd28c' }));
      this.streetLights.push(bulb);
    }
  }

  buildDecor() {
    const bark = new THREE.MeshStandardMaterial({ color: '#68503a', roughness: .96 });
    const foliage = ['#566d50', '#6d8057', '#435f4d'].map((color) => new THREE.MeshStandardMaterial({ color, roughness: .96 }));
    for (const [x, z] of [[-43, -13], [-34, -13], [-24, -13], [-11, -13], [14, -13], [26, -13], [39, -13], [-39, -31], [-29, -31], [-8, -31], [8, -31], [13, -31], [27, -31], [40, -31]]) {
      this.cylinder(this.scene, .24, .38, 2.8, [x, 1.15, z], bark, 10);
      for (let layer = 0; layer < 3; layer++) {
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05 - layer * .12, 1), foliage[(Math.abs(x + layer) % foliage.length)]);
        crown.position.set(x, 2.9 + layer * .66, z); crown.scale.set(1 + Math.sin(x * 2) * .1, 1.12, .95); crown.castShadow = true; this.scene.add(crown);
      }
    }
    for (const [x, z] of [[-11, 8], [11, 8], [-11, -9], [11, -9]]) {
      this.box(this.scene, 'Seramik saksı', [1.05, .65, .9], [x, .1, z], new THREE.MeshStandardMaterial({ color: '#9b624c', roughness: .82 }));
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(.66, 1), foliage[1]);
      bush.position.set(x, .92, z); bush.scale.set(1.1, .95, .9); bush.castShadow = true; this.scene.add(bush);
    }
    const pictureFrame = new THREE.MeshStandardMaterial({ color: '#bb8c55', roughness: .74 });
    for (const x of [-10.6, 10.6]) {
      this.box(this.scene, 'Duvar tablosu çerçevesi', [1.45, 1.75, .12], [x, 3.7, 1], pictureFrame);
      const art = new THREE.MeshStandardMaterial({ color: x < 0 ? '#637d71' : '#b56f52', emissive: x < 0 ? '#243832' : '#49241d', emissiveIntensity: .14 });
      this.box(this.scene, 'Mahalle tablosu', [1.19, 1.48, .1], [x, 3.7, .91], art);
    }
    for (const x of [-8, -4, 0, 4, 8]) {
      this.box(this.scene, 'Zemin sıra işareti', [.62, .014, .12], [x, -.014, 6.8], new THREE.MeshBasicMaterial({ color: '#d8b576' }), { castShadow: false });
    }
    for (let i = 0; i < 5; i++) {
      const piece = new THREE.Mesh(new THREE.BoxGeometry(.8, .06, .55), new THREE.MeshStandardMaterial({ color: i % 2 ? '#f1d7a6' : '#d36e49', roughness: .6 }));
      piece.position.set(6.7 + (i % 3) * .6, 1.4 + Math.floor(i / 3) * .08, -1.5 + Math.floor(i / 3) * .1);
      piece.rotation.y = Math.random() * .15; this.scene.add(piece);
    }
  }

  buildHouse(house) {
    const [x, z] = house.position;
    const wall = new THREE.MeshStandardMaterial({ color: house.color, roughness: .94 });
    this.box(this.scene, 'Mahalle evi', [9, 5.5, 7], [x, 2.4, z], wall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(7.1, 3.6, 4), new THREE.MeshStandardMaterial({ color: '#573f39', roughness: .94 }));
    roof.position.set(x, 6.85, z); roof.rotation.y = Math.PI / 4; roof.castShadow = true; this.scene.add(roof);
    for (const offset of [-2.4, 2.4]) {
      const window = new THREE.MeshStandardMaterial({ color: '#b9c9b7', emissive: '#f4b77a', emissiveIntensity: .22, roughness: .22 });
      (this.windowMaterials ??= []).push(window);
      this.box(this.scene, 'Pencereli ev', [1.55, 1.45, .12], [x + offset, 2.7, z + 3.58], window);
      this.box(this.scene, 'Pencere pervazı', [1.72, .09, .22], [x + offset, 1.94, z + 3.62], this.cream);
    }
    this.box(this.scene, 'Ev kapısı', [1.15, 2.15, .14], [x, 1.2, z + 3.65], this.wood);
    this.box(this.scene, 'Posta kutusu', [.62, .5, .42], [x + (x < 0 ? -6 : 6), .65, z + 5.1], this.dark);
    const address = this.label(house.name, [x, 1.5, z + 4.5], { color: '#ffe6ad', background: 'rgba(40,44,37,.9)', scale: 2.7 });
    const lamp = new THREE.PointLight('#ffd292', .95, 4); lamp.position.set(x, 2, z + 4.4); this.scene.add(lamp);
    const waypoint = new THREE.Group();
    const beacon = new THREE.Mesh(new THREE.ConeGeometry(.38, 1.05, 5), new THREE.MeshBasicMaterial({ color: '#ffd275' }));
    beacon.position.y = .6;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.58, .06, 8, 24), new THREE.MeshBasicMaterial({ color: '#ffe0a2' }));
    ring.rotation.x = Math.PI / 2;
    waypoint.add(beacon, ring);
    waypoint.position.set(x + (x < 0 ? -4.2 : 4.2), 8, z + 5.1);
    waypoint.visible = false;
    this.scene.add(waypoint);
    (this.houseLabels ??= []).push({ address, house, lamp, waypoint, windows: this.windowMaterials.slice(-2) });
  }

  nearestStation(position, allowedRole) {
    const nearby = this.stationMeshes
      .filter((station) => !allowedRole || station.role === allowedRole)
      .map((station) => ({ ...station, distance: Math.hypot(position[0] - station.position[0], position[2] - station.position[2]) }))
      .sort((a, b) => a.distance - b.distance)[0];
    return nearby?.distance < 3.2 ? nearby : null;
  }

  update(time, state) {
    const day = state.dayLength ? state.dayTime / state.dayLength : 0;
    const night = THREE.MathUtils.smoothstep(Math.sin(day * Math.PI * 2 - Math.PI / 2), -.05, .6);
    const delta = Math.min(.05, Math.max(0, time - (this.lastVisualTime ?? time)));
    this.lastVisualTime = time;
    if (this.neon) this.neon.material.opacity = .82 + Math.sin(time * 3) * .16;
    for (const { light } of this.interiorLights) light.intensity = THREE.MathUtils.lerp(9, 33, night);
    for (const light of this.streetLights) light.intensity = THREE.MathUtils.lerp(.04, 4.5, night);
    for (const material of this.windowMaterials || []) material.emissiveIntensity = THREE.MathUtils.lerp(.025, .48, night);
    if (this.scooter) {
      this.scooter.userData.headlight.intensity = THREE.MathUtils.lerp(.15, 5, night);
      this.scooter.userData.brakeLight.material.emissiveIntensity = THREE.MathUtils.lerp(.08, .42, night);
    }
    this.ovenGlow.forEach((light, index) => {
      light.intensity = 2.35 + Math.sin(time * 6 + index) * .5;
    });
    this.speech.position.y = 2.4 + Math.sin(time * 2.4) * .12;
    for (const [index, npc] of (this.npcs || []).entries()) {
      npc.position.y = Math.sin(time * 1.5 + npc.userData.phase) * .035;
      npc.rotation.y = Math.sin(time * .65 + index) * .12;
    }
    this.syncCustomers(state.orders || []);
    this.syncFires(state.fires || [], time);
    this.updateEmergencyCrates(state.emergencyCrates || 0);
    for (const particle of [...this.foamParticles]) {
      particle.userData.life -= delta;
      particle.position.addScaledVector(particle.userData.velocity, delta);
      particle.userData.velocity.multiplyScalar(Math.exp(-2.2 * delta));
      particle.material.opacity = Math.max(0, particle.userData.life);
      particle.scale.multiplyScalar(1 + delta * .9);
      if (particle.userData.life <= 0) {
        this.scene.remove(particle);
        particle.geometry.dispose();
        particle.material.dispose();
        this.foamParticles.splice(this.foamParticles.indexOf(particle), 1);
      }
    }
    for (const item of this.houseLabels || []) {
      const active = state.orders.some((order) => order.stage === 'yolda' && order.house === item.house.name);
      item.waypoint.visible = active;
      if (active) {
        item.waypoint.position.y = 7.8 + Math.sin(time * 3) * .22;
        item.waypoint.rotation.y = time * .8;
        item.lamp.intensity = 1.3 + Math.sin(time * 4) * .35;
      }
    }
    const cooking = state.orders.find((order) => order.stage === 'fırın');
    if (cooking && cooking.bakedAt) {
      const percent = Math.round(Math.min(1, (Date.now() - cooking.bakedAt) / 8000) * 100);
      if (percent !== this.lastBakeProgress) {
        this.bakeIndicator.material.map?.dispose();
        this.bakeIndicator.material.map = this.labelTexture(`${percent}%  ·  FIRINDA`, '#ffca87');
        this.bakeIndicator.material.needsUpdate = true;
        this.lastBakeProgress = percent;
      }
    } else if (this.lastBakeProgress != null) {
      this.bakeIndicator.material.map?.dispose();
      this.bakeIndicator.material.map = this.labelTexture('FIRIN ISINIYOR', '#ffbc77');
      this.bakeIndicator.material.needsUpdate = true;
      this.lastBakeProgress = null;
    }
  }

  labelTexture(text, color) {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 96;
    const context = canvas.getContext('2d'); context.fillStyle = 'rgba(80,34,22,.82)'; context.beginPath(); context.roundRect(8, 8, 496, 80, 20); context.fill();
    context.font = '700 30px system-ui'; context.fillStyle = color; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(text, 256, 49);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
  }
}
