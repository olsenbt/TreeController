import { getStored, setStored } from './storage.js';
import { initTreePreview } from './tree-preview.js';
import { catalog, clock, clamp, angle, defaults, parkEffect, parkMedia, previewPark } from './jurassic-world.js';
import { islandPainter, treeScene } from './jurassic-visuals.js';
import { jurassicAudio } from './jurassic-audio.js';

const title = text => text.replace(/_/g,' ').replace(/^./,first=>first.toUpperCase());
const keys = panel => Array.from(panel.querySelectorAll('[data-jp-key]'));
const stamp = time => new Date(time*1000).toLocaleTimeString([], { hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false });
const pad = value => String(value).padStart(2,'0');
const phaseNames = { normal:'Normal operations',watch:'Monitoring perimeter',storm:'Storm approaching',surge:'Electrical instability',blackout:'Total power failure',backup:'Emergency power',approach:'Something is approaching',eyes:'Motion detected',attack:'Animal at the perimeter',damage:'Critical system failure',recover:'Restore the park',hunt:'Animals in motion',headlights:'East Dock signal lost',frill:'Animal at the dock',corrupt:'System integrity compromised',failed:'Generator start failure',quiet:'Quiet zone',evacuate:'Inbound helicopter',restored:'Park restored' };
const weatherText = {clear:'Visibility unrestricted',overcast:'Cloud cover building offshore',rain:'Rainfall over the central valley',thunder:'Lightning and electrical instability',cyclone:'Severe winds crossing Isla Nublar',night:'Night-vision feed available'};
const liveFeeds = ['brachiosaurus','triceratops','rex','raptor'];

function element(tag,className,text) {
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text!=null)node.textContent=text;
  return node;
}

function control(text,command,key,className) {
  const button=element('button',className,text);button.type='button';
  if(command)button.dataset.jpCommand=command;
  if(key!=null)button.dataset.jpKey=key;
  return button;
}

function facts(container,entries) {
  container.replaceChildren(...entries.map(([label,value])=>{
    const group=element('div');group.append(element('dt','',label),element('dd','',value));return group;
  }));
}

function storedSettings() {
  try { return { ...defaults, ...JSON.parse(getStored('jurassic-settings') || '{}') }; }
  catch { return { ...defaults }; }
}

function timer() { return Uint8Array.from(crypto.getRandomValues(new Uint8Array(16)),item=>item).reduce((str,item)=>str+item.toString(16).padStart(2,'0'),''); }

