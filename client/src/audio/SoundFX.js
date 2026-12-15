export class SoundFX {
  constructor() {
    this.context = null;
    this.engineVoice = null;
    this.alarmVoice = null;
  }

  unlock() {
    this.context ??= new AudioContext();
    if (this.context.state === 'suspended') this.context.resume();
  }

  engine(active) {
    if (active) this.unlock();
    if (active && !this.engineVoice) {
      const oscillator = this.context.createOscillator();
      const volume = this.context.createGain();
      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(54, this.context.currentTime);
      volume.gain.setValueAtTime(.006, this.context.currentTime);
      oscillator.connect(volume);
      volume.connect(this.context.destination);
      oscillator.start();
      this.engineVoice = { oscillator, volume };
    } else if (!active && this.engineVoice && this.context) {
      const { oscillator, volume } = this.engineVoice;
      volume.gain.exponentialRampToValueAtTime(.0001, this.context.currentTime + .18);
      oscillator.stop(this.context.currentTime + .2);
      this.engineVoice = null;
    }
  }

  spray() {
    this.unlock();
    const length = Math.floor(this.context.sampleRate * .32);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const volume = this.context.createGain();
    source.buffer = buffer;
    filter.type = 'lowpass'; filter.frequency.value = 1400;
    volume.gain.setValueAtTime(.055, this.context.currentTime);
    volume.gain.exponentialRampToValueAtTime(.001, this.context.currentTime + .32);
    source.connect(filter); filter.connect(volume); volume.connect(this.context.destination); source.start();
  }

  horn() {
    this.tone(175, .38, 'sawtooth', .05, 145);
    this.tone(220, .34, 'triangle', .025, 180);
  }

  vip() {
    this.tone(660, .18, 'sine', .035, 880);
    setTimeout(() => this.tone(990, .28, 'sine', .04, 1320), 160);
  }

  payday() {
    [523, 659, 784, 1047].forEach((frequency, index) => {
      setTimeout(() => this.tone(frequency, .27, 'triangle', .045, frequency * 1.08), index * 145);
    });
  }

  alarm(active) {
    if (active) {
      if (this.alarmVoice) return;
      this.unlock();
      const oscillator = this.context.createOscillator();
      const volume = this.context.createGain();
      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(740, this.context.currentTime);
      oscillator.frequency.setValueAtTime(520, this.context.currentTime + .35);
      oscillator.frequency.setValueAtTime(740, this.context.currentTime + .7);
      oscillator.frequency.setValueAtTime(520, this.context.currentTime + 1.05);
      volume.gain.setValueAtTime(.016, this.context.currentTime);
      oscillator.connect(volume); volume.connect(this.context.destination);
      oscillator.start();
      this.alarmVoice = { oscillator, volume, interval: setInterval(() => {
        const now = this.context.currentTime;
        oscillator.frequency.cancelScheduledValues(now);
        oscillator.frequency.setValueAtTime(740, now);
        oscillator.frequency.setValueAtTime(520, now + .35);
      }, 700) };
    } else if (this.alarmVoice) {
      clearInterval(this.alarmVoice.interval);
      this.alarmVoice.volume.gain.setTargetAtTime(.0001, this.context.currentTime, .08);
      this.alarmVoice.oscillator.stop(this.context.currentTime + .4);
      this.alarmVoice = null;
    }
  }

  tone(frequency, duration = 0.15, type = 'sine', gain = 0.045, endFrequency = frequency) {
    this.unlock();
    const oscillator = this.context.createOscillator();
    const volume = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, this.context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), this.context.currentTime + duration);
    volume.gain.setValueAtTime(gain, this.context.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + duration);
    oscillator.connect(volume);
    volume.connect(this.context.destination);
    oscillator.start();
    oscillator.stop(this.context.currentTime + duration);
  }

  play(message = '') {
    if (message.includes('VIP')) {
      this.vip();
    } else if (message.includes('Maaş Günü')) {
      this.payday();
    } else if (message.includes('YANGIN')) {
      this.alarm(true);
    } else if (message.includes('söndürdü') || message.includes('kendi kendine söndü')) {
      this.alarm(false);
    } else if (message.includes('₺') || message.includes('Teslim edildi')) {
      this.tone(760, 0.16); setTimeout(() => this.tone(1120, 0.24), 90);
    } else if (message.includes('fırın') || message.includes('Fırın')) {
      this.tone(880, 0.18); setTimeout(() => this.tone(1100, 0.22), 180);
    } else if (message.includes('sipariş')) {
      this.tone(580, 0.12, 'square', 0.025); setTimeout(() => this.tone(820, 0.18), 120);
    } else {
      this.tone(510, 0.1, 'triangle', 0.025);
    }
  }
}
