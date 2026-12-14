// Original mono sources. Build once at a modest sample rate, then let the
// browser's audio thread mix and resample them independently of the XR FPS.
export function soundBank(ctx) {
  const rate = 22050, tau = 2 * Math.PI;
  let seed = 91537;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const buffer = seconds => ctx.createBuffer(1, Math.ceil(seconds * rate), rate);
  function normalize(b, rms) {
    const a = b.getChannelData(0);
    let energy = 0;
    for (const x of a) energy += x * x;
    const gain = rms / Math.sqrt(energy / a.length);
    for (let i = 0; i < a.length; i++) a[i] *= gain;
    return b;
  }
  // Two low passes, DC rejection and an overlapping seam for seamless water.
  function wash(low, high, seconds) {
    const b = buffer(seconds), a = b.getChannelData(0), overlap = 2205;
    const lo = 1 - Math.exp(-tau * low / rate), hi = 1 - Math.exp(-tau * high / rate);
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < a.length + overlap; i++) {
      x += hi * (random() * 2 - 1 - x);
      y += hi * (x - y);
      z += lo * (y - z);
      if (i < a.length) a[i] = y - z;
      else {
        const j = i - a.length;
        a[j] += (y - z - a[j]) * (1 - j / overlap);
      }
    }
    return normalize(b, 0.18);
  }
  // Each air pocket rings briefly, pitching upward as it separates. Several
  // different sizes breaking in clusters give the regulator its uneven roll.
  function bubbles(seconds, count, pitch, continuous) {
    const b = buffer(seconds), a = b.getChannelData(0);
    for (let j = 0; j < count; j++) {
      const t = continuous ? random() * (seconds - 0.15) : (seconds - 0.16) * random() ** 1.5;
      const f = pitch * (0.48 + 2.6 * random() ** 2);
      const life = 0.011 + 4.8 / f + random() * 0.014, amp = (0.22 + random()) / Math.sqrt(f / pitch);
      const offset = Math.floor(t * rate);
      let phase = 0;
      for (let i = 0; i < 0.14 * rate; i++) {
        const s = i / rate;
        phase += tau * f / rate * (1 + 0.22 * (1 - Math.exp(-80 * s)));
        a[offset + i] += amp * Math.min(1, s * 1300) * Math.exp(-s / life) *
          (Math.sin(phase) + 0.13 * Math.sin(2.03 * phase));
      }
    }
    return normalize(b, 0.095);
  }
  const pump = buffer(4), hum = pump.getChannelData(0);
  for (let i = 0; i < hum.length; i++) {
    const t = tau * i / rate;
    hum[i] = 0.18 * Math.sin(96 * t) + 0.055 * Math.sin(96.5 * t) + 0.038 * Math.sin(192 * t);
  }
  return {
    deep: wash(48, 185, 5.7), water: wash(130, 510, 4.3), air: wash(510, 2450, 3.2),
    grit: wash(1250, 4600, 1.6), pump,
    stream: bubbles(5.8, 320, 660, true),
    exhale: bubbles(1.65, 105, 385, false), small: bubbles(0.49, 13, 920, false),
  };
}
