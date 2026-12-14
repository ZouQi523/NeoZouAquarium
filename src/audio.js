import { soundBank } from './sound-bank.js';
import { soundscape } from './soundscape.js';

// Only the first user action opens the audio device. In particular, do not
// await resume() before requesting XR, which needs the same user activation.
export function aquariumAudio() {
  const toggle = document.querySelector('#mute'), slider = document.querySelector('#volume');
  const label = document.querySelector('#volumeLabel'), status = document.querySelector('#audioStatus');
  let ctx, mix, bank, paused = false, hiddenXR = false, muted = false, volume = 0.76;
  let failed = false, suspendTimer;
  try {
    const saved = JSON.parse(localStorage.getItem('reef.audio'));
    if (Number.isFinite(saved?.volume)) volume = Math.max(0, Math.min(1, saved.volume));
    muted = saved?.muted === true;
  } catch { /* Storage can be unavailable in a local file. */ }
  const silent = () => muted || !volume || paused || document.hidden || hiddenXR;
  function display() {
    slider.value = Math.round(volume * 100);
    label.textContent = slider.value + '%';
    toggle.textContent = muted || !volume ? '开启声音' : '静音';
    status.textContent = failed ? '声音暂时不可用，点击页面重试。'
      : muted || !volume ? '已静音' : paused ? '已暂停'
      : ctx?.state === 'running' ? '声音已开启' : '点击画面、行走或进入 VR 即可开启声音。';
  }
  function sync() {
    clearTimeout(suspendTimer);
    mix?.volume(silent() ? 0 : volume);
    if (ctx && silent()) {
      suspendTimer = setTimeout(() => { if (silent()) ctx.suspend().catch(() => {}); }, 170);
    } else if (ctx && ctx.state !== 'running') ctx.resume().catch(() => { failed = true; display(); });
    display();
  }
  function unlock() {
    if (silent() || (mix && ctx.state === 'running')) return;
    try {
      failed = false;
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: 'interactive' });
        ctx.onstatechange = display;
      }
      if (!mix) mix = soundscape(ctx, bank);
      sync();
    } catch { failed = true; display(); }
  }
  // Prepare samples during idle time, outside the gesture that opens VR.
  if (window.requestIdleCallback && window.AudioBuffer) requestIdleCallback(() => {
    if (mix) return;
    try {
      bank = soundBank({ createBuffer: (numberOfChannels, length, sampleRate) =>
        new AudioBuffer({ numberOfChannels, length, sampleRate }) });
    } catch { /* Fall back to createBuffer on the real context. */ }
  });
  function save() {
    try { localStorage.setItem('reef.audio', JSON.stringify({ volume, muted })); } catch {}
    unlock();
    sync();
  }
  toggle.onclick = () => {
    muted = !(muted || !volume);
    if (!volume) volume = 0.76;
    save();
  };
  slider.oninput = () => { volume = Number(slider.value) / 100; muted = false; save(); };
  for (const event of ['pointerdown', 'pointerup', 'click', 'keydown'])
    addEventListener(event, unlock, { capture: true, passive: true });
  addEventListener('keydown', event => {
    if (event.code === 'KeyM' && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) toggle.click();
  });
  document.addEventListener('visibilitychange', sync);
  addEventListener('pagehide', () => ctx?.suspend().catch(() => {}));
  addEventListener('pageshow', sync);
  display();
  return {
    play(name, pos) { if (!silent()) mix?.play(name, pos); },
    update(frame) { if (!silent()) mix?.update(frame); },
    pause(on) { paused = on; sync(); },
    xrVisibility(hidden) { hiddenXR = hidden; sync(); },
    get enabled() { return !!mix && !silent(); },
    get state() { return { state: ctx?.state || 'locked', muted, volume, silent: silent(), events: mix?.events || 0 }; },
    // Available to the local ?inspect diagnostics for recording and metering.
    get output() { return mix?.output; },
  };
}
