export const zones = {
  triceratops: { label: 'Triceratops Meadows', short: 'Meadows', camera: '01', species: 'triceratops' },
  raptor: { label: 'Raptor Holding', short: 'Raptors', camera: '02', species: 'raptor' },
  rex: { label: 'Rex Paddock', short: 'Rex', camera: '03', species: 'rex' },
  brachiosaurus: { label: 'Brachiosaurus Valley', short: 'Valley', camera: '04', species: 'brachiosaurus' },
};

export const actions = {
  feed: { label: 'Refill feeder', team: 'ranger', time: 4 },
  lure: { label: 'Activate lure', team: 'ranger', time: 5 },
  guide: { label: 'Call herd back', team: 'ranger', time: 5 },
  scan: { label: 'Sweep paddock', team: 'ranger', time: 4 },
  lamp: { label: 'Pulse floodlights', team: 'tech', time: 3 },
  repair: { label: 'Repair fence', team: 'tech', time: 6 },
  camera: { label: 'Restore camera', team: 'tech', time: 4 },
  secure: { label: 'Close inner gate', team: 'tech', time: 4 },
  open: { label: 'Open holding pen', team: 'tech', time: 4 },
  isolate: { label: 'Isolate circuit', team: 'tech', time: 3 },
};

const procedures = {
  feeder: {
    title: 'Animal at the service gate', deadline: 35,
    phases: [
      { sight: 'The feeder is empty. The animal is following the service cart. The fence is intact.', guide: 'Refill the feeder to bring it back into the clearing.', choices: ['feed','lamp','repair'], correct: 'feed', reply: 'The animal has returned to the feeder.' },
    ],
  },
  fence: {
    title: 'Fence under pressure', deadline: 39,
    phases: [
      { sight: 'The animal is leaning on the fence. The technician can’t reach it safely.', guide: 'Draw the animal away first, then send the technician.', choices: ['repair','lure','lamp'], correct: 'lure', reply: 'The animal followed the lure. The fence is clear for repairs.' },
      { sight: 'The animal is clear. Warning lights are still showing a break in the fence circuit.', guide: 'Send the technician to restore the fence.', choices: ['secure','repair','feed'], correct: 'repair', reply: 'Fence voltage stable. Paddock secure.' },
    ],
  },
  camera: {
    title: 'Tracking signal lost', deadline: 32,
    phases: [
      { sight: 'The camera lost power. The battery microphone picked up movement inside the enclosure.', guide: 'Use a ranger sweep to locate the animal before sending anyone into the feed cabinet.', choices: ['camera','scan','secure'], correct: 'scan', reply: 'Ranger confirms the animal is inside the paddock.' },
      { sight: 'The ranger has visual contact. The camera feed is still offline.', guide: 'Restore the camera to close the call.', choices: ['lamp','camera','open'], correct: 'camera', reply: 'All cameras and motion sensors responding.' },
    ],
  },
  return: {
    title: 'Herd off route', deadline: 40,
    phases: [
      { sight: 'The herd has reached the service lane. The empty holding pen is still shut.', guide: 'Open the holding pen so the herd has somewhere to go.', choices: ['guide','open','lamp'], correct: 'open', reply: 'The holding pen is open. The lane to the pen is clear.' },
      { sight: 'The herd is waiting at the fork. The path through the holding pen is clear.', guide: 'Send the ranger to guide the herd into the pen.', choices: ['guide','secure','repair'], correct: 'guide', reply: 'The herd cleared the road before the tour arrived.' },
    ],
  },
  shadow: {
    title: 'Movement at the inner gate', deadline: 36,
    phases: [
      { sight: 'Something is pacing behind the inner gate. The pen is too dark to count the animals.', guide: 'A brief floodlight pulse can reveal where they are.', choices: ['lure','lamp','secure'], correct: 'lamp', reply: 'There are two raptors. One is blocking the gate track.' },
      { sight: 'One raptor is on the gate track. The other is following the feeder line.', guide: 'Draw the raptor off the track before closing the gate.', choices: ['secure','lure','repair'], correct: 'lure', reply: 'Both raptors are clear of the gate.' },
      { sight: 'Both animals are now beyond the inner gate. Its track is clear.', guide: 'Close the inner gate.', choices: ['secure','open','scan'], correct: 'secure', reply: 'The inner gate is locked. All animals accounted for.' },
    ],
  },
  relay: {
    title: 'Fence relay arcing', deadline: 32,
    phases: [
      { sight: 'A storm surge is feeding the damaged relay. The animal is in the rear enclosure.', guide: 'Take the damaged circuit offline before replacing the relay.', choices: ['repair','isolate','camera'], correct: 'isolate', reply: 'The damaged line is isolated. The technician can work safely.' },
      { sight: 'The line is isolated. The backup fence is holding the animal away from the cabinet.', guide: 'Repair the relay to bring the fence back online.', choices: ['lure','repair','lamp'], correct: 'repair', reply: 'Primary fence restored. Auxiliary power is on standby.' },
    ],
  },
};

