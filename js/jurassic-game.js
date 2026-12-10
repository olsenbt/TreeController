import { jurassicAudio } from './jurassic-audio.js';
import { actions, nightShift, shifts, zones } from './jurassic-shifts.js';
import { catalog, parkMedia } from './jurassic-world.js';
import { getStored, setStored } from './storage.js';

const initialRecords = ['rex', 'triceratops', 'brachiosaurus'];
const teamNames = { ranger:'Ranger', tech:'Technician' };
const weatherNames = { clear:'Clear', dusk:'Dusk', storm:'Thunderstorm', night:'Blackout' };
const zonePan = { triceratops:-.45, raptor:-.24, rex:.42, brachiosaurus:.30 };
const array = value => Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];

function stored(key) {
  try { return JSON.parse(getStored(key) || '{}') || {}; }
  catch { return {}; }
}

function element(tag, value) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  return node;
}

function button(label, operation, detail) {
  const control = element('button');
  control.type = 'button';
  control.append(element('strong', label));
  if (detail) control.append(element('small', detail));
  control.onclick = operation;
  return control;
}

function facts(target, entries) {
  target.replaceChildren(...entries.map(([label, value]) => {
    const group = element('div');
    group.append(element('dt', label), element('dd', String(value)));
    return group;
  }));
}

