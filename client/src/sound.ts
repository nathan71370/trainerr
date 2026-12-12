/** End-of-rest beeps (WebAudio) + vibration. The audio context is created on the first gesture. */
let ctx: AudioContext | null = null;

export function primeAudio(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, at: number, dur: number, gain = 0.25): void {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  o.connect(g).connect(ctx.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

export function tick(): void {
  primeAudio();
  if (!ctx) return;
  tone(880, ctx.currentTime, 0.08, 0.15);
}

export function finalBeep(): void {
  primeAudio();
  if (ctx) {
    const t = ctx.currentTime;
    tone(660, t, 0.12);
    tone(880, t + 0.14, 0.12);
    tone(1320, t + 0.28, 0.35, 0.3);
  }
  try {
    navigator.vibrate?.([200, 80, 200]);
  } catch {
    /* no vibration motor */
  }
}
