// All sound is synthesized with WebAudio — no files, no network.
// The context is created lazily on the first user gesture (browser policy).

let ctx = null;
let muted = false;

function ensure() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, { type = 'sine', gain = 0.16, slide = 0, delay = 0 } = {}) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.14, freq = 1200, delay = 0 } = {}) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

const arp = (notes, step, opts) => notes.forEach((n, i) => tone(n, 0.32, { ...opts, delay: i * step }));

export const sfx = {
  select: () => tone(660, 0.08, { type: 'triangle', gain: 0.08 }),
  move: () => noise(0.12, { gain: 0.05, freq: 500 }),
  sword: () => { noise(0.16, { gain: 0.18, freq: 2600 }); tone(220, 0.14, { type: 'square', gain: 0.06, slide: -120 }); },
  bow: () => { tone(900, 0.18, { type: 'sawtooth', gain: 0.05, slide: -550 }); noise(0.1, { gain: 0.08, freq: 3200 }); },
  fire: () => { noise(0.55, { gain: 0.24, freq: 700 }); tone(90, 0.5, { type: 'sine', gain: 0.22, slide: -40 }); },
  heal: () => arp([523, 659, 784], 0.09, { type: 'sine', gain: 0.1 }),
  miss: () => tone(300, 0.16, { type: 'sine', gain: 0.07, slide: 240 }),
  death: () => tone(160, 0.45, { type: 'triangle', gain: 0.16, slide: -110 }),
  drum: () => { tone(72, 0.3, { type: 'sine', gain: 0.3 }); tone(72, 0.3, { type: 'sine', gain: 0.3, delay: 0.22 }); },
  horn: () => arp([392, 523], 0.14, { type: 'triangle', gain: 0.14 }),
  victory: () => arp([523, 659, 784, 1047], 0.15, { type: 'triangle', gain: 0.15 }),
  defeat: () => arp([392, 330, 262, 196], 0.2, { type: 'triangle', gain: 0.14 }),
};