export function makeJurassic(dialog, getConnection, leave, recoverPlayback) {
  const $=id=>dialog.querySelector('#jp-'+id);
  const view=initTreePreview($('tree'));
  const audio=jurassicAudio();
  const cameras = new Map();
  let cameraModule;
  const moving=matchMedia('(prefers-reduced-motion: reduce)');
  const panelKeys=[...dialog.querySelectorAll('[data-jp-panel]')].map(panel=>panel.dataset.jpPanel);
  const saved=storedSettings();
  let data, loaded, local, map, state, selected='visitor', specimen='rex', cameraId='rex', panel='map';
  let current, token, generation=0, connecting=false, connectionStatus='', frameLive=false, queue=Promise.resolve(), pending=0, pendingBeam=0;
  let heartbeat, frames, beamTimer, task, roomLink, lastDraw=0, footstep=0, lastIncident, muted=getStored('jurassic-sound')==='off';
  let beam={on:false,angle:0,width:.38}, sensorActive=false, sensorOrigin, lastSensor=0;
  let modeByUser=false, reconnectCountdown=0, latestMessage;
  const slots=new Map(), logVersion=new Map();
  const alarmEnabled = () => !muted;
  const setText=(id,text)=>{const node=$(id);if(node.textContent!==text)node.textContent=text;};

  function notify(message='', type='info') {
    latestMessage={message,type,time:clock()};
    setText('notice',message);
    $('notice').dataset.level=type;
  }

  function changePanel(target, direct=true) {
    if (!panelKeys.includes(target))return;
    if (direct) modeByUser=true;
    panel=target;
    for(const [id, camera] of cameras) if ((id === 'camera' ? 'security' : 'incident') !== panel) camera.hidden();
    for(const region of dialog.querySelectorAll('[data-jp-panel]'))region.hidden=region.dataset.jpPanel!==panel;
    for(const button of dialog.querySelectorAll('.jp-tabs [data-jp-tab]')){
      if(button.dataset.jpTab===panel){button.setAttribute('aria-current','page');if(direct && (button.offsetLeft<button.parentNode.scrollLeft || button.offsetLeft+button.offsetWidth>button.parentNode.scrollLeft+button.parentNode.clientWidth))button.parentNode.scrollLeft=button.offsetLeft-10;}
      else button.removeAttribute('aria-current');
    }
    $('viewport').scrollTop=0;
    if(state)render(true);
    if(panel==='security' && !frameLive) view.setFrame(undefined);
    if(panel!=='security' && beam.on) {beam.on=false;changeBeam(true);}
  }

  function options(root,items) { for(const [value,label] of items)root.add(new Option(label,value)); }

  function build() {
    map=islandPainter($('map'),data);
    options($('map-select'),[...data.facilities.map(([key,name])=>[key,name]),...data.species.map(([key,name])=>[key,name])]);
    options($('camera-feed'),data.species.filter(row=>liveFeeds.includes(row[0])).map(row=>[row[0],`CAM ${pad(row[8])} · ${row[1]}`]));
    $('camera-feed').value=cameraId;
    options($('weather-control'),data.weather);
    options($('priority'),data.systems);
    for(const row of [...data.species,...data.facilities]) {
      const dino=row.length>8;
      const [key,label]=row;
      const marker=control(dino?pad(row[8]):key==='visitor'?'+':'',null,key,'jp-'+(dino?'paddock':'facility'));
      const x=dino?row[13]:row[2],y=dino?row[14]:row[3];
      marker.style.left=x+'%';marker.style.top=y+'%';marker.title=label;marker.setAttribute('aria-label',label);marker.dataset.jpLocation=key;
      $('map-markers').append(marker);
    }
    for(const [key,label] of [['main','Main power'],['fences','Perimeter fences'],['sensors','Motion sensors'],['visitor','Visitor Center'],['tour','Tour vehicles'],['comms','Communications']]) {
      const value=element('dd');$('systems').append(element('dt','',label),value);slots.set(key,value);
    }
    for(const [key,label,load] of data.systems){
      const row=element('div','jp-circuit');row.dataset.circuit=key;
      const name=element('div');name.append(element('strong','',label),element('small','',`${load} kW · ONLINE`));
      row.append(name,control('Isolate','circuit',key),control('Reset','reset',key));$('circuits').append(row);
    }
    data.tour.forEach(([,name],index)=>{const row=element('li');row.append(element('strong','',name),element('span','',pad(index+1)));$('tour-route').append(row);});
    for(const [key,[code,name,description]] of Object.entries(data.incidents)){
      const card=control('', 'incident',key);card.append(element('span','',`INCIDENT ${code}`),element('strong','',name),element('span','',description));$('incidents').append(card);
    }
    for(const [key,name,description,start,end] of data.ambient){
      const card=control('','ambient',key),swatch=element('i','jp-swatch');swatch.style.setProperty('--swatch-start','#'+start);swatch.style.setProperty('--swatch-end','#'+end);
      card.append(swatch,element('strong','',name),element('span','',description));$('displays').append(card);
    }
    $('secrets').append(control('Access embargoed file','restricted'));
    for(const [id,name,description] of data.secrets){const card=control(name,'secret',id);card.title=description;$('secrets').append(card);}
    const configuration=element('div','jp-operator-fields');$('settings').append(configuration);
    for(const [key,label,list] of [['difficulty','Difficulty',data.difficulty],['duration','Crisis duration',[['short','Short'],['standard','Standard'],['extended','Extended']]]]) {
      const selector=element('select');selector.dataset.setting=key;options(selector,list);const field=element('label','',label);field.append(selector);configuration.append(field);
    }
    for(const [key,label] of [['frequency','Incident frequency'],['aggression','Dinosaur aggression'],['weather','Weather intensity']])slider(configuration,key,label);
    for(const [key,label] of [['surprise','Surprise incidents during operations'],['ambientSurprise','Allow encounters during ambient display'],['reduced','Reduced flashes']]){
      const check=element('input');check.type='checkbox';check.dataset.setting=key;const field=element('label','',label);field.append(check);configuration.append(field);
    }
    for(const [key,label] of [['ambience','Atmospheric sound'],['roar','Dinosaur vocalizations'],['music','Score volume']])slider($('volume'),key,label);
    speciesList();
    chooseCamera('rex');
  }

  function slider(root,key,label) {
    const field=element('label','jp-slider',label), range=element('input'), result=element('output');
    range.type='range';range.min=0;range.max=100;range.dataset.setting=key;
    field.append(range,result);root.append(field);
  }

  function speciesList() {
    const search=$('search').value.trim().toLowerCase();
    const matches=data.species.filter(row=>[...row.slice(0,4),pad(row[8])].some(value=>value.toLowerCase().includes(search)));
    const options=matches.map(row=>{
      const button=control('',null,row[0]);button.dataset.specimen=row[0];
      button.append(element('span','',pad(row[8])),element('strong','',row[1]));button.setAttribute('aria-pressed',String(specimen===row[0]));return button;
    });
    $('specimen-list').replaceChildren(...(options.length?options:[element('p','jp-advisory','No specimens found.')]));
  }

  function selectLocation(key, reveal=false) {
    selected=key;$('map-select').value=key;
    updateLocation(true);
    if(reveal && matchMedia('(max-width:760px)').matches)$('location-title').scrollIntoView({ block:'nearest',behavior:moving.matches?'instant':'smooth' });
  }

  let locationSignature, profileSignature;
  function updateLocation(force=false) {
    const species=data.species.find(row=>row[0]===selected),facility=data.facilities.find(row=>row[0]===selected);
    const zone=state.paddocks[selected], animal=state.animals[selected];
    const voltage=zone?.fence && state.available.fences;
    const quadrant=animal?.angle>0?'Northeast':'Northwest';
    const name=species?.[1]||facility?.[1];
    const signature=JSON.stringify([selected,zone,animal?.behavior,quadrant,voltage,state.available.sensors,state.available.cameras,state.now<(zone?.feeding||0)]);
    if(!force && signature===locationSignature)return;
    locationSignature=signature;
    setText('location-title',name);setText('location-tag',species?`PADDOCK ${pad(species[8])}`:'FACILITY');
    for(const marker of $('map-markers').children){
      const key=marker.dataset.jpLocation;marker.setAttribute('aria-pressed',String(key===selected));
      marker.toggleAttribute('data-alert',Boolean(state.paddocks[key]?.escaped || state.paddocks[key] && !state.paddocks[key].fence));
    }
    if(species){
      const details=element('dl','jp-facts');
      facts(details,[['Population',species[12]],['Position',quadrant],['Behavior',animal?.behavior||species[8]],['Security',species[11]],['Fence voltage',voltage?'10,000 V':'0 V'],['Integrity',zone.integrity+'%'],['Motion',state.available.sensors?'Active':'Offline'],['Cameras',state.available.cameras?'Online':'Battery only'],['Feeding',state.now<zone.feeding?'In progress':'Scheduled'],['Containment',zone.escaped?'Breached':voltage?'Secure':'At risk']]);
      const actions=element('div','jp-commandbar');
      if(liveFeeds.includes(selected))actions.append(control('View camera','camera',selected));
      actions.append(control('Locate animal','locate',selected),control('Run diagnostic','diagnostic',selected),control(zone.lights?'Floodlights off':'Floodlights on','flood',selected),control('Feed animal','feed',selected),control('Encounter','encounter',selected),control(zone.fence?'Disarm fence':'Arm fence','fence',selected),control('Specimen file','archive',selected));
      if(zone.escaped)actions.append(control('Secure animal','secure',selected));
      $('location').replaceChildren(details,actions);
    }else if(facility){
      const actions=element('div','jp-commandbar');actions.append(control('Facility ambience','facility',selected));
      if(['main','generator','shed'].includes(selected))actions.append(control('Open power grid','tab','power'));
      if(selected==='garage')actions.append(control('Tour dispatch','tab','tour'));
      if(selected==='embryo')actions.append(control('Open restricted file','restricted'));
      $('location').replaceChildren(element('p','',facility[4]),actions);
    }
  }

  const scaleImage = new Image();
  function humanScale() {
    if(!scaleImage.naturalWidth || !data)return;
    const art=$('dino'), row=data.species.find(entry=>entry[0]===specimen);
    const pixels=Math.min(art.clientHeight,art.clientWidth*scaleImage.naturalHeight/scaleImage.naturalWidth);
    $('scale-person').style.setProperty('--person-height',Math.max(9,Math.min(art.clientHeight,pixels*1.75/row[10]))+'px');
  }
  scaleImage.onload=humanScale;
  new ResizeObserver(humanScale).observe($('dino'));

  function profile(force=false) {
    const row=data.species.find(entry=>entry[0]===specimen);
    const [key,name,scientific,group,period,diet,habitat,behavior,index,length,,security,population,,,,notes]=row;
    const zone=state.paddocks[key];
    const signature=[specimen,zone.escaped,zone.fence,state.available.fences,state.animals[key]?.behavior].join(':');
    if(!force && signature===profileSignature)return;
    profileSignature=signature;
    setText('specimen-number',`SPECIMEN SCAN / INGEN ${pad(index)}${key==='rex'?' · TR-001 / REXY':''}`);
    setText('specimen-name',name);setText('specimen-scientific',scientific);
    setText('scale-text',`${length} m ${key==='pteranodon'?'WINGSPAN':'LENGTH'}  /  HUMAN 1.75 m`);
    setText('specimen-notes','Containment advisory · '+notes);
    $('dino').src=parkMedia('paleo',key,'webp');
    $('dino').alt=`Paleoart reconstruction of ${name}`;
    scaleImage.src=$('dino').src;
    facts($('specimen-facts'),[['Classification',group],['Diet',diet],['Period',period],['Habitat',habitat],['Behavior',state.animals[key]?.behavior||behavior],['Security',security],['Paddock',pad(index)],['Population',population],['Containment',zone.escaped?'Breached':zone.fence && state.available.fences?'Secure':'At risk']]);
  }

  function chooseCamera(key) {
    if(!liveFeeds.includes(key))return;
    const index=data.species.find(row=>row[0]===key)?.[8]??(data.facilities.findIndex(row=>row[0]===key)+15);
    cameraId=key;$('camera-feed').value=key;
    setText('camera-watermark',`CAM ${pad(index)} / ${(data.species.find(row=>row[0]===key)?.[1]||data.facilities.find(row=>row[0]===key)?.[1]||'PERIMETER').toUpperCase()}`);
  }

  function showLogs(root,limit) {
    const version=state.session+':'+state.logs.at(-1)?.id;
    if(logVersion.get(root)===version)return;
    logVersion.set(root,version);
    root.replaceChildren(...state.logs.slice(-limit).reverse().map(entry=>{
      const row=element('li');row.dataset.level=entry.level;
      row.append(element('time','',stamp(entry.time)),element('span','',entry.message));return row;
    }));
  }

  function recovery(root,incident) {
    const previous=root.dataset.tasks;
    const tasks=incident?data.incidents[incident.key][4]:[];
    const signature=[incident?.key,incident?.phase,...incident?.done||[],...state.found,state.kitchenAlert,beam.on].join(':');
    if(previous===signature)return;
    root.dataset.tasks=signature;
    root.replaceChildren(...tasks.map(key=>{
      const row=element('div','jp-objective');const done=incident.done.includes(key);
      row.toggleAttribute('data-done',done);
      const button=control(done?'Restored':key.startsWith('raptor')&&!state.found.includes(key)?'Awaiting scan':key==='breakers'?'Set order':'Execute','objective',key);
      button.disabled=done || key==='breakers' || !['recover','hunt','evacuate'].includes(incident.phase) || key.startsWith('raptor')&&!state.found.includes(key) || key.startsWith('kitchen')&&(state.kitchenAlert||beam.on);
      row.append(element('span','',data.objectives[key]),button);return row;
    }));
  }

  function crash() {
    const incident=state.incident;
    $('crisis').hidden=!incident;$('incident-library').hidden=Boolean(incident);
    if(!incident){recovery($('power-objectives'));return;}
    const [code,name,description]=data.incidents[incident.key];
    setText('incident-code',`INGEN / INCIDENT ${code}`);setText('incident-name',name);
    setText('incident-description',description);setText('incident-phase',(phaseNames[incident.phase]||'Stand by').toUpperCase());
    setText('crisis-camera-label',['kitchen','raptors'].includes(incident.key)?'CAM 09 / RAPTOR HOLDING':'CAM 08 / REX PERIMETER');
    $('water').hidden=!['rex','blackout'].includes(incident.key);
    recovery($('objectives'),incident);recovery($('power-objectives'),incident);
    const layout=incident.key==='generator' && incident.phase==='recover' ? state.breakers.join('') + ':' + incident.breakerIndex : '';
    if($('breakers').dataset.layout!==layout){
      $('breakers').dataset.layout=layout;$('breakers').replaceChildren();
      if(layout){const row=element('div','jp-commandbar');for(const tag of ['A','B','C'])row.append(control('Breaker '+tag,'breaker',tag));
        $('breakers').append(element('p','jp-advisory',`Auxiliary order ${state.breakers.join(' → ')} · ${incident.breakerIndex}/3 reset`),row);}
    }
  }

  function render(force=false) {
    const incident=state.incident, alert=incident && !['normal','watch','restored'].includes(incident.phase);
    dialog.toggleAttribute('data-crisis',Boolean(alert));
    dialog.toggleAttribute('data-reduced',state.settings.reduced);
    const breach=Object.values(state.paddocks).some(zone=>zone.escaped);
    setText('condition', alert ? `${phaseNames[incident.phase].toUpperCase()}` : breach ? 'CONTAINMENT BREACH' : state.ambient ? 'AMBIENT DISPLAY ACTIVE' : state.main ? 'ALL ANIMALS CONTAINED' : 'AUXILIARY OPERATION');
    if(latestMessage && clock()-latestMessage.time>6)notify();
    const newIncident=incident && `${incident.key}:${incident.start}`;
    if(newIncident!==lastIncident){lastIncident=newIncident;modeByUser=false;}
    if(alert && !modeByUser && !['incident','security','power'].includes(panel) && ['blackout','hunt','headlights','corrupt','quiet','evacuate','recover'].includes(incident.phase)){
      changePanel('incident',false);notify('Emergency controls available.','alert');return;
    }
    const selectedWeather=new Map(data.weather).get(state.weather);
    setText('weather-name',selectedWeather);setText('weather-info',weatherText[state.weather]);
    if(document.activeElement!==$('weather-control'))$('weather-control').value=state.weather;
    const statuses={main:state.main?'Online':'Offline',fences:state.available.fences?'Armed':'Offline',sensors:state.available.sensors?'Active':'Offline',visitor:breach?'Lockdown':'Secure',tour:state.tour && !state.tour.finished?'En route':'Docked',comms:state.available.comms?'Online':'Interrupted'};
    for(const [key,node] of slots){if(node.textContent!==statuses[key])node.textContent=statuses[key];node.toggleAttribute('data-bad',['Offline','Interrupted','Lockdown'].includes(statuses[key]));}
    setText('connection',connectionStatus || (current ? `${current.name.toUpperCase()} · TREE CONNECTED`:'PARK SIMULATION · TREE DISCONNECTED'));
    setText('link',connecting?'Connecting…':current?'Disconnect tree':'Connect tree');$('link').disabled=connecting;
    const connectionColor=Boolean(current);dialog.toggleAttribute('data-connected',connectionColor);
    $('sound').setAttribute('aria-pressed',String(alarmEnabled()));$('sound').setAttribute('aria-label',muted?'Enable park audio':'Mute park audio');
    if(panel==='map'){updateLocation(force);showLogs($('log-short'),4);}
    if(panel==='archive')profile(force);
    if(panel==='logs')showLogs($('log-all'),65);
    if(panel==='power'){
      setText('load',state.load+'%');$('load-bar').value=state.load;
      setText('main',state.main?'Isolate main power':'Restore main power');
      setText('generator-state',state.generator.toUpperCase());setText('generator',state.generator==='online'?'Stop generator':'Start generator');
      if(document.activeElement!==$('priority'))$('priority').value=state.priority;
      for(const row of $('circuits').children){const key=row.dataset.circuit;const load=data.systems.find(item=>item[0]===key)[2];row.querySelector('small').textContent=`${load} kW · ${state.available[key]?'ONLINE':'OFFLINE'}`;row.children[1].textContent=state.circuits[key]?'Isolate':'Enable';}
    }
    if(panel==='security'){
      setText('camera-clock',stamp(Date.now()/1000));
      setText('camera-status',state.available.cameras?'Camera network online. Select a paddock to watch.':'Main network offline. Paddock cameras are on battery power.');
      setText('beam-status',state.found.length?`Raptors located ${state.found.length}/3. Lock gates in Incidents.`:beam.on?'Sweep the spotlight to search the branches.':'Switch on the flashlight to scan the tree.');
    }
    if(panel==='tour'){
      const tour=state.tour, route=tour&&data.tour[tour.stop];
      setText('tour-mode',tour?(tour.finished?'DOCKED':tour.mode==='scenic'?'SCENIC ROUTE':'LIVE OPERATIONS'):'DOCKED');
      setText('tour-stop',tour?.finished?'Returned to Visitor Center':route?.[1]||'Tour dispatch');
      setText('tour-line',route?.[2]||'Choose a route to send the Explorer through Isla Nublar.');
      $('tour-next').hidden=!tour || tour.finished;$('tour-stop-button').hidden=!tour;
      [...$('tour-route').children].forEach((row,index)=>{if(index===tour?.stop)row.setAttribute('aria-current','step');else row.removeAttribute('aria-current');});
    }
    if(panel==='incident' || panel==='power')crash();
    if(panel==='display')for(const item of keys($('displays')))item.setAttribute('aria-pressed',String(item.dataset.jpKey===state.ambient));
    if(panel==='settings')for(const item of dialog.querySelectorAll('[data-setting]')){
      const value=state.settings[item.dataset.setting];
      if(item.type==='checkbox')item.checked=value;
      else if(item.type==='range'){if(document.activeElement!==item)item.value=Math.round(value*100);item.nextElementSibling.textContent=item.value+'%';}
      else if(document.activeElement!==item)item.value=value;
    }
    const pulse=state.events.findLast(event=>event.kind==='footstep');
    if(pulse?.id && pulse.id!==footstep && state.now-pulse.start<1.6){
      footstep=pulse.id;$('water').removeAttribute('data-ripple');requestAnimationFrame(()=>$('water').setAttribute('data-ripple',''));
    }
    if(state.scene?.kind==='secret' && state.scene.key==='denied')revealSecret('denied');
  }

  function drawRadar(time) {
    const canvas=$('radar'), w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w || !h)return;
    const dpr=Math.min(2,devicePixelRatio||1);
    if(canvas.width!==Math.round(w*dpr) || canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const radius=Math.min(w,h)*.35,cx=w*.5,cy=h*.41;
    ctx.strokeStyle='#5e9d874e';
    for(const scale of [1,.66,.33]){ctx.beginPath();ctx.arc(cx,cy,radius*scale,0,Math.PI*2);ctx.stroke();}
    ctx.fillStyle='#254738';ctx.font='9px monospace';ctx.fillText('VIEWER',Math.max(2,cx-17),cy+radius+12);
    if(beam.on){const alpha=beam.angle+Math.PI/2;ctx.fillStyle='#d3e5a735';ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,radius,alpha-beam.width,alpha+beam.width);ctx.closePath();ctx.fill();}
    for(const [key,creature] of Object.entries(state.animals))if(/^raptor\d$/.test(key) && (state.found.includes(key) || creature.reveal>state.now)){
      const a=creature.angle+Math.PI/2;ctx.fillStyle='#f2cc76';ctx.fillRect(cx+Math.cos(a)*radius*.8-2,cy+Math.sin(a)*radius*.8-2,4,4);
    }
    if(!moving.matches){ctx.strokeStyle='#8bd3a78c';ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+Math.sin(time)*radius,cy+Math.cos(time)*radius);ctx.stroke();}
  }

  function showCamera(id, zone, signal) {
    const canvas=$(id);
    if(canvas.parentNode.dataset.zone!==zone)canvas.parentNode.dataset.zone=zone;
    if(!cameraModule)cameraModule=import('./jurassic-camera.js').catch(()=>null);
    if(!cameras.has(id)) {
      cameras.set(id, { hidden(){} });
      void cameraModule.then(module=>{
        if(module)cameras.set(id,module.parkCamera(canvas));
        else canvas.dataset.mode='poster';
      });
    }
    const camera=cameras.get(id);
    const weather={clear:'clear',overcast:'dusk',rain:'storm',thunder:'storm',cyclone:'storm',night:'night'}[state.weather] || 'clear';
    camera.show?.({zone,weather:state.main?weather:'night',signal,reduced:state.settings.reduced || moving.matches});
  }

  function paint(now) {
    task=0;
    if(!dialog.open)return;
    if(state && !document.hidden && now-lastDraw>75){
      lastDraw=now;const time=moving.matches?0:now/1000;
      if(panel==='map')map(state,time);
      if(panel==='security'){showCamera('camera',cameraId, state.paddocks[cameraId].escaped?'critical':state.available.cameras?'normal':'offline');drawRadar(time);}
      if(panel==='incident' && state.incident){
        const {key,phase}=state.incident;
        const zone=['raptors','kitchen'].includes(key)?'raptor':'rex';
        const signal=['attack','hunt'].includes(phase) ? state.settings.reduced ? 'critical' : 'breach' : ['blackout','corrupt'].includes(phase) ? 'offline' : 'normal';
        showCamera('crisis-camera',zone,signal);
      }
    }
    task=requestAnimationFrame(paint);
  }

  function accept(snapshot) {
    state=snapshot;
    if(!beamTimer && !sensorActive && !pendingBeam) beam={...snapshot.beam};
    audio.update(snapshot);
    render();
  }

  function applyLayout(connection) {
    view.setPixelCount(connection.count);
    if(connection.layout)view.setLayout(connection.layout);
  }

  function errorMessage(error) {
    if(error.status===401)return 'Sign in to the selected tree again.';
    if(error.status===404)return 'This tree needs the park controller update.';
    return error.message || 'The tree link was interrupted.';
  }

  async function send(command, payload={}, quiet=false) {
    if(!state || !local || connecting && command!=='stop')return;
    const link=current, run=generation;
    if(link && (command==='sync' && pending || command==='beam' && pendingBeam>1))return;
    const work=async()=>{
      if(run!==generation || !dialog.open || link && link!==current)return;
      try {
        const snapshot=link ? await link.command({ token,command,...payload }) : local.command(command,payload);
        if(run!==generation || !dialog.open)return;
        accept(snapshot);
        if(command!=='sync' && command!=='beam' && !quiet)notify(link?`Confirmed by ${link.name}`:'Applied in preview');
        return snapshot;
      } catch(error){
        if(run!==generation)return;
        if(!quiet || error.status!==400)notify(errorMessage(error),'alert');
        if(link && ![400,403].includes(error.status)) {
          current=null;connectionStatus='TREE LINK LOST · SIMULATION';frameLive=false;view.setFrame(undefined);
          reconnectCountdown=clock()+3;accept(local.tick());
        }
      }
    };
    if(!link)return work();
    pending++;
    if(command==='beam')pendingBeam++;
    const result=queue.then(work,work).finally(()=>{pending--;if(command==='beam')pendingBeam--;});
    queue=result.catch(()=>{});return result;
  }

  async function connect(explicit=false) {
    if(connecting || current || !dialog.open)return;
    const link=getConnection();
    if(!link){if(explicit)notify('Sign in to Olympia or Seattle in TreeController to use the physical LEDs.','warn');return;}
    connecting=true;const run=generation;
    connectionStatus=`CONNECTING TO ${link.name.toUpperCase()}…`;render();
    try {
      const snapshot=await link.command({command:'join',token});
      if(run!==generation || !dialog.open){ void link.command({command:'leave',token}).catch(()=>{});return; }
      current=link;link.playing();applyLayout(link);connectionStatus='';connecting=false;
      accept(snapshot);
      await send('settings',{values:saved},true);
    }catch(error){if(run===generation){connectionStatus='PARK SIMULATION · TREE UNAVAILABLE';if(explicit || error.status!==409)notify(errorMessage(error),'warn');}}
    finally{if(run===generation){connecting=false;if(state)render();}}
  }

  async function disconnect() {
    const link=current;const oldToken=token;
    if(!link)return;
    current=null;reconnectCountdown=0;connectionStatus='';frameLive=false;view.setFrame(undefined);
    if(roomLink){roomLink=null;$('room-panel').hidden=true;$('audio-output').value='personal';audio.route(true);}
    accept(local.tick());
    await queue.catch(()=>{});
    await link.command({command:'leave',token:oldToken}).catch(()=>{});
    recoverPlayback?.();
  }

  function beat() {
    if(!dialog.open || !local)return;
    if(current && !connecting)void send('sync',{},true);
    else if(!connecting){accept(local.tick());if(reconnectCountdown && clock()>reconnectCountdown){reconnectCountdown=0;void connect();}}
    heartbeat=setTimeout(beat,current?420:140);
  }

  async function sampleFrames() {
    if(!dialog.open)return;
    const connection=current;
    if(connection && panel==='security' && !document.hidden){
      try {
        const frame=await connection.frame();
        if(connection===current && dialog.open){frameLive=frame?.length===connection.count*3;if(frameLive)view.setFrame(frame);else view.setFrame(undefined);}
      }catch{frameLive=false;view.setFrame(undefined);}
    }
    setText('tree-feed',frameLive?'LIVE TREE':'SIMULATION');
    if(dialog.open)frames=setTimeout(sampleFrames, current?.name==='Seattle'?390:180);
  }

  function changeBeam(immediate=false) {
    $('beam').setAttribute('aria-pressed',String(beam.on));
    setText('beam',beam.on?'Switch off flashlight':'Switch on flashlight');
    $('angle').value=Math.round(beam.angle*180/Math.PI);$('width').value=Math.round(beam.width*100);
    setText('angle-value',$('angle').value+'°');setText('width-value',$('width').value+'%');
    if(beamTimer)clearTimeout(beamTimer);
    if(immediate){beamTimer=0;void send('beam',{...beam},true);}
    else beamTimer=setTimeout(()=>{beamTimer=0;void send('beam',{...beam},true);},135);
  }

  function phoneOrientation(event) {
    if(panel!=='security' || document.hidden || clock()-lastSensor<.12)return;
    const raw=Number.isFinite(event.gamma)?event.gamma:Number.isFinite(event.beta)?event.beta:null;
    if(raw===null)return;
    sensorOrigin??=raw;
    const next=clamp((raw-sensorOrigin)*.065,-Math.PI,Math.PI);
    if(Math.abs(next-beam.angle)<.045)return;
    lastSensor=clock();beam.angle=next;changeBeam(true);
  }

  function stopSensor() {
    window.removeEventListener('deviceorientation',phoneOrientation);
    sensorActive=false;sensorOrigin=undefined;$('motion').setAttribute('aria-pressed','false');setText('motion','Aim with phone');
  }

  async function sensor() {
    if(sensorActive){stopSensor();return;}
    if(!window.isSecureContext || !window.DeviceOrientationEvent){notify('Phone aiming requires HTTPS. Drag the tree or use the direction slider.','warn');return;}
    try{if(await (DeviceOrientationEvent.requestPermission?.() ?? 'granted')!=='granted')throw Error();}
    catch{notify('Motion access is unavailable. Drag the tree or use the direction slider.','warn');return;}
    if(!dialog.open)return;
    sensorActive=true;lastSensor=0;$('motion').setAttribute('aria-pressed','true');setText('motion','Stop phone aiming');
    beam.on=true;changeBeam(true);window.addEventListener('deviceorientation',phoneOrientation,{ passive:true });
    notify('Hold your phone naturally, then tilt it to aim.');
  }

  function revealSecret(key) {
    const root=$('secret-content');
    if(root.dataset.secret===key && !root.hidden)return;
    root.hidden=false;root.dataset.secret=key;root.toggleAttribute('data-denied',key==='denied');
    const [,name,description]=data.secrets.find(row=>row[0]===key);
    root.replaceChildren(element('h4','',name),element('p','',key==='dna'?'Mr. DNA · InGen’s story starts with fossilized amber and ends with a genetic archive. The double helix carries instructions for building living organisms.':description));
    if(key==='denied')root.prepend(element('div','jp-operator-avatar','▥  ▰  ▥'));
  }

  let nextBeam=0;
  $('tree').addEventListener('pointerdown',event=>{
    if(event.button!==0 || !event.isPrimary)return;
    $('tree').setPointerCapture(event.pointerId);
    nextBeam=event.pointerId;pointBeam(event,true);
  });
  $('tree').addEventListener('pointermove',event=>{if(nextBeam===event.pointerId)pointBeam(event,false);});
  for(const name of ['pointerup','pointercancel'])$('tree').addEventListener(name,event=>{if(nextBeam===event.pointerId){nextBeam=0;changeBeam(true);}});
  function pointBeam(event,immediate){const bounds=$('tree').getBoundingClientRect();beam.on=true;beam.angle=clamp((event.clientX-bounds.left)/bounds.width*2-1,-1,1)*1.46;changeBeam(immediate);}

  dialog.addEventListener('click',async event=>{
    const button=event.target.closest('button');if(!button || !state || button.disabled)return;
    if(button.dataset.jpTab){changePanel(button.dataset.jpTab);void audio.cue('click',.16,0,{length:.17});return;}
    if(button.dataset.jpLocation){selectLocation(button.dataset.jpLocation,true);return;}
    if(button.dataset.specimen){specimen=button.dataset.specimen;for(const item of $('specimen-list').children)item.setAttribute('aria-pressed',String(item===button));profile(true);return;}
    if(button.dataset.jpCamera){chooseCamera(button.dataset.jpCamera);return;}
    const command=button.dataset.jpCommand,key=button.dataset.jpKey;
    if(!command)return;
    if(command==='camera'){chooseCamera(key);changePanel('security');return;}
    if(command==='archive'){specimen=key;speciesList();changePanel('archive');return;}
    if(command==='tab'){changePanel(key);return;}
    if(command==='fence' && state.paddocks[key].fence && !window.confirm('Disarm this simulated fence? The animal may escape.'))return;
    if(command==='incident')changePanel('incident',false);
    if(command==='secret')revealSecret(key);
    const result=await send(command,{key,confirmed:command==='fence'});
    if(result && command==='ambient')notify('Ambient program will remain on the connected tree when you exit.');
  });

  $('map-select').onchange=()=>selectLocation($('map-select').value,true);
  $('search').oninput=speciesList;
  $('camera-feed').onchange=()=>chooseCamera($('camera-feed').value);
  $('scan-jump').onclick=()=>{$('flashlight-panel').scrollIntoView({block:'start',behavior:moving.matches?'instant':'smooth'});$('beam').focus({preventScroll:true});};
  $('weather-control').onchange=()=>send('weather',{key:$('weather-control').value});
  $('priority').onchange=()=>send('priority',{key:$('priority').value});
  $('main').onclick=()=>send('power');
  $('generator').onclick=()=>send('generator');
  $('beam').onclick=()=>{beam.on=!beam.on;changeBeam(true);};
  $('motion').onclick=sensor;
  $('angle').oninput=()=>{beam.angle=angle(Number($('angle').value)*Math.PI/180);changeBeam();};
  $('width').oninput=()=>{beam.width=Number($('width').value)/100;changeBeam();};
  $('vocal').onclick=()=>{audio.unlock();if(muted){muted=false;audio.mute(false);setStored('jurassic-sound','on');}void audio.cue(specimen,.83);notify('Playing specimen vocalization.');render();};
  $('locate').onclick=()=>{const key=specimen;changePanel('map');selectLocation(key,true);void send('locate',{key});};
  $('encounter').onclick=async()=>{if(await send('encounter',{key:specimen})){chooseCamera(specimen);changePanel('security');}};
  $('specimen-ambient').onclick=async()=>{if(await send('specimen',{key:specimen})){chooseCamera(specimen);changePanel('security');}};
  $('play-score').onclick=()=>{if(muted){muted=false;audio.mute(false);setStored('jurassic-sound','on');}audio.theme();setText('audio-status','Playing Theme from Jurassic Park.');render();};
  $('stop').onclick=()=>{audio.stop();stopSensor();beam.on=false;if(beamTimer)clearTimeout(beamTimer);beamTimer=0;changePanel('map');void send('stop',{},true).then(result=>{if(result)notify('Emergency stop · calm island display.');});};
  $('sound').onclick=()=>{muted=!muted;audio.mute(muted);setStored('jurassic-sound',muted?'off':'on');if(state)render();};
  $('link').onclick=()=>current?disconnect():connect(true);
  $('exit').onclick=()=>dialog.close();
  $('audio-output').onchange=async()=>{
    const desired=$('audio-output').value;
    if(desired==='room' && !current){$('audio-output').value='personal';setText('audio-status','Connect a physical tree to open a Control Room audio link.');return;}
    if(desired==='personal'){
      roomLink=null;$('room-panel').hidden=true;audio.route(true);if(current)void send('share',{on:false},true);return;
    }
    const response=await send('share',{on:true},true);
    if(!response?.room || !current){$('audio-output').value='personal';return;}
    const url=new URL(location.href);url.search='';url.hash=`jurassic-audio=${current.id}.${response.room}`;
    if(url.protocol==='http:' && location.hostname!=='localhost') {url.protocol='https:';url.host='olsenbt.github.io';url.pathname='/TreeController/';}
    roomLink=url.href;$('room-url').href=roomLink;$('room-panel').hidden=false;audio.route(false);
    setText('audio-status','Control Room routing active. The operator’s audio is muted.');
  };
  $('room-copy').onclick=async()=>{if(!roomLink)return;try{await navigator.clipboard.writeText(roomLink);setText('audio-status','Speaker link copied.');}catch{setText('audio-status','Open the speaker link to share it.');}};

  dialog.addEventListener('input',event=>{
    const item=event.target;if(item.type!=='range' || !item.dataset.setting)return;
    item.nextElementSibling.textContent=item.value+'%';
    if(['ambience','roar','music'].includes(item.dataset.setting))audio.configure({[item.dataset.setting]:Number(item.value)/100});
  });
  dialog.addEventListener('change',event=>{
    const item=event.target,key=item.dataset.setting;if(!key)return;
    const value=item.type==='range'?Number(item.value)/100:item.type==='checkbox'?item.checked:item.value;
    saved[key]=value;setStored('jurassic-settings',JSON.stringify(saved));void send('settings',{values:{[key]:value}},true);
  });

  dialog.addEventListener('close',()=>{
    const old=current, operator=token;
    generation++;current=null;connecting=false;reconnectCountdown=0;
    clearTimeout(heartbeat);clearTimeout(frames);clearTimeout(beamTimer);beamTimer=0;cancelAnimationFrame(task);
    audio.stop();stopSensor();view.setEffect({script:'stop'});view.setFrame(undefined);
    for(const camera of cameras.values())camera.hidden();
    if(old)void queue.catch(()=>{}).then(()=>old.command({command:'leave',token:operator})).catch(()=>{}).then(()=>recoverPlayback?.());
    leave?.();
  });
  window.addEventListener('pagehide',()=>{if(dialog.open)dialog.close();});

  return async function open() {
    if(dialog.open)return;
    const run=++generation;token=timer();frameLive=false;modeByUser=false;lastIncident=undefined;roomLink=null;connectionStatus='';state=null;
    $('room-panel').hidden=true;$('audio-output').value='personal';
    dialog.showModal();changePanel('map',false);audio.route(true);audio.mute(muted);
    if(!muted){audio.theme();void audio.cue('welcome-voice',.50);}
    try {
      if(!loaded)loaded=catalog().then(value=>{data=value;build();return value;}).catch(error=>{loaded=null;throw error;});
      await loaded;
      if(run!==generation || !dialog.open)return;
      local=previewPark(data,saved);state=null;beam={on:false,angle:0,width:.38};logVersion.clear();
      accept(local.tick());changeBeam(true);applyLayout(getConnection(true));
      view.setEffect({...parkEffect,preview:treeScene(()=>state,()=>data)});
      task=requestAnimationFrame(paint);beat();void sampleFrames();void connect();
    }catch(error){notify(error.message,'alert');}
  };
}

export function watchJurassicAudio(dialog, request) {
  const button=dialog.querySelector('#jp-speakers-play'), status=dialog.querySelector('#jp-speakers-status');
  const audio=jurassicAudio();
  let generation=0;
  dialog.querySelector('#jp-speakers-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{generation++;audio.stop();});
  return () => {
    const route=location.hash.match(/^#jurassic-audio=(olympia|local)\.([a-zA-Z0-9_-]{24})$/);
    if(!route || dialog.open)return;
    const [,tree,token]=route;
    dialog.showModal();button.onclick=()=>{
      audio.unlock();button.disabled=true;
      const run=++generation;
      async function poll(){
        if(run!==generation || !dialog.open)return;
        try{const snapshot=await request(tree,token);if(run!==generation)return;audio.update(snapshot);status.textContent=`Receiving ${tree==='local'?'Seattle':'Olympia'} park audio.`;}
        catch{audio.stop();status.textContent='Audio link unavailable. Ask the operator to open a new Control Room link if this one has closed.';}
        if(run===generation)setTimeout(poll,750);
      }
      void poll();
    };button.disabled=false;
  };
}
