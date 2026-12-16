// 轻量音效：WebAudio 合成，无任何外部资源；可静音

let audioCtx = null;
let muted = false;

export function setMuted(v) {
  muted = !!v;
}
export function isMuted() {
  return muted;
}
export function toggleMuted() {
  muted = !muted;
  return muted;
}

function ac() {
  if (muted) return null;
  try {
    if (!audioCtx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

function tone(freq, start, dur, type = 'sine', gain = 0.08) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + start;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

export function sfx(name, opt = {}) {
  switch (name) {
    case 'click':
      tone(420 * (opt.pitch || 1), 0, 0.06, 'triangle', 0.05);
      break;
    case 'tick':
      tone(1100, 0, 0.05, 'square', 0.035);
      break;
    case 'hit': {
      const base = 660 + Math.min(10, opt.streak || 0) * 45;
      tone(base, 0, 0.1, 'triangle', 0.09);
      tone(base * 1.5, 0.07, 0.14, 'sine', 0.07);
      break;
    }
    case 'miss':
      tone(210, 0, 0.16, 'sawtooth', 0.07);
      tone(140, 0.09, 0.2, 'sawtooth', 0.06);
      break;
    case 'clear':
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.075, 0.22, 'triangle', 0.09));
      break;
    case 'fail':
      [392, 329.6, 261.6, 196].forEach((f, i) => tone(f, i * 0.09, 0.24, 'sawtooth', 0.06));
      break;
    case 'win':
      [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.11, 0.32, 'triangle', 0.1));
      break;
    case 'whistle':
      tone(1760, 0, 0.12, 'square', 0.05);
      tone(1760, 0.16, 0.34, 'square', 0.05);
      break;
    case 'penalty':
      tone(330, 0, 0.12, 'square', 0.05);
      tone(247, 0.1, 0.2, 'square', 0.05);
      break;
    default:
      break;
  }
}
