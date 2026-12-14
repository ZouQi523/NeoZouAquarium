import { soundBank } from './sound-bank.js';

const { sin, cos, min, max } = Math;
const clamp = x => max(0, min(1, x));
const melodies = {
  circle: [392, 587.33, 783.99, 987.77],
  triangle: [196, 293.66, 392],
  square: [293.66, 440, 659.25, 880],
  cancel: [587.33, 392, 196],
  clap: [523.25, 659.25, 783.99],
};

// All positions are in metres. Stereo panning uses the actual right ear axis,
// including head roll. Smooth audio-rate ramps bridge irregular headset frames.
export function soundscape(ctx, bank = soundBank(ctx)) {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 8;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.23;
  const output = ctx.createGain();
  output.gain.value = 0;
  limiter.connect(output).connect(ctx.destination);
  const echo = ctx.createDelay(0.5), dull = ctx.createBiquadFilter(), tail = ctx.createGain();
  echo.delayTime.value = 0.137;
  dull.frequency.value = 1700;
  tail.gain.value = 0.24;
  echo.connect(dull).connect(tail);
  tail.connect(limiter);
  tail.connect(echo);
  const head = { x: 0, y: 0, z: 0 }, right = { x: 1, y: 0, z: 0 };
  const moving = new Set(), active = new Set(), targets = new WeakMap();
  let steps = 0, stride = 0, foot = 1, nextCall = 10, nextStroke = 0, nextTap = 0;
  let previousTip = null, last = -1, elapsed = 0, events = 0;
  function smooth(param, value, time = 0.07) {
    if (Math.abs((targets.get(param) ?? Infinity) - value) < 0.0002) return;
    targets.set(param, value);
    param.setTargetAtTime(value, ctx.currentTime, time);
  }
  function locate(pos, pan, gain, reach) {
    const x = pos.x - head.x, y = pos.y - head.y, z = pos.z - head.z;
    const d = Math.hypot(x, y, z);
    smooth(pan, 0.94 * (x * right.x + y * right.y + z * right.z) / max(0.23, d), 0.045);
    smooth(gain, 1 / (1 + (d / reach) ** 2), 0.065);
  }
  function channel(pan = 0, wet = false) {
    const level = ctx.createGain(), stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    level.connect(stereo).connect(limiter);
    if (wet) stereo.connect(echo);
    return { level, stereo };
  }
  function bed(name, rate, pan = 0) {
    const bus = channel(pan), src = ctx.createBufferSource();
    src.buffer = bank[name];
    src.loop = true;
    src.playbackRate.value = rate;
    bus.level.gain.value = 0;
    src.connect(bus.level);
    src.start(0, Math.random() * src.buffer.duration);
    return (volume, side = pan, fade = 0.28) => {
      smooth(bus.level.gain, volume, fade);
      smooth(bus.stereo.pan, side, 0.09);
    };
  }
  const low = bed('deep', 0.88, -0.36), swell = bed('water', 0.73, 0.39);
  const filter = bed('stream', 0.89, -0.47), pump = bed('pump', 1, 0.28);
  const dock = bed('air', 0.69), current = bed('water', 1.13);
  const shoal = bed('air', 0.49), shoalLow = bed('deep', 1.46);
  const pass = bed('water', 0.91), wand = bed('grit', 0.62);
  // One spatial bus per short event. Its source may be fixed in the world
  // while the listener turns. Drop references when its last note ends.
  function play(name, position, amount = 1) {
    const now = ctx.currentTime;
    if (name === 'leave' || name === 'cancel') {
      for (const event of active) {
        if (name === 'cancel' && !melodies[event.name] && !['stroke', 'mount'].includes(event.name)) continue;
        moving.delete(event.track);
        smooth(event.level, 0, 0.035);
      }
    }
    if (name === 'tap' && now < nextTap) return;
    if (name === 'tap') nextTap = now + 0.3;
    events++;
    const wet = !!melodies[name] || ['ready', 'step', 'call', 'feed', 'mount'].includes(name);
    const bus = channel(name === 'step' ? foot * 0.16 : 0, wet);
    const pan = bus.stereo.pan, level = bus.level.gain;
    const track = position ? { pos: { ...position }, pan, level, reach: 2.7 } : null;
    const event = { name, track, level };
    if (track) {
      level.value = 0;
      locate(track.pos, pan, level, track.reach);
      moving.add(track);
    }
    let voices = 0;
    function voice(src, delay, attack, hold, release, volume, offset = 0) {
      const start = now + delay, end = start + attack + hold + release;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, start);
      amp.gain.linearRampToValueAtTime(volume, start + attack);
      amp.gain.linearRampToValueAtTime(volume * 0.84, start + attack + hold);
      amp.gain.exponentialRampToValueAtTime(0.0001, end);
      src.connect(amp).connect(bus.level);
      voices++;
      active.add(event);
      src.onended = () => {
        if (--voices) return;
        moving.delete(track);
        active.delete(event);
        bus.stereo.disconnect();
      };
      if (src.buffer) src.start(start, offset);
      else src.start(start);
      src.stop(end + 0.01);
    }
    function noise(key, rate, delay, attack, hold, release, gain) {
      const src = ctx.createBufferSource();
      src.buffer = bank[key];
      src.playbackRate.value = rate;
      const spare = src.buffer.duration - rate * (attack + hold + release);
      voice(src, delay, attack, hold, release, gain, Math.random() * max(0, spare));
    }
    function note(hz, end, delay, attack, hold, release, gain) {
      const src = ctx.createOscillator();
      src.frequency.setValueAtTime(hz, now + delay);
      src.frequency.exponentialRampToValueAtTime(end, now + delay + attack + hold + release * 0.55);
      voice(src, delay, attack, hold, release, gain);
    }
    function bell(hz, delay, gain) {
      note(hz, hz * 0.998, delay, 0.018, 0.025, 1.65, gain);
      note(hz * 2.01, hz * 2, delay, 0.008, 0.01, 0.62, gain * 0.31);
      note(hz * 3.04, hz * 3, delay, 0.005, 0, 0.19, gain * 0.12);
    }
    const pitch = 0.92 + Math.random() * 0.16;
    if (melodies[name]) {
      const falling = name === 'cancel';
      melodies[name].forEach((hz, i) => bell(hz, i * (falling ? 0.069 : 0.115), 0.105));
      noise('water', falling ? 1.3 : 0.88, 0, 0.12, 0.05, 0.9, 0.46);
      if (!falling) noise('small', 1.1, 0.18, 0.005, 0.21, 0.24, 0.42);
    } else if (name === 'step') {
      foot *= -1;
      noise('deep', pitch * (foot > 0 ? 1 : 1.09), 0, 0.006, 0.014, 0.19, 0.73);
      noise('air', pitch, 0.014, 0.006, 0.012, 0.12, 0.19);
      noise('water', pitch, 0.085, 0.009, 0.015, 0.14, 0.3);
    } else if (name === 'enter' || name === 'leave') {
      noise('water', pitch, 0, 0.14, 0.16, 1.2, 0.85);
      noise('exhale', name === 'enter' ? 0.82 : 1.18, 0.04, 0.04, 0.52, 0.74, 0.72);
      note(name === 'enter' ? 164 : 82, name === 'enter' ? 72 : 175, 0, 0.15, 0, 0.85, 0.1);
    } else if (name === 'inhale') {
      noise('water', 1.36 * pitch, 0, 0.32, 0.81, 0.81, 0.29);
      noise('air', pitch, 0.03, 0.44, 0.65, 0.79, 0.16);
      noise('grit', pitch, 0.08, 0.28, 0.33, 0.93, 0.059);
      noise('air', 0.7, 0, 0.003, 0, 0.056, 0.19);
    } else if (name === 'exhale') {
      noise('water', pitch, 0, 0.12, 0.75, 1.1, 0.37);
      noise('exhale', pitch, 0, 0.035, 0.94, 0.83, 0.74);
      noise('small', 0.75 * pitch, 0.79, 0.01, 0.18, 0.39, 0.33);
      pan.setValueAtTime(-0.13, now);
      pan.linearRampToValueAtTime(0.16, now + 1.5);
    } else if (name === 'feed' || name === 'bubbles' || name === 'tap') {
      noise('small', pitch * (name === 'tap' ? 0.7 : 1), 0, 0.005, 0.22, 0.32, 0.65);
      if (name === 'feed') noise('air', 1.15, 0, 0.013, 0.025, 0.29, 0.31);
    } else if (name === 'ready') bell(1174.66, 0, 0.061);
    else if (name === 'mount') bell(293.66, 0, 0.08);
    else if (name === 'stroke') {
      noise('deep', pitch, 0, 0.32, 0.09, 1.2, 0.49 * amount);
      noise('air', 0.52 * pitch, 0.09, 0.2, 0.08, 0.71, 0.16 * amount);
    } else if (name === 'call') {
      // A distant, slowly bending harmonic above the continuous water bed.
      const f = Math.random() < 0.5 ? 146.83 : 196;
      note(f, f * 1.12, 0, 1.4, 0.22, 3.8, 0.052);
      note(2.01 * f, 2.24 * f, 0.1, 1.7, 0.12, 2.8, 0.022);
      note(f * 1.1, f * 0.825, 2.3, 0.87, 0, 3.4, 0.032);
    }
    if (!voices) moving.delete(track);
  }

  function side(p) {
    const x = p.x - head.x, y = p.y - head.y, z = p.z - head.z;
    return (x * right.x + y * right.y + z * right.z) / max(0.25, Math.hypot(x, y, z));
  }
  const distance = p => Math.hypot(p.x - head.x, p.y - head.y, p.z - head.z);
  function update({ position, ear, tunnel, diving, metres, station, storm, riding, swimming, tip, drawing, nearest }) {
    const now = ctx.currentTime;
    if (now - last < 0.035) return;
    const dt = min(0.25, now - last);
    last = now;
    elapsed += dt;
    Object.assign(head, position);
    Object.assign(right, ear);
    for (const v of moving) locate(v.pos, v.pan, v.level, v.reach);
    const wave = sin(elapsed * 0.49) + 0.5 * sin(elapsed * 0.81);
    low((diving ? 0.36 : 0.16) * (1 + wave * 0.13));
    swell((diving ? 0.145 : 0.085) * (1 - wave * 0.22));
    filter(diving ? 0.073 : tunnel ? 0.045 : 0.21, -0.47 + 0.18 * sin(elapsed * 0.37));
    pump(diving ? 0 : tunnel ? 0.105 : 0.075);
    dock(station && !diving ? 0.16 / (1 + (distance(station) / 2.4) ** 2) : 0, station ? side(station) : 0);
    if (tunnel && !diving && metres > steps && metres - steps < 1) {
      stride += metres - steps;
      if (stride >= 0.69) { stride %= 0.69; play('step'); }
    }
    steps = metres;
    current(diving && (riding || swimming) ? 0.21 : 0, 0.25 * wave);
    if (diving && riding && now >= nextStroke) { play('stroke'); nextStroke = now + 3.45; }
    if (diving && elapsed >= nextCall) { play('call'); nextCall = elapsed + 19 + Math.random() * 17; }
    const orbit = elapsed * 1.45;
    const sweep = cos(orbit) * right.x + sin(orbit) * right.z;
    shoal(storm ? 0.32 + 0.09 * sin(orbit * 3) : 0, 0.89 * sweep, 0.18);
    shoalLow(storm ? 0.38 : 0, -0.76 * sweep, 0.18);
    pass(nearest ? nearest.gain : 0, nearest ? side(nearest.position) : 0, 0.13);
    const speed = tip && previousTip ? Math.hypot(tip.x - previousTip.x, tip.y - previousTip.y, tip.z - previousTip.z) / dt : 0;
    wand(drawing ? 0.025 + 0.14 * clamp(speed / 1.3) : 0, tip ? side(tip) : 0, 0.055);
    previousTip = tip ? { ...tip } : null;
  }
  return { play, update, output, volume(value) { smooth(output.gain, value, 0.028); },
    get events() { return events; } };
}
