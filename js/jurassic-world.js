export const angle = value => Math.atan2(Math.sin(value), Math.cos(value));
export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const clock = () => performance.now() / 1000;
export const parkMedia = (kind, id, extension) => new URL(`../assets/jurassic/${kind ? kind + '/' : ''}${id}.${extension}`, import.meta.url).href;
export const catalog = () => fetch(parkMedia('', 'park', 'json')).then(response => {
  if (!response.ok) throw Error('The park catalog could not load.');
  return response.json();
});
export const parkEffect = { script: 'advent_jurassic', name: 'Jurassic Park', colors: ['226247', 'd9b06d', 'ae2822'], kind: 'spatial', requiresUpdatedPi: true };
export const defaults = { difficulty: 'manager', frequency: .45, aggression: .42, weather: .6, ambience: .62, roar: .65, music: .46, surprise: false, ambientSurprise:false, reduced: true, duration: 'standard' };
const phases = { normal: 'arrival', storm: 'thunder', surge: 'relay', blackout: 'shutdown', backup: 'alarm', approach: 'radio', eyes: 'breath', attack: 'rex', damage: 'metal', recover: 'radio', watch: 'radio', hunt: 'raptor', headlights: 'generator', frill: 'frill', corrupt: 'static', failed: 'failed', quiet: 'click', evacuate: 'helicopter', restored: 'restored' };

