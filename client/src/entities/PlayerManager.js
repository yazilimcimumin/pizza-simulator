import * as THREE from 'three';

const ROLE_COLORS = {
  Kasiyer: '#d2a35f', Aşçı: '#f0eee3', Paketleyici: '#64a89c',
  Kurye: '#d25842', Tedarikçi: '#668c69', Yönetici: '#526b80',
};

export class PlayerManager {
  constructor(scene, localId = null) {
    this.scene = scene;
    this.localId = localId;
    this.players = new Map();
  }

  setLocalId(id) { this.localId = id; }

  add(player) {
    if (this.players.has(player.id)) return this.update(player);
    const group = new THREE.Group();
    const color = ROLE_COLORS[player.role] || '#d2a35f';
    const skin = new THREE.MeshStandardMaterial({ color: '#c98d6a', roughness: .82 });
    const uniform = new THREE.MeshStandardMaterial({ color, roughness: .78 });
    const dark = new THREE.MeshStandardMaterial({ color: '#293333', roughness: .65 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.34, .68, 5, 10), uniform);
    body.position.y = 1.02; body.castShadow = true; group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.25, 20, 16), skin);
    head.position.y = 1.78; head.castShadow = true; group.add(head);
    const face = new THREE.Mesh(new THREE.SphereGeometry(.075, 12, 10), new THREE.MeshBasicMaterial({ color: '#34241c' }));
    face.scale.set(1.55, .48, .38); face.position.set(0, 1.79, -.23); group.add(face);
    const armGeometry = new THREE.CapsuleGeometry(.115, .49, 4, 8);
    const arms = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(armGeometry, uniform); arm.position.set(side * .39, 1.14, 0); arm.rotation.z = side * -.13; arm.castShadow = true; group.add(arm); arms.push(arm);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(.14, .48, 4, 8), dark); leg.position.set(side * .16, .37, 0); leg.castShadow = true; group.add(leg);
    }
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(.24, .26, .12, 18), player.role === 'Aşçı' ? new THREE.MeshStandardMaterial({ color: '#fff7df' }) : dark);
    hat.position.y = 2.04; hat.castShadow = true; group.add(hat);
    if (player.role === 'Aşçı') {
      const top = new THREE.Mesh(new THREE.SphereGeometry(.23, 16, 12), new THREE.MeshStandardMaterial({ color: '#fff7df' }));
      top.scale.y = .45; top.position.y = 2.12; group.add(top);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(.52, .66, .12), new THREE.MeshStandardMaterial({ color: '#263b38', roughness: .8 }));
      apron.position.set(0, .98, -.28); group.add(apron);
    } else if (player.role === 'Yönetici') {
      const tie = new THREE.Mesh(new THREE.ConeGeometry(.07, .42, 4), new THREE.MeshStandardMaterial({ color: '#bb624c' }));
      tie.position.set(0, 1.31, -.34); tie.rotation.x = -Math.PI / 2; group.add(tie);
    } else if (player.role === 'Kurye') {
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(.29, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d25842', metalness: .15, roughness: .3 }));
      helmet.position.y = 1.94; group.add(helmet);
    } else if (player.role === 'Tedarikçi') {
      hat.material = new THREE.MeshStandardMaterial({ color: '#426649' });
      this.createHeldCrate(group);
    }
    const extinguisher = player.extinguishers > 0 ? this.createHeldExtinguisher() : null;
    if (extinguisher) group.add(extinguisher);
    const scooter = this.createScooter();
    group.add(scooter);
    scooter.visible = Boolean(player.driving);
    const tag = this.nameTag(`${player.name}  ·  ${player.role}`);
    tag.position.y = 2.55; group.add(tag);
    this.scene.add(group);
    this.players.set(player.id, { group, arms, body, player, heldItem: null, scooter, extinguisher, target: new THREE.Vector3(...(player.position || [0, 0, 0])), tag });
    this.update(player);
  }

  createHeldItem(player) {
    if (!player.heldItem) return null;
    const group = new THREE.Group();
    group.position.set(.5, 1.05, -.34);
    const item = player.heldItem.toLocaleLowerCase('tr-TR');
    if (item.includes('paket') || item.includes('kasa')) {
      const color = item.includes('kasa') ? '#d2a247' : '#dfc59c';
      const box = new THREE.Mesh(new THREE.BoxGeometry(.54, .24, .52), new THREE.MeshStandardMaterial({ color, roughness: .78 }));
      const seam = new THREE.Mesh(new THREE.BoxGeometry(.04, .25, .53), new THREE.MeshStandardMaterial({ color: '#a7794c', roughness: .76 }));
      group.add(box, seam);
    } else if (item.includes('pizza')) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.28, .3, .075, 24), new THREE.MeshStandardMaterial({ color: '#c88745', roughness: .8 }));
      const topping = new THREE.Mesh(new THREE.CylinderGeometry(.235, .235, .035, 24), new THREE.MeshStandardMaterial({ color: '#bd4b36', roughness: .56 }));
      topping.position.y = .05; group.add(base, topping);
      for (let i = 0; i < 6; i++) {
        const spot = new THREE.Mesh(new THREE.SphereGeometry(.032, 8, 6), new THREE.MeshStandardMaterial({ color: i % 2 ? '#f1d880' : '#9d4c37' }));
        const angle = i * Math.PI / 3; spot.position.set(Math.cos(angle) * .15, .09, Math.sin(angle) * .15); group.add(spot);
      }
    } else if (item.includes('fişi')) {
      const ticket = new THREE.Mesh(new THREE.BoxGeometry(.34, .42, .035), new THREE.MeshStandardMaterial({ color: '#f1e4c9', roughness: .9 }));
      group.add(ticket);
    } else {
      const dough = new THREE.Mesh(new THREE.CylinderGeometry(.25, .27, .055, 24), new THREE.MeshStandardMaterial({ color: '#e5c992', roughness: .88 }));
      group.add(dough);
    }
    group.traverse((node) => { if (node.isMesh) node.castShadow = true; });
    return group;
  }

  createHeldCrate(group) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(.42, .38, .42), new THREE.MeshStandardMaterial({ color: '#d0a247', roughness: .8 }));
    crate.position.set(.49, 1.05, -.13); crate.castShadow = true; group.add(crate);
  }

  createHeldExtinguisher() {
    const group = new THREE.Group();
    group.position.set(-.37, 0, .16);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(.13, .15, .55, 12), new THREE.MeshStandardMaterial({ color: '#c54d3d', metalness: .28, roughness: .38 }));
    tank.position.y = 1.18; tank.castShadow = true; group.add(tank);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(.11, .025, 6, 12, Math.PI), new THREE.MeshStandardMaterial({ color: '#414947', metalness: .65 }));
    handle.position.y = 1.49; group.add(handle);
    const hose = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .32, 6), new THREE.MeshStandardMaterial({ color: '#252d2b', roughness: .68 }));
    hose.position.set(-.15, 1.2, -.18); hose.rotation.z = Math.PI / 3; group.add(hose);
    return group;
  }

  createScooter() {
    const scooter = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(.8, .38, 1.25), new THREE.MeshStandardMaterial({ color: '#d35442', metalness: .28, roughness: .38 }));
    body.position.y = .64; scooter.add(body);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(.62, .15, .48), new THREE.MeshStandardMaterial({ color: '#273133' }));
    seat.position.set(0, .94, .08); scooter.add(seat);
    for (const z of [-.48, .55]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(.28, .085, 8, 16), new THREE.MeshStandardMaterial({ color: '#252b2b', roughness: .8 }));
      wheel.rotation.y = Math.PI / 2; wheel.position.set(0, .29, z); scooter.add(wheel);
    }
    return scooter;
  }

  calloutBubble(text) {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 112;
    const context = canvas.getContext('2d');
    context.fillStyle = 'rgba(255,244,221,.95)'; context.beginPath(); context.roundRect(8, 7, 496, 90, 24); context.fill();
    context.beginPath(); context.moveTo(238, 94); context.lineTo(272, 94); context.lineTo(250, 110); context.fill();
    context.font = '700 31px system-ui'; context.fillStyle = '#303d36'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(text, 256, 52, 470);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
    sprite.material.map.colorSpace = THREE.SRGBColorSpace;
    sprite.scale.set(2.4, .52, 1); sprite.position.y = 3.02;
    return sprite;
  }

  nameTag(text) {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 90;
    const context = canvas.getContext('2d');
    context.fillStyle = 'rgba(22,31,30,.8)'; context.beginPath(); context.roundRect(5, 5, 502, 80, 24); context.fill();
    context.font = '700 27px system-ui'; context.fillStyle = '#fff5e5'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(text, 256, 46, 480);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
    sprite.material.map.colorSpace = THREE.SRGBColorSpace;
    sprite.scale.set(2.4, .42, 1); return sprite;
  }

  update(player) {
    let entry = this.players.get(player.id);
    if (!entry) { this.add(player); return; }
    if (entry.player.role !== player.role) {
      this.remove(player.id);
      this.add(player);
      return;
    }
    entry.player = player;
    entry.target.set(...(player.position || [0, 0, 0]));
    entry.group.rotation.y = -(player.rotation || 0);
    entry.group.userData.moving = entry.group.position.distanceTo(entry.target) > .1;
    entry.scooter.visible = Boolean(player.driving);
    for (const child of entry.group.children) {
      if (child !== entry.scooter && child !== entry.tag && child !== entry.holding && child !== entry.bubble) child.visible = !player.driving;
    }
    if (player.extinguishers > 0 && !entry.extinguisher) {
      entry.extinguisher = this.createHeldExtinguisher();
      entry.group.add(entry.extinguisher);
    }
    if (player.extinguishers < 1 && entry.extinguisher) {
      entry.group.remove(entry.extinguisher);
      entry.extinguisher = null;
    }
    const callout = player.callout && player.calloutUntil > Date.now() ? player.callout : '';
    if (entry.calloutText !== callout) {
      if (entry.bubble) { entry.group.remove(entry.bubble); entry.bubble.material.map?.dispose(); }
      entry.bubble = callout ? this.calloutBubble(callout) : null;
      if (entry.bubble) entry.group.add(entry.bubble);
      entry.calloutText = callout;
    }
    if (entry.heldItem !== player.heldItem) {
      if (entry.holding) {
        entry.group.remove(entry.holding);
        entry.holding.traverse((node) => {
          if (node.isMesh) { node.geometry.dispose(); node.material.dispose(); }
        });
      }
      entry.holding = this.createHeldItem(player);
      entry.heldItem = player.heldItem;
      if (entry.holding) entry.group.add(entry.holding);
    }
    const tagText = `${player.name}  ·  ${player.role}`;
    if (entry.tag.userData.text !== tagText) {
      entry.group.remove(entry.tag); entry.tag.material.map.dispose();
      entry.tag = this.nameTag(tagText); entry.tag.position.y = 2.55; entry.tag.userData.text = tagText; entry.group.add(entry.tag);
    }
  }

  remove(id) {
    const entry = this.players.get(id);
    if (!entry) return;
    this.scene.remove(entry.group);
    entry.group.traverse((node) => { if (node.isSprite) node.material.map?.dispose(); });
    this.players.delete(id);
  }

  animate(time, dt) {
    for (const [id, entry] of this.players) {
      if (id !== this.localId) entry.group.position.lerp(entry.target, 1 - Math.exp(-dt * 12));
      const moving = entry.group.userData.moving;
      const stride = moving ? Math.sin(time * 11) * .38 : Math.sin(time * 2) * .025;
      entry.arms[0].rotation.x = stride;
      entry.arms[1].rotation.x = -stride;
      entry.group.position.y = moving ? Math.abs(Math.sin(time * 11)) * .045 : 0;
    }
  }
}
