import * as THREE from 'three';

export class GraphicsEngine {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#d28c5b');
    this.scene.fog = new THREE.FogExp2('#bd805a', 0.009);
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 180);
    this.elapsedTime = 0;
    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);

    this.hemisphere = new THREE.HemisphereLight('#ffe3bd', '#243c37', 1.35);
    this.scene.add(this.hemisphere);
    const sun = new THREE.DirectionalLight('#ffd29a', 3.2);
    sun.position.set(-24, 35, -20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -48;
    sun.shadow.camera.right = 48;
    sun.shadow.camera.top = 48;
    sun.shadow.camera.bottom = -48;
    sun.shadow.bias = -0.00015;
    this.scene.add(sun);
    this.sun = sun;
    this.createSky();
    this.createParticles();
  }

  createSky() {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(130, 32, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { top: { value: new THREE.Color('#263d4a') }, middle: { value: new THREE.Color('#f29b62') }, horizon: { value: new THREE.Color('#ffcf89') } },
      vertexShader: 'varying vec3 vWorld; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform vec3 top; uniform vec3 middle; uniform vec3 horizon; varying vec3 vWorld; void main(){ float h=normalize(vWorld).y; vec3 c=mix(horizon,middle,smoothstep(-0.02,0.22,h)); c=mix(c,top,smoothstep(0.22,0.78,h)); gl_FragColor=vec4(c,1.0); }',
    }));
    this.skyMaterial = dome.material;
    this.scene.add(dome);
  }

  updateDayCycle(dayTime, dayLength) {
    const progress = dayTime / dayLength;
    const keys = [
      { at: 0, top: '#283b4b', mid: '#ef9868', horizon: '#ffc987', sun: '#ffd4a2', fog: '#c88c68', light: 1.7 },
      { at: .25, top: '#426f8b', mid: '#a9c7bc', horizon: '#f6d9a7', sun: '#fff0d0', fog: '#d8b47f', light: 3.2 },
      { at: .5, top: '#3e586c', mid: '#e59367', horizon: '#ffc079', sun: '#ffb57d', fog: '#bd805a', light: 2.45 },
      { at: .75, top: '#111b2a', mid: '#343a59', horizon: '#895064', sun: '#b28bcc', fog: '#414052', light: .3 },
      { at: 1, top: '#283b4b', mid: '#ef9868', horizon: '#ffc987', sun: '#ffd4a2', fog: '#c88c68', light: 1.7 },
    ];
    let index = 0;
    while (index < keys.length - 2 && progress > keys[index + 1].at) index++;
    const from = keys[index], to = keys[index + 1];
    const mix = THREE.MathUtils.smoothstep((progress - from.at) / (to.at - from.at), 0, 1);
    const color = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), mix);
    this.skyMaterial.uniforms.top.value.copy(color(from.top, to.top));
    this.skyMaterial.uniforms.middle.value.copy(color(from.mid, to.mid));
    this.skyMaterial.uniforms.horizon.value.copy(color(from.horizon, to.horizon));
    this.scene.fog.color.copy(color(from.fog, to.fog));
    this.sun.color.copy(color(from.sun, to.sun));
    this.sun.intensity = THREE.MathUtils.lerp(from.light, to.light, mix);
    this.hemisphere.intensity = THREE.MathUtils.lerp(.85, 1.65, Math.sin(progress * Math.PI));
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(.58, 1.13, Math.sin(progress * Math.PI));
  }

  createParticles() {
    this.particles = [];
    for (let i = 0; i < 48; i++) {
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.035 + Math.random() * 0.045, 6, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffb65c' : '#f47742', transparent: true }));
      ember.position.set(-1.3 + Math.random() * 2.6, 1.5 + Math.random() * 1.5, -4 + Math.random() * 0.4);
      ember.userData = { phase: Math.random() * 6.28, speed: 0.35 + Math.random() * 0.7, home: ember.position.clone() };
      this.scene.add(ember);
      this.particles.push(ember);
    }
    for (let i = 0; i < 24; i++) {
      const fleck = new THREE.Mesh(new THREE.SphereGeometry(0.025, 5, 5), new THREE.MeshBasicMaterial({ color: '#f5e4bd', transparent: true, opacity: 0.28 }));
      fleck.position.set(-9 + Math.random() * 20, 1 + Math.random() * 5, -4 + Math.random() * 8);
      fleck.userData = { phase: Math.random() * 6.28, speed: 0.12 + Math.random() * 0.15, home: fleck.position.clone() };
      this.scene.add(fleck);
      this.particles.push(fleck);
    }
  }

  update(dt) {
    this.elapsedTime += dt;
    const time = this.elapsedTime;
    for (const particle of this.particles) {
      const { phase, speed, home } = particle.userData;
      particle.position.set(home.x + Math.sin(time * speed + phase) * 0.24, home.y + Math.sin(time * speed + phase) * (home.z < -3 ? 0.35 : 0.12), home.z);
      particle.material.opacity = home.z < -3 ? 0.65 + Math.sin(time * 5 + phase) * 0.25 : 0.2 + Math.sin(time * 2 + phase) * 0.08;
    }
    this.sun.position.x = -24 + Math.sin(time * 0.03) * 5;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  }
}