export const shifts = [
  { id:'handover', title:'Evening handover', time:'18:30', weather:'clear', brief:'Take over the park before the last Explorer leaves. Learn to read the cameras and keep both crews moving.',
    sightings:['gallimimus','parasaurolophus','compy'], calls:[[0,'triceratops','feeder'],[22,'rex','fence'],[50,'brachiosaurus','return']] },
  { id:'last-tour', title:'The last Explorer', time:'19:45', weather:'dusk', brief:'Keep the service roads clear for the final tour. Two enclosures can need attention at once.',
    sightings:['stegosaurus','ankylosaurus','dilophosaurus'], calls:[[0,'brachiosaurus','return'],[3,'triceratops','feeder'],[28,'raptor','camera'],[51,'rex','fence']] },
  { id:'storm', title:'Storm watch', time:'21:10', weather:'storm', brief:'Lightning is knocking out camera feeds. Keep track of the animals before you send crews into the field.',
    sightings:['spinosaurus','carnotaurus','pteranodon'], calls:[[0,'rex','relay'],[10,'raptor','shadow'],[34,'brachiosaurus','camera'],[57,'triceratops','return'],[67,'rex','fence']] },
  { id:'blackout', title:'The Nublar blackout', time:'23:17', weather:'night', brief:'The storm has cut off the island. Contain the animals while the last teams retreat to the Visitor Center.',
    sightings:['mosasaurus'], calls:[[0,'raptor','shadow'],[8,'rex','fence'],[32,'triceratops','camera'],[46,'brachiosaurus','relay'],[65,'raptor','camera'],[79,'rex','relay']] },
];

const lookup = value => Math.max(0,shifts.findIndex(shift=>shift.id===value));
const cameraTime = .8;