// The physical controller owns the live park. This in-browser park keeps the full terminal usable before sign-in.
export function previewPark(data, saved) {
  const start = clock(), habitats = new Map(data.species.map(row => [row[0], row]));
  const state = { session: 'preview-' + start, now: start, started: start, weather: 'clear', main: true, generator: 'standby', priority: 'fences',
    circuits: Object.fromEntries(data.systems.map(([key]) => [key, true])), available: {}, load: 97, paddocks: {}, animals: {},
    beam: { on: false, angle: 0, width: .38 }, settings: { ...defaults, ...saved }, incident: null, tour: null, scene: null, ambient: null,
    events: [], logs: [], found: [], breakers: [], kitchenAlert: false, restricted: 0 };
  let sequence = 0, nextWeather = start + 37, nextRoutine = start + 16, nextEmergency = start + 135, nextAmbient = start + 56;
  for (const key of habitats.keys()) state.paddocks[key] = { fence: true, integrity: 100, lights: false, feeding: 0, escaped: false };
  const log = (message, level = 'info') => { state.logs.push({ message, level, id: ++sequence, time: Date.now() / 1000 }); state.logs.splice(0, Math.max(0, state.logs.length - 65)); };
  const emit = (kind, detail = '', light, pan = 0) => state.events.push({ kind, detail, pan, start: state.now, id: ++sequence, light });
  const weather = key => { state.weather = key; log('Weather advisory · ' + new Map(data.weather).get(key)); if (['thunder', 'cyclone'].includes(key)) emit('thunder', '', 'lightning'); };
  const clear = () => {
    state.main = true; state.generator = 'standby'; state.weather = 'clear';
    for (const key of Object.keys(state.circuits)) state.circuits[key] = true;
    for (const paddock of Object.values(state.paddocks)) Object.assign(paddock, { fence: true, integrity: 100, escaped: false, lights: false });
  };
  const cut = keys => { for (const key of keys) state.circuits[key] = false; };

  function phase(incident, key) {
    incident.phase = key; incident.phaseAt = state.now;
    if (key === 'storm') weather(['dock', 'evac'].includes(incident.key) ? 'cyclone' : 'thunder');
    if (key === 'blackout') { state.main = false; state.generator = 'offline'; cut(['fences']); state.paddocks.rex.fence = false; state.paddocks.rex.escaped = true; }
    if (key === 'backup' && incident.key !== 'blackout') state.generator = 'online';
    if (key === 'damage') { state.generator = 'offline'; cut(['lighting', 'cameras', 'fences']); }
    if (key === 'headlights') cut(['comms']);
    if (key === 'corrupt') cut(['cameras','comms']);
    if (key === 'recover' && incident.key === 'generator') state.breakers = ['A','B','C'].sort(() => Math.random() - .5);
    if (key === 'hunt' && incident.key === 'raptors') state.paddocks.raptor.escaped = true;
    if (key === 'approach' || key === 'hunt') incident.nextFoot = state.now + 1;
    emit(phases[key], key);
    log(key === 'recover' ? 'Recovery controls released to operator.' : key.replace(/^./, initial => initial.toUpperCase()) + ' · ' + data.incidents[incident.key][1], key === 'normal' ? 'info' : 'warn');
  }

  function startIncident(key) {
    if (state.incident) throw Error('Resolve the active incident or press Emergency stop.');
    const definition = data.incidents[key];
    const scale = { short: .50, standard: 1, extended: 1.35 }[state.settings.duration];
    const timeline = definition[3].map(([offset, name]) => [offset * scale, name]);
    Object.assign(state, { incident: { key, timeline, index: 0, start: state.now, done: [], foot: 0, nextFoot: 0, breakerIndex: 0, attempts: 0 }, ambient: null, tour: null, scene: null, found: [], breakers: [] });
    phase(state.incident, timeline[0][1]);
    nextEmergency = state.now + 130;
  }

  function startTour(key) {
    if (state.incident) throw Error('Tour dispatch is suspended during the incident.');
    Object.assign(state, { ambient: null, scene: null, tour: { mode: key, stop: -1, at: state.now, next: state.now, finished: false, interrupt: key === 'live' && Math.random() < .63 } });
    nextTour();
  }

  function nextTour() {
    const tour = state.tour;
    if (!tour || tour.finished) return;
    if (tour.stop + 1 === data.tour.length) {
      tour.finished = true;
      emit('restored', 'Explorer docked');
      state.scene = { kind: 'ambient', key: 'sunset', start: state.now, until: state.now + 24 };
      return;
    }
    tour.stop++; tour.at = state.now; tour.next = state.now + 12;
    const [key, title, line] = data.tour[tour.stop];
    if (tour.stop === 5 && tour.interrupt) { startIncident('rex'); log('Explorer 04 stalled outside Paddock 08.', 'alert'); return; }
    log('Explorer 04 · ' + title);
    emit(tour.stop === 0 ? 'arrival' : tour.stop === 5 ? 'gate' : tour.stop === 6 ? 'restored' : key, line);
  }

  function objective(key) {
    const incident = state.incident;
    if (!incident || !data.incidents[incident.key][4].includes(key) || !['recover','hunt','evacuate'].includes(incident.phase)) throw Error('Wait for the recovery controls to come online.');
    const done = incident.done;
    if (done.includes(key)) return;
    const dependency = { rexgate:'fences', reboot:'terminate', route:'helipad' }[key];
    if (dependency && !done.includes(dependency)) throw Error(data.objectives[dependency] + ' first.');
    if (['fences','cameras'].includes(key) && data.incidents[incident.key][4].includes('generator') && !done.includes('generator')) throw Error('Start emergency power first.');
    if (key === 'generator' && incident.key === 'generator' && !done.includes('breakers')) { emit('failed', String(++incident.attempts), 'failed'); throw Error('Reset the three breakers in order first.'); }
    if (key.startsWith('raptor') && !state.found.includes(key)) throw Error('Locate that raptor with the flashlight first.');
    if (key.startsWith('kitchen') && (state.kitchenAlert || state.beam.on)) throw Error('Switch off the flashlight and wait for a quiet interval.');
    if (key === 'generator') state.generator = 'online';
    if (key in state.circuits) state.circuits[key] = true;
    done.push(key); emit(key === 'generator' ? 'generator' : 'relay', key, key === 'fences' ? 'fence' : 'reroute');
    log('Recovery confirmed · ' + data.objectives[key]);
    if (data.incidents[incident.key][4].every(task => done.includes(task))) {
      clear(); phase(incident, 'restored'); nextWeather = state.now + 52; nextEmergency = state.now + 148;
    }
  }

  function tick() {
    const previous = state.now;
    state.now = clock();
    const time = state.now;
    const incident = state.incident;
    if(state.ambient && time>=nextAmbient){nextAmbient=time+Math.random()*52+38;if(state.settings.ambientSurprise && state.settings.difficulty!=='tourist')emit('distant','Optional ambient encounter','ambient-encounter',.63);}
    if (incident) {
      if (incident.phase === 'restored') {
        if (time - incident.phaseAt > 12) state.incident = null;
      } else {
        while (incident.timeline[incident.index + 1]?.[0] <= time - incident.start) phase(incident, incident.timeline[++incident.index][1]);
        if (['approach', 'hunt'].includes(incident.phase) && time >= incident.nextFoot) {
          incident.nextFoot = time + 2.7 + Math.random() * 1.1;
          emit(incident.phase === 'approach' ? 'footstep' : 'click', String(++incident.foot), 'footstep', .36 * Math.sin(time));
        }
      }
    } else if (state.tour && !state.tour.finished && time >= state.tour.next) nextTour();
    else if (!state.ambient && !state.tour) {
      if (time >= nextWeather) { weather(data.weather[(data.weather.findIndex(([key]) => key === state.weather) + 1) % data.weather.length][0]); nextWeather = time + 36 + Math.random() * 22; }
      if (time >= nextRoutine) {
        const cue = ['brachiosaurus','gallimimus','vehicle','distant'][Math.floor(Math.random()*4)];
        emit(cue,'Routine observation',cue,.48*Math.sin(time)); log('Routine observation · ' + cue); nextRoutine = time + 17 + Math.random() * 13;
      }
      if (time >= nextEmergency && state.settings.difficulty !== 'tourist') {
        nextEmergency=time+68;
        if (state.settings.surprise && state.settings.difficulty !== 'manager') startIncident(['rex','raptors','dock','sabotage','generator','kitchen','evac'][Math.floor(Math.random()*7)]);
        else { state.circuits.lighting = false; emit('relay','Voltage fluctuation','surge'); log('Paddock lighting overload. Reset the breaker.','warn'); }
      }
    }
    [...habitats].forEach(([key, row], index) => {
      const p=state.paddocks[key], position=angle(index*.79+(time-start)*(p.escaped ? .28 : .10));
      state.animals[key] = { angle: position, height: key === 'rex' ? .63 : .38 + .19*Math.sin(index), x: row[13] + 3*Math.sin(position), y: row[14] + 2*Math.cos(position), behavior: p.escaped ? 'Hunting' : time < p.feeding ? 'Grazing' : row[7] };
    });
    if (incident?.key === 'raptors') for (let index = 0; index < 3; index++) {
      const key = 'raptor' + (index + 1), old = state.animals[key];
      const position = angle((old?.angle ?? (index-1)*2) + (time-previous)*(.14+index*.045)*(index===1?-1:1)*(old?.retreat>time?4:1));
      const contact = ['hunt','recover'].includes(incident.phase) && state.beam.on && Math.abs(angle(position-state.beam.angle)) < state.beam.width * .80 && !state.found.includes(key);
      if (contact) { state.found.push(key); emit('raptor','Visual contact','eyes',Math.sin(position)); log('Visual contact · Raptor ' + (index+1),'warn'); }
      state.animals[key] = { angle:position, height:.36+index*.13, reveal:contact?time+2.3:old?.reveal, retreat:contact?time+4:old?.retreat };
    }
    state.kitchenAlert = incident?.key === 'kitchen' && (time - incident.start)%9 < 3.1;
    state.available = Object.fromEntries(Object.entries(state.circuits).map(([key,on]) => [key,on && (state.main || state.generator==='online' && [state.priority,'cameras','comms','sensors'].includes(key))]));
    state.load = data.systems.reduce((sum,[key,,load]) => sum + (state.available[key]?load:0),0);
    state.events = state.events.filter(event => time - event.start < 18).slice(-45);
    if (state.scene?.until && time > state.scene.until) state.scene = null;
    return state;
  }

  function command(action, values={}) {
    tick();
    const key=values.key;
    const enclosure=state.paddocks[key];
    if (action==='settings') Object.assign(state.settings,values.values);
    else if (action==='weather') { weather(key); nextWeather=state.now+54; }
    else if (action==='incident') startIncident(key);
    else if (action==='objective') objective(key);
    else if (action==='breaker') {
      const incident=state.incident;
      if (incident?.key!=='generator' || incident.phase!=='recover') throw Error('Auxiliary controls are unavailable.');
      if (incident.done.includes('breakers')) return state;
      if (state.breakers[incident.breakerIndex]===key) {
        if (++incident.breakerIndex===3) { incident.done.push('breakers'); log('Auxiliary breakers reset.'); }
        emit('relay',key,'reroute');
      } else { incident.breakerIndex=0; emit('failed',key,'failed'); log('Incorrect sequence. Start at the first breaker.','alert'); }
    } else if (action==='stop') { clear(); Object.assign(state,{incident:null,tour:null,scene:null,ambient:'nublar',events:[],found:[]}); state.beam.on=false;state.settings.ambientSurprise=false;log('Emergency stop · park returned to calm display.'); }
    else if (action==='feed') { enclosure.feeding=state.now+14; emit('jungle',key,'feeding'); }
    else if (action==='flood') { enclosure.lights=!enclosure.lights; emit('relay',key,'flood'); }
    else if (action==='fence') { enclosure.fence=!enclosure.fence; enclosure.integrity=enclosure.fence?100:28; if (!enclosure.fence) nextEmergency=Math.min(nextEmergency,state.now+15); emit('relay',key,'fence'); }
    else if (action==='secure') { if(state.incident || !enclosure.fence || !state.available.fences)throw Error('Use an armed fence or the active incident checklist.');enclosure.escaped=false;emit('gate',key,'gate'); }
    else if (['locate','diagnostic'].includes(action)) emit('scan',key,action);
    else if (action==='circuit') {state.circuits[key]=!state.circuits[key];emit('relay',key,'surge');}
    else if (action==='reset') {state.circuits[key]=true;emit('relay',key,'reroute');}
    else if (action==='priority') {state.priority=key;emit('relay',key,'reroute');}
    else if (action==='power') {state.main=!state.main;emit(state.main?'restored':'shutdown',key,state.main?'restore':null);}
    else if (action==='generator') {
      if (state.incident && data.incidents[state.incident.key][4].includes('generator')) objective('generator');
      else {state.generator=state.generator==='online'?'standby':'online';emit('generator',state.generator,'generator');}
    } else if (action==='reboot') {
      if (state.incident?.key==='sabotage') objective('reboot');
      else {for (const id of Object.keys(state.circuits))state.circuits[id]=true;emit('restored','','restore');}
    } else if (action==='beam') state.beam={on:values.on,angle:values.angle,width:values.width};
    else if (['encounter','specimen','facility','ambient','tour'].includes(action)) {
      if (state.incident) throw Error('Complete the incident or press Emergency stop first.');
      if (action==='tour') startTour(key);
      else if (action==='ambient') {Object.assign(state,{ambient:key,scene:null,tour:null});nextAmbient=state.now+52;}
      else {
        const facility=data.facilities.find(row=>row[0]===key);
        Object.assign(state,{ambient:null,tour:null,scene:{kind:facility?'ambient':action,key:facility?.[5]||key,start:state.now,until:action==='specimen'?null:state.now+(facility?25:14)}});
        emit(facility?.[6]||key,key);
      }
    } else if (action==='tour_next') nextTour();
    else if (action==='operations') Object.assign(state,{ambient:null,scene:null,tour:null});
    else if (action==='restricted' || action==='secret') {
      if (action==='restricted' && ++state.restricted<3) { log('Restricted InGen file · Access denied','warn'); return state; }
      const id=action==='restricted'?'denied':key;
      if (!state.incident) state.scene={kind:'secret',key:id,start:state.now,until:state.now+16};
      emit({denied:'denied',clever:'raptor',mirror:'footstep',ruled:'rex',festive:'bells',expense:'expense'}[id]||'restored',id);
    }
    return tick();
  }

  log('Island uplink established. Operator clearance 5.');
  log('Animal census complete. Perimeter armed.');
  tick();
  return { command, tick };
}
