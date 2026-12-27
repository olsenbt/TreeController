import { show, showPixel } from './countdown-show.js';

const pacific = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const date = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', year: 'numeric',
});
const pad = n => String(n).padStart(2, '0');
const ms = n => (n > 0 ? '+' : '') + n.toFixed(1) + ' ms';
const $ = id => document.getElementById(id);

export function nextMidnight(now) {
  // January 1 in the Pacific zone is UTC−08. The Pi returns the authoritative
  // target on connection. This fallback is only for disconnected previews.
  const year = new Date(now).getUTCFullYear();
  const jan = Date.UTC(year, 0, 1, 8);
  return (now < jan + 6 * 3600000 ? jan : Date.UTC(year + 1, 0, 1, 8)) / 1000;
}

export function cue(seconds) {
  if (seconds < -show.build) return 'Midnight aurora';
  if (seconds < -120) return 'Clock tower';
  if (seconds < -60) return 'Rising chimes';
  if (seconds < 0) return 'Final minute';
  if (seconds < 5) return 'Happy New Year!';
  if (seconds < 27) return 'Opening fireworks';
  if (seconds < 43) return 'Prism sweep';
  if (seconds < 56) return 'Golden rain';
  if (seconds < 84) return 'Firework cascade';
  if (seconds < show.finale) return 'Grand finale';
  return 'Afterparty';
}

export function displayTime(seconds) {
  const n = Math.ceil(-seconds);
  if (seconds >= 0 && seconds < 1) return '0';
  if (seconds >= 1) return seconds >= show.finale ? '✦' : '+' + Math.floor(seconds);
  if (n <= 60) return String(n);
  if (n >= 86400) return Math.floor(n / 86400) + 'd ' + pad(Math.floor(n / 3600) % 24) + 'h';
  return (n >= 3600 ? pad(Math.floor(n / 3600)) + ':' : '') + pad(Math.floor(n / 60) % 60) + ':' + pad(n % 60);
}

export const countdownEffect = {
  script: 'countdown', name: 'Countdown', kind: 'spatial', requiresUpdatedPi: true,
  colors: ['ffc000', '5424ff', '00ebff', 'ff005a'],
  detail: 'Five-minute buildup and a 90-second midnight show.',
};

export function scheduledEffect(data = {}) {
  const target = data.target || nextMidnight(Date.now());
  const started = Date.now() / 1000;
  return { ...countdownEffect, target, mode: data.mode || 'live',
    detail: data.mode && data.mode !== 'live' ? 'Rehearsal only. Arm midnight after testing.' :
      'Keep this effect playing through midnight Pacific.',
    preview: (point, elapsed) => showPixel(point, started - target + elapsed) };
}

export function countdownMonitor(readClock) {
  let current, active, developer, loop, syncTimer, version = 0, anchor, timing, problem;
  const now = () => anchor ? performance.now() + anchor.base : Date.now();
  function paint() {
    if (!active || document.hidden) return;
    const stamp = now(), t = stamp / 1000 - current.target;
    const test = current.mode !== 'live';
    const digits = displayTime(t);
    $('nye-digits').textContent = digits;
    $('nye-digits').classList.toggle('large', digits.length <= 3);
    $('nye-phase').textContent = (test ? 'Test · ' : '') + cue(t);
    $('nye-time').textContent = pacific.format(stamp) + ' PT';
    $('nye-bar').style.transform = 'scaleX(' + (t < -60 ? 1 : t < 0 ? -t / 60 : Math.min(t / show.finale, 1)) + ')';
    $('nye-readout').textContent = problem || (anchor ?
      (anchor.synchronized ? 'Pi time synced' : 'Pi sync unconfirmed') + ' · Estimated Pi minus device ' +
        ms(stamp - Date.now()) + ' · Round trip ' + Math.round(anchor.rtt) + ' ms' : 'Checking Pi time…');
    $('nye-measure').textContent = timing ?
      'Driver finish ' + ms(timing.finishMs) + ' · Zero ' + (timing.zeroMs == null ? 'pending' : ms(timing.zeroMs)) :
      'Waiting for the first driver reading';
    $('nye-clock').textContent = pacific.format(stamp) + ' → ' + pacific.format(current.target * 1000) + ' PT';
  }

  function refresh() {
    paint();
    if (active && !document.hidden) loop = setTimeout(refresh, Math.max(10, 1000 - now() % 1000 + 2));
  }

  async function synchronize(id, count) {
    let best;
    for (let i = 0; i < count; i++) {
      const start = performance.now();
      try {
        const data = await readClock();
        if (id !== version || document.hidden) return;
        const rtt = performance.now() - start;
        if (!best || rtt < best.rtt) {
          best = { base: data.nowMs - start - rtt / 2, rtt, synchronized: data.synchronized };
          if (!anchor || rtt < anchor.rtt || count > 1) anchor = best;
        }
        if (data.timing?.target === current.target) timing = data.timing;
        problem = '';
      } catch {
        if (id !== version) return;
        problem = 'Cannot verify the Pi clock';
        break;
      }
    }
    clearTimeout(loop);
    refresh();
    const near = Math.abs(current.target - now() / 1000) < 100;
    syncTimer = setTimeout(() => synchronize(id, near ? 1 : 3), developer && near ? 1300 : 30000);
  }

  function start() {
    clearTimeout(loop);
    clearTimeout(syncTimer);
    version++;
    if (!active || document.hidden) return;
    refresh();
    if (current.connected) synchronize(version, 3);
  }
  document.addEventListener('visibilitychange', start);

  return {
    sync(effect, connected, dev, busy) {
      const visible = effect.script === 'countdown' && Boolean(effect.target);
      $('nye-panel').hidden = !visible;
      $('hero').classList.toggle('nye', visible);
      $('nye-diagnostics').hidden = !visible || !dev || !connected;
      $('nye-arm').hidden = !visible || effect.mode === 'live' || !connected;
      $('nye-test').disabled = $('nye-arm').disabled = busy || !connected;
      if (active === visible && current?.mode === effect.mode && current?.target === effect.target &&
          current?.connected === connected && developer === dev) return;
      current = { mode: effect.mode, target: effect.target, connected };
      developer = dev;
      active = visible;
      anchor = timing = problem = null;
      if (active) {
        const target = effect.target * 1000;
        $('nye-target').textContent = (connected ? effect.mode === 'live' ? 'Armed' : 'Test zero' : 'Preview only') +
          ' · ' + date.format(target) + ' · ' + pacific.format(target) + ' PT';
      }
      start();
    },
    // Convert the absolute RGB packet time to the browser animation clock.
    clockBase: () => active && anchor ? anchor.base : undefined,
  };
}