export function makeParkGame(dialog, getConnection, { freeplay, exit, restore }) {
  const $ = key => document.getElementById('jg-' + key);
  const set = (key, value) => { if ($(key).textContent !== value) $(key).textContent = value; };
  const audio = jurassicAudio();
  const preferences = stored('park-shift-settings');
  const settings = { assist: preferences.assist === true, reduced: preferences.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches, audio: preferences.audio !== false };
  const saves = stored('park-shift-progress');
  const completed = new Set(array(saves.completed));
  const records = new Set([...initialRecords, ...array(saves.records)]);
  const entry = key => shifts.findIndex(shift => shift.id === key);
  const accessible = index => index === 0 || completed.has(shifts[index - 1].id);

  let engine, camera, cameraPromise, screen, paused, frame, lastFrame, lastPaint, terminalTimer, working;
  let run = 0, alertId = 0, recordKey = 'rex', playingRecord, atlas, credits, archivePromise, actionKey;
  let connection, connecting, blockedRun, heartbeat, sending, inFlight, sent, desired, departure = Promise.resolve();
  let briefingStatus = '';
  const cameraButtons = new Map(Object.entries(zones).map(([key, zone]) => {
    const control = button(zone.short, () => { engine?.observe(key); refresh(); }, 'Quiet');
    control.setAttribute('aria-label', `${zone.label}, camera ${zone.camera}`);
    $('sector-nav').append(control);
    return [key, control];
  }));

  function saveProgress() {
    setStored('park-shift-progress', JSON.stringify({ completed:[...completed], records:[...records] }));
  }

  function saveSettings() {
    setStored('park-shift-settings', JSON.stringify(settings));
    $('assist').checked = settings.assist;
    $('reduced').checked = settings.reduced;
    $('audio-setting').checked = settings.audio;
    $('sound').setAttribute('aria-pressed', String(settings.audio));
    $('sound').setAttribute('aria-label', settings.audio ? 'Mute park audio' : 'Enable park audio');
  }

  function sound(on) {
    settings.audio = on;
    audio.mute(!on);
    saveSettings();
    if (on && screen === 'home') audio.theme();
    if (on && screen === 'shift') refresh();
  }

  function show(name) {
    screen = name;
    dialog.dataset.screen = name;
    for (const item of dialog.querySelectorAll('[data-jg-screen]')) item.hidden = item.dataset.jgScreen !== name;
    $('back').hidden = ['home', 'shift'].includes(name);
    $('content').scrollTop = 0;
    if (name !== 'shift') camera?.hidden();
    if (name === 'home') set('archive-count', `${records.size} specimen records available`);
    if (name === 'archive') void loadArchive();
    if (name === 'briefing') showBriefing();
    if (name === 'settings') saveSettings();
  }

  function showBriefing() {
    $('shifts').replaceChildren(...shifts.map((shift, index) => {
      const launch = button('', () => start(shift.id));
      launch.replaceChildren();
      const tag = element('span', shift.time);
      tag.className = 'jg-shift-number';
      const brief = element('span');
      brief.append(element('strong', shift.title), element('small', shift.brief));
      const status = completed.has(shift.id) ? 'Replay' : accessible(index) ? 'Start' : 'Locked';
      launch.append(tag, brief, element('em', status));
      launch.disabled = !accessible(index);
      if (launch.disabled) launch.title = `Complete ${shifts[index - 1].title} first`;
      launch.setAttribute('aria-label', `${status} · ${shift.title}`);
      return launch;
    }));
    if (briefingStatus) $('shifts').prepend(element('p', briefingStatus));
  }

  function cameraView(view) {
    if (!cameraPromise) {
      cameraPromise = import('./jurassic-camera.js').then(({ parkCamera }) => {
        camera = parkCamera($('camera'));
        if (screen === 'shift' && dialog.open) refresh();
      }).catch(() => { $('camera').dataset.mode = 'poster'; });
    }
    camera?.show(view);
  }

  function start(id) {
    if (!accessible(entry(id))) return;
    abandon();
    engine = nightShift(id, settings);
    paused = false;
    working = true;
    alertId = 0;
    lastFrame = lastPaint = 0;
    actionKey = undefined;
    briefingStatus = '';
    audio.stop();
    if (settings.audio) {
      audio.unlock();
      if (id === shifts[0].id) void audio.cue('journey', .8, 0, { music:true, length:11 });
    }
    show('shift');
    pause(false);
    refresh();
    frame = requestAnimationFrame(tick);
    void linkTree(false);
  }

  function tick(timestamp) {
    if (!working) return;
    if (!paused && !document.hidden && lastFrame) engine.advance((timestamp - lastFrame) / 1000);
    lastFrame = timestamp;
    if (timestamp - lastPaint > 90) { lastPaint = timestamp; refresh(); }
    if (working) frame = requestAnimationFrame(tick);
  }

  function pause(value) {
    paused = value;
    lastFrame = 0;
    $('pause-panel').hidden = !value;
    $('task').hidden = $('crews').hidden = $('dispatch').hidden = value;
    $('pause').hidden = value;
    if (value) audio.stop();
    if (screen === 'shift' && engine) refresh();
    if (value) $('resume').focus({ preventScroll:true });
  }

  function refresh() {
    if (!engine || screen !== 'shift') return;
    const state = engine.snapshot();
    const { call, mission, selected, pending, crews } = state;
    const job = Object.values(crews).find(item => item?.zone === selected);
    const selectedClear = state.cleared.some(item => item.zone === selected && state.now - item.at < 4);
    const signal = state.state === 'failed' ? 'breach' : state.state === 'complete' ? 'complete' : call?.critical ? 'critical' : job ? 'responding' : call?.type === 'camera' ? 'offline' : call ? 'call' : selectedClear ? 'clear' : 'normal';
    const zone = zones[selected];
    const outage = call?.type === 'camera' && state.state === 'active';
    const { weather } = mission;
    const view = { zone:selected, weather, signal:outage ? 'offline' : signal === 'breach' && settings.reduced ? 'critical' : signal, reduced:settings.reduced, paused:paused || document.hidden || (signal === 'breach' && settings.reduced) };
    $('feed').dataset.zone = selected;
    $('feed').dataset.signal = view.signal;
    $('feed').toggleAttribute('data-breach', state.state === 'failed');
    $('feed').toggleAttribute('data-scare', state.state === 'failed' && !settings.reduced);
    set('shift-name', mission.title);
    set('shift-date', `${mission.time} · ${weatherNames[weather]}`);
    set('progress', `${state.won} / ${mission.calls.length} calls cleared`);
    set('camera-id', `CAM ${zone.camera}`);
    set('camera-name', zone.label);
    const cameraMode = $('camera').dataset.mode;
    set('camera-state', state.state === 'failed' ? 'BREACH' : paused ? 'PAUSED' : outage ? 'BACKUP AUDIO' : call?.critical ? 'AT RISK' : cameraMode === 'poster' ? 'STILL FEED' : cameraMode !== 'live' ? 'TUNING' : 'LIVE');
    set('camera-caption', state.state === 'failed' ? 'The perimeter has been breached.' : outage ? 'Main feed offline. Battery microphone active.' : '');
    $('pause').disabled = state.state !== 'active';
    cameraView(view);
    if (!paused && !document.hidden) audio.update({ session:`shift-${run}`, weather:weather === 'storm' ? 'thunder' : weather === 'night' ? 'rain' : weather, main:true, settings:{ roar:.85, music:.53, ambience:.45 }, events:[] });

    for (const [key, control] of cameraButtons) {
      const item = pending.find(incident => incident.zone === key);
      const crew = Object.values(crews).find(entry => entry?.zone === key);
      const status = state.state !== 'active' ? key === state.failed ? 'Breached' : 'Closed' : item?.critical ? 'At risk' : crew ? 'En route' : item ? 'Needs you' : 'Quiet';
      control.setAttribute('aria-pressed', String(key === selected));
      control.toggleAttribute('data-alert', state.state === 'active' && Boolean(item && !crew));
      control.toggleAttribute('data-critical', state.state === 'active' ? Boolean(item?.critical) : key === state.failed);
      control.lastChild.textContent = status;
      control.disabled = paused || state.state !== 'active';
    }
    set('ranger', crews.ranger ? `${zones[crews.ranger.zone].short} · ${crews.ranger.remaining}s` : 'Available');
    set('tech', crews.tech ? `${zones[crews.tech.zone].short} · ${crews.tech.remaining}s` : 'Available');
    renderCall(state, job);
    if (!paused) dispatchNotes(state);
    const urgent = pending.find(item => item.critical) || pending[0];
    const treeSignal = !call && urgent && state.state === 'active' ? urgent.critical ? 'critical' : 'call' : signal;
    desired = { command:'shift', key:treeSignal, zone:!call && urgent ? urgent.zone : selected, weather, reduced:settings.reduced };
    syncTree();
    if (state.state !== 'active' && working) conclude(state);
  }

  function renderCall(state, job) {
    const { call, pending, crews, next } = state;
    const terminal = state.state !== 'active';
    const urgent = [...pending].sort((a,b) => a.remaining - b.remaining)[0];
    $('task').toggleAttribute('data-critical', Boolean(call?.critical) || state.state === 'failed');
    set('task-state', terminal ? 'Shift ended' : call ? call.critical ? 'Containment at risk' : `Response ${call.progress} of ${call.total}` : urgent ? 'Other cameras need attention' : 'Monitoring park');
    set('task-title', terminal ? state.state === 'failed' ? 'Perimeter breached' : 'All paddocks secure' : call?.title || (urgent ? `${zones[urgent.zone].short} needs a response` : 'No calls on this camera'));
    set('task-time', !terminal && call ? `${call.remaining}s` : '');
    set('observation', terminal ? '' : call?.sight || (urgent ? 'Switch to that camera to investigate.' : next === null ? 'Stand by while dispatch finishes the checks.' : `The next call is due in ${next}s. You can wait or check in with dispatch now.`));
    $('coaching').hidden = !call?.guide || terminal;
    set('coaching', !terminal && call?.guide || '');

    const signature = JSON.stringify([terminal, call?.id, call?.phase, call?.choices, job?.action, !!crews.ranger, !!crews.tech, urgent?.zone, next !== null]);
    if (signature === actionKey) return;
    actionKey = signature;
    const controls = [];
    if (!terminal && job) {
      controls.push(element('p', `${teamNames[actions[job.action].team]} en route. You can check another camera.`));
    } else if (!terminal && call) {
      for (const key of call.choices) {
        const action = actions[key];
        const pick = button(action.label, () => { engine.dispatch(key); refresh(); }, `${teamNames[action.team]} · ${crews[action.team] ? 'busy' : action.time + 's'}`);
        pick.disabled = Boolean(crews[action.team]);
        controls.push(pick);
      }
    } else if (!terminal && (urgent || next !== null)) {
      const control = button(urgent ? `Open ${zones[urgent.zone].short} camera` : 'Check in with dispatch', () => {
        if (urgent) engine.observe(urgent.zone);
        else if (engine.nextCall()) engine.observe(engine.snapshot().pending[0].zone);
        refresh();
      });
      control.className = 'jg-primary';
      controls.push(control);
    }
    $('actions').replaceChildren(...controls);
  }

  function dispatchNotes(state) {
    for (const note of state.alerts) {
      if (note.id <= alertId) continue;
      alertId = note.id;
      if (note.kind === 'observed' || note.kind === 'brief') continue;
      const pan = zonePan[note.zone] || 0;
      $('dispatch').toggleAttribute('data-alert', ['critical','breach','mistake'].includes(note.kind));
      set('dispatch', note.text);
      if (note.kind === 'call') {
        void audio.cue('relay', .23, pan);
        if (note.zone === 'raptor' || note.zone === 'rex') void audio.cue('footstep', .21, pan, { length:.85 });
      }
      else if (note.kind === 'dispatch') void audio.cue('static', .27, 0, { length:.28 });
      else if (note.kind === 'critical') void audio.cue('alarm', .48, pan);
      else if (note.kind === 'clear') void audio.cue('gate', .25);
      else if (note.kind === 'mistake') void audio.cue('failed', .35);
    }
  }

  function conclude(state) {
    working = false;
    const won = state.state === 'complete';
    const newRecords = new Set();
    if (state.cleared.some(item => item.zone === 'raptor') && !records.has('raptor')) newRecords.add('raptor');
    if (won) {
      completed.add(state.id);
      for (const key of state.mission.sightings) if (!records.has(key)) newRecords.add(key);
    }
    for (const key of newRecords) records.add(key);
    saveProgress();
    audio.stop();
    if (won) void audio.cue('welcome', .67, 0, { music:true, length:15 });
    else void audio.cue(zones[state.failed].species, settings.reduced ? .25 : .95);
    set('result-code', won ? 'SHIFT COMPLETE' : 'CONTAINMENT FAILED');
    set('result', won ? 'The park is secure' : `${zones[state.failed].label} breached`);
    set('result-description', won ? 'Dispatch can reopen the service roads. The next team has your report.' : `${zones[state.failed].label} ran out of recovery time. Return to the camera sooner or start the procedure while another crew is out.`);
    facts($('stats'), [['Calls cleared', `${state.won}/${state.mission.calls.length}`], ['Retries', state.mistakes], ['Critical calls', state.critical]]);
    $('research').hidden = !newRecords.size;
    set('research', `${newRecords.size} ${newRecords.size === 1 ? 'specimen record added' : 'specimen records added'} to the archive.`);
    const next = shifts[entry(state.id) + 1];
    $('next-shift').hidden = !won || !next;
    $('next-shift').onclick = next ? () => start(next.id) : null;
    $('retry').onclick = () => start(state.id);
    terminalTimer = setTimeout(() => {
      show('debrief');
      $('result').tabIndex = -1;
      $('result').focus({ preventScroll:true });
      releaseTree(true);
    }, won ? 650 : settings.reduced ? 950 : 1900);
  }

  function abandon() {
    working = false;
    run++;
    cancelAnimationFrame(frame);
    clearTimeout(terminalTimer);
    audio.stop();
    releaseTree();
  }

  function token() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2,'0')).join('');
  }

  async function linkTree(explicit) {
    if (screen !== 'shift') {
      if (explicit) set('tree-status', getConnection() ? 'Tree connects when the shift begins' : 'Sign in to a tree in TreeController');
      return;
    }
    if (connection || !working || (!explicit && blockedRun === run)) return;
    if (connecting) {
      if (connecting.run !== run) void connecting.finished.then(() => linkTree(explicit));
      return;
    }
    const link = getConnection();
    if (!link) { if (explicit) set('tree-status', 'Sign in to a tree in TreeController'); return; }
    const currentRun = run;
    const lease = token();
    let finish;
    const attempt = { link, lease, run:currentRun, finished:new Promise(resolve => { finish=resolve; }) };
    connecting = attempt;
    set('tree-status', `Connecting to ${link.name}…`);
    let joined = false;
    try {
      await departure;
      if (currentRun !== run || !working) return;
      await link.command({ command:'join', token:lease });
      joined = true;
      if (currentRun !== run || !working) return;
      const payload = desired;
      if (payload) await link.command({ ...payload, token:lease });
      if (currentRun !== run || !working) return;
      connection = attempt;
      sent = JSON.stringify(payload);
      link.playing();
      set('tree-status', `LEDs synced · ${link.name}`);
      syncTree();
    } catch (error) {
      if (currentRun === run) {
        blockedRun = run;
        const reason = error.status === 409 ? 'Tree is in use' : [400,404].includes(error.status) ? 'Tree needs the park update' : 'Tree unavailable';
        set('tree-status', `Playing locally · ${reason}`);
      }
    } finally {
      if (joined && connection !== attempt) {
        await link.command({ command:'leave', token:lease }).catch(() => {});
        restore?.();
      }
      if (connecting === attempt) connecting = null;
      finish();
    }
  }

  function syncTree(force=false) {
    const active = connection;
    if (!active || sending || !desired) return;
    const message = JSON.stringify(desired);
    if (!force && sent === message && heartbeat) return;
    clearTimeout(heartbeat);
    inFlight = message;
    sending = active.link.command({ ...desired, token:active.lease });
    sending.then(() => { if (active === connection) sent = message; }).catch(() => {
      if (active !== connection) return;
      releaseTree();
      set('tree-status', 'Playing locally · Tree link interrupted');
    }).finally(() => {
      sending = null;
      inFlight = undefined;
      if (!connection) return;
      heartbeat = setTimeout(() => syncTree(true), 2200);
      if (active !== connection || sent !== JSON.stringify(desired)) syncTree();
    });
  }

  function releaseTree(flush=false) {
    const active = connection;
    connection = null;
    clearTimeout(heartbeat);
    heartbeat = 0;
    const terminal = flush && desired && ![sent, inFlight].includes(JSON.stringify(desired)) ? desired : null;
    sent = undefined;
    if (active) {
      const queued = (sending || Promise.resolve()).catch(() => {});
      departure = queued.then(async () => {
        if (terminal) {
          await active.link.command({ ...terminal, token:active.lease }).catch(() => {});
          await new Promise(resolve => setTimeout(resolve,650));
        }
        await active.link.command({ command:'leave', token:active.lease }).catch(() => {});
        await restore?.();
      });
    }
    set('tree-status', 'Playable without a tree');
  }

  async function loadArchive() {
    if (!archivePromise) {
      archivePromise = Promise.all([catalog(), fetch(parkMedia('', 'paleo-credits', 'json')).then(result => result.json()).catch(() => ({}))]);
    }
    set('record-count', 'Reading the field records…');
    try { [atlas, credits] = await archivePromise; if (screen === 'archive') renderArchive(); }
    catch { archivePromise = null; set('record-count', 'Records are unavailable. Reopen the archive to retry.'); }
  }

  function renderArchive() {
    if (!atlas) return;
    const search = $('search').value.trim().toLowerCase();
    const specimens = atlas.species.filter(row => row.slice(1,3).some(value => value.toLowerCase().includes(search)))
      .sort((a,b) => Number(records.has(b[0])) - Number(records.has(a[0])) || a[1].localeCompare(b[1]));
    if (!specimens.some(row => row[0] === recordKey)) recordKey = specimens[0]?.[0];
    set('record-count', `${records.size} of ${atlas.species.length} records discovered${specimens.length ? '' : ' · No matches'}`);
    $('records').replaceChildren(...specimens.map(row => {
      const select = button(row[1], () => {
        recordKey = row[0];
        for (const item of $('records').children) item.setAttribute('aria-pressed', String(item === select));
        renderRecord(row);
      }, records.has(row[0]) ? 'Available' : 'Locked');
      select.setAttribute('aria-pressed', String(recordKey === row[0]));
      return select;
    }));
    renderRecord(specimens.find(row => row[0] === recordKey));
  }

  function renderRecord(row) {
    if (playingRecord && playingRecord !== row?.[0]) { audio.stop(); playingRecord = undefined; }
    $('record').hidden = !row;
    if (!row) return;
    const [key, name, scientific, group, period, diet, habitat, , index] = row;
    const available = records.has(key), credit = credits[key];
    const file = $('portrait');
    file.hidden = !available;
    file.alt = available ? `Paleoart reconstruction of ${name}` : '';
    if (available) {
      const url = parkMedia('paleo', key, 'webp');
      if (file.src !== url) file.src = url;
    } else file.removeAttribute('src');
    $('record').toggleAttribute('data-locked', !available);
    set('record-number', `INGEN FIELD RECORD ${String(index).padStart(2,'0')}`);
    set('record-name', name);
    const identification = scientific.toLowerCase() === name.toLowerCase() ? group : scientific;
    set('scientific', available ? identification : 'Research pending');
    $('record-locked').hidden = available;
    const unlockedBy = shifts.find(shift => shift.sightings.includes(key));
    set('record-locked', key === 'raptor' ? 'Successfully respond to a call in Raptor Holding to open this record.' : `Complete ${unlockedBy?.title || 'a park shift'} to open this record.`);
    $('vocal').hidden = !available;
    $('vocal').disabled = playingRecord === key;
    set('vocal', playingRecord === key ? 'Playing vocalization…' : '▶ Play vocalization');
    $('vocal').onclick = async () => {
      if (!settings.audio) sound(true);
      audio.unlock();
      playingRecord = key;
      $('vocal').disabled = true;
      set('vocal', 'Playing vocalization…');
      const played = await audio.cue(key, .88, 0, { wait:true });
      if (playingRecord === key) playingRecord = undefined;
      if (recordKey === key) {
        $('vocal').disabled = false;
        set('vocal', played ? '▶ Replay vocalization' : '▶ Try vocalization again');
      }
    };
    facts($('facts'), available ? [['Group',group], ['Period',period], ['Diet',diet], ['Park habitat',habitat]] : []);
    set('note', available ? row[16] : '');
    $('credit').hidden = !available || !credit;
    if (available && credit) {
      $('credit').href = credit.source;
      set('credit', `Artwork · ${credit.artist} · ${credit.license}`);
    }
  }

  $('play').onclick = () => { if (settings.audio) audio.theme(); show('briefing'); };
  $('back').onclick = () => { audio.stop(); show(screen === 'debrief' ? 'briefing' : 'home'); };
  $('exit').onclick = () => dialog.close('exit');
  $('sound').onclick = () => sound(!settings.audio);
  $('freeplay').onclick = () => dialog.close('freeplay');
  $('pause').onclick = () => pause(true);
  $('resume').onclick = () => { if (settings.audio) audio.unlock(); pause(false); $('pause').focus({ preventScroll:true }); };
  $('quit').onclick = () => { abandon(); briefingStatus = 'Shift ended. You can start it again from the beginning.'; show('briefing'); };
  $('link').onclick = () => void linkTree(true);
  $('search').oninput = renderArchive;
  for (const name of ['assist', 'reduced']) $(name).onchange = event => { settings[name] = event.target.checked; saveSettings(); };
  $('audio-setting').onchange = event => sound(event.target.checked);
  for (const control of dialog.querySelectorAll('[data-jg-open]')) control.onclick = () => { audio.stop(); show(control.dataset.jgOpen); };
  document.addEventListener('visibilitychange', () => { if (working && document.hidden && screen === 'shift') pause(true); });
  dialog.addEventListener('cancel', event => { if (screen === 'shift' && working && !paused) { event.preventDefault(); pause(true); } });
  dialog.addEventListener('close', () => {
    abandon();
    camera?.hidden();
    if (dialog.returnValue === 'freeplay') void freeplay();
    else exit();
  });

  return function open(event) {
    if (dialog.open) return;
    show('home');
    saveSettings();
    audio.mute(!settings.audio);
    dialog.returnValue = '';
    dialog.showModal();
    $('play').focus({ preventScroll:true });
    if (settings.audio && event?.isTrusted) audio.theme();
  };
}