export function nightShift(id, options={}) {
  const missionIndex=lookup(id), mission=shifts[missionIndex];
  const assist=Boolean(options.assist);
  const schedule=mission.calls.map(([at,zone,type],index)=>({ at,zone,type,id:index+1 }));
  const assignments={ ranger:null,tech:null };
  const active=[];
  const cleared=[];
  const alerts=[];
  let now=0, selected=mission.calls[0][1], watch=0, state='active', revision=0, mistakes=0, critical=0, won=0, failed;

  const note=(kind, text, zone)=>{
    alerts.push({id:++revision,kind,text,zone,at:now});
    if(alerts.length>17)alerts.shift();
  };
  const problem=call=>procedures[call.type];
  const step=call=>problem(call).phases[call.phase];

  function startCalls() {
    for(let index=0;index<schedule.length;){
      const event=schedule[index];
      if(event.at>now || active.some(call=>call.zone===event.zone)){index++;continue;}
      schedule.splice(index,1);
      const deadline=problem(event).deadline+(missionIndex===0?12:0)+(assist?24:0);
      const call={...event,phase:0,ready:false,scan:0,expires:now+deadline,warning:false};
      active.push(call);note('call',`${zones[call.zone].short} · ${problem(call).title}`,call.zone);
    }
  }

  function advance(seconds) {
    if(state!=='active' || seconds<=0)return;
    const end=now+Math.min(seconds,1);
    for(const call of active) {
      if(call.zone===selected && !call.ready && watch<=end){
        call.scan+=Math.min(seconds,Math.max(0,end-watch));
        if(call.scan>=cameraTime){call.ready=true;note('observed',step(call).sight,call.zone);}
      }
    }
    now=end;
    for(const team of ['ranger','tech']){
      const work=assignments[team];
      if(!work || work.done>now)continue;
      assignments[team]=null;
      const call=active.find(item=>item.id===work.call);
      if(!call)continue;
      if(work.action!==step(call).correct){
        mistakes++;call.expires=Math.min(call.expires,Math.max(now+3,call.expires-(assist?2:4)));
        note('mistake','The problem is still there. Recheck the camera for a clue.',call.zone);
        continue;
      }
      const reply=step(call).reply;
      call.phase++;
      if(call.phase>=problem(call).phases.length){
        note('clear',reply,call.zone);cleared.push({zone:call.zone,at:now});won++;
        active.splice(active.indexOf(call),1);
      } else {
        call.ready=false;call.scan=0;
        call.expires=Math.max(call.expires,now+10+(assist?10:0));
        note('progress',reply,call.zone);
      }
    }
    startCalls();
    for(const call of active){
      if(!call.warning && now>=call.expires){
        call.warning=true;call.expires=now+(missionIndex===0?14:10)+(assist?8:0);critical++;
        note('critical','Containment is failing. Finish the procedure before the animal reaches the perimeter.',call.zone);
      }else if(call.warning && now>=call.expires){
        state='failed';failed=call.zone;selected=failed;
        note('breach','The animal reached the perimeter before its call was cleared.',failed);
        return;
      }
    }
    if(!schedule.length && !active.length){state='complete';note('complete','All paddocks secure. Park operations can resume.');}
  }

  function observe(zone) {
    if(!Object.hasOwn(zones,zone) || state!=='active')return;
    if(selected!==zone){selected=zone;watch=now+.16;revision++;}
  }

  function dispatch(key) {
    const call=active.find(item=>item.zone===selected);
    if(!call || !call.ready || state!=='active' || !step(call).choices.includes(key))return false;
    const work=actions[key];
    if(assignments[work.team] || Object.values(assignments).some(job=>job?.call===call.id))return false;
    assignments[work.team]={ action:key, call:call.id, zone:call.zone, done:now+work.time };
    note('dispatch',`${work.team==='ranger'?'Ranger':'Technician'} dispatched · ${work.label}`,call.zone);
    return true;
  }

  function nextCall() {
    if(state!=='active' || active.length || !schedule.length)return false;
    now=Math.max(now,schedule[0].at);startCalls();return true;
  }

  function snapshot() {
    const call=active.find(item=>item.zone===selected);
    return { id:mission.id,mission,now,selected,state,revision,won,mistakes,critical,failed,cleared:[...cleared],alerts:[...alerts],
      pending:active.map(item=>({zone:item.zone,title:problem(item).title,critical:item.warning,remaining:Math.ceil(item.expires-now)})),
      crews:Object.fromEntries(Object.entries(assignments).map(([key,item])=>[key,item&&{...item,remaining:Math.max(0,Math.ceil(item.done-now))}])),
      call:call&&{ ...call, critical:call.warning, title:problem(call).title, sight:call.ready?step(call).sight:'Checking the feed…',
        guide:call.ready&&(assist||missionIndex===0)?step(call).guide:'', choices:call.ready?step(call).choices:[],
        remaining:Math.max(0,Math.ceil(call.expires-now)), progress:call.phase+1,total:problem(call).phases.length },
      next:!active.length && schedule.length ? Math.max(0,Math.ceil(schedule[0].at-now)) : null,
    };
  }

  note('brief',mission.brief);
  startCalls();
  return { advance,observe,dispatch,nextCall,snapshot };
}
