import * as THREE from '../assets/jurassic/vendor/three.module.min.js';
import { GLTFLoader } from '../assets/jurassic/vendor/loaders/GLTFLoader.js';
import { clone } from '../assets/jurassic/vendor/utils/SkeletonUtils.js';
import { parkMedia } from './jurassic-world.js';

const PI = Math.PI;
const damp = (value,to,delta,speed=3) => THREE.MathUtils.damp(value,to,speed,delta);
const views = {
  triceratops: { origin:[4.5,2.5,11], look:[-.6,1.25,-6], animal:[-1.7,-5.5], height:2.36, turn:1.06, label:'meadows' },
  raptor: { origin:[-3.2,2.28,8.5], look:[.3,1.27,-4.4], animal:[1.15,-3.5], height:2.1, turn:1.38, label:'raptors' },
  rex: { origin:[2.8,2.42,10], look:[-.4,1.42,-7.3], animal:[-1.7,-6.2], height:4.3, turn:.92, label:'rex' },
  brachiosaurus: { origin:[5.9,3.0,12], look:[-.8,2.05,-10.7], animal:[-1.4,-10], height:6.4, turn:1.02, label:'valley' },
};

const standard = (color, extra={}) => new THREE.MeshStandardMaterial({color,roughness:.86,...extra});
const box = new THREE.BoxGeometry(1,1,1);
const trunk = new THREE.CylinderGeometry(.52,.72,1,7,2);
const crown = new THREE.IcosahedronGeometry(1,1);
const seed=(initial=731)=>()=>{initial=(1664525*initial+1013904223)>>>0;return initial/4294967296;};

function leafGeometry() {
  // Cross-section folds and a curved tip keep each leaf readable from the side and above.
  const shape = new THREE.BufferGeometry(), points=[], indices=[];
  for(let step=0;step<7;step++){
    const t=step/6, width=Math.sin(PI*t)*.34+.012, bend=(.83*t-.76*t*t);
    points.push(-width,bend-.1*width,t*1.8,0,bend+.09*width,t*1.8,width,bend-.1*width,t*1.8);
    if(step){const last=(step-1)*3,now=step*3;indices.push(last,last+1,now,last+1,now+1,now,last+1,last+2,now+1,last+2,now+2,now+1);}
  }
  shape.setAttribute('position',new THREE.Float32BufferAttribute(points,3));shape.setIndex(indices);shape.computeVertexNormals();return shape;
}

function mesh(parent,geometry,material,x,y,z,sx=1,sy=1,sz=1,heading=0) {
  const item=new THREE.Mesh(geometry,material);item.position.set(x,y,z);item.scale.set(sx,sy,sz);item.rotation.y=heading;parent.add(item);return item;
}

function instance(group,geometry,material,items) {
  const set=new THREE.InstancedMesh(geometry,material,items.length), transforms=new THREE.Object3D();
  for(const [i,[x,y,z,sx,sy,sz,ry=0,rx=0,rz=0,tint]] of items.entries()){
    transforms.position.set(x,y,z);transforms.scale.set(sx,sy,sz);transforms.rotation.set(rx,ry,rz);
    transforms.updateMatrix();set.setMatrixAt(i,transforms.matrix);
    if(tint)set.setColorAt(i,new THREE.Color(tint));
  }
  group.add(set);return set;
}

function groundHeight(x,z) {
  const banks=Math.min(1,Math.max(0,(Math.abs(x)-3.9)/7));
  return banks*(.19+.29*Math.sin(x*.52+z*.27)+.25*Math.cos(z*.39-x*.15));
}

function terrain() {
  const land=new THREE.PlaneGeometry(104,100,54,48);
  land.rotateX(-PI/2);land.translate(0,0,-24);
  const points=land.attributes.position,uv=land.attributes.uv;
  const colors=[];
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i),rise=groundHeight(x,z);
    points.setY(i,rise);
    const road=Math.abs(x+.65*Math.sin(z*.16))<3.15;
    const v=road ? .99 : .72+.09*Math.cos(x*.5-z*.74);
    colors.push(v,v*(road ? .98 : 1.06),v*(road ? .88 : .84));
    uv.setXY(i,(x+50)*.135,(z+68)*.135);
  }
  land.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));land.computeVertexNormals();return land;
}

function texture(file, color=false) {
  const result=new THREE.TextureLoader().load(parkMedia('terrain',file,'jpg'));
  if(color)result.colorSpace=THREE.SRGBColorSpace;
  result.wrapS=result.wrapT=THREE.RepeatWrapping;
  result.anisotropy=3;
  return result;
}

const materials={
  bark:standard(0x625548), leaf:standard(0xffffff,{side:THREE.DoubleSide}), canopy:standard(0xffffff,{flatShading:false}),
  steel:standard(0x52606a,{metalness:.54,roughness:.43}), steelDark:standard(0x232d34,{metalness:.6,roughness:.42}),
  wet:standard(0x3a4443,{metalness:.37,roughness:.29}), concrete:standard(0x62665a,{roughness:.58}),
  stripe:standard(0xb18750), white:standard(0xbfcbbd), warning:standard(0x8e3a2e),
  wire: new THREE.LineBasicMaterial({color:0x7a8a84,transparent:true,opacity:.67}),
  bulb:new THREE.MeshBasicMaterial({color:0xffd5a2}), amber:new THREE.MeshBasicMaterial({color:0xff8f38}),
  puddle:new THREE.MeshStandardMaterial({color:0x637a75,transparent:true,opacity:.42,metalness:.52,roughness:.17,polygonOffset:true,polygonOffsetFactor:-1}),
};

function labelTexture(text,sub) {
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#bab78f';ctx.fillRect(0,0,512,256);ctx.fillStyle='#292e2a';ctx.fillRect(14,14,484,228);
  ctx.fillStyle='#524b32';ctx.fillRect(14,14,484,34);ctx.fillRect(14,208,484,34);
  ctx.font='bold 86px sans-serif';ctx.fillStyle='#e6d6a5';ctx.textAlign='center';ctx.fillText(text,256,135);
  ctx.font='25px monospace';ctx.fillText(sub,256,178);
  const image=new THREE.CanvasTexture(canvas);image.colorSpace=THREE.SRGBColorSpace;return image;
}

function fence(group, ax,az,bx,bz,gate=false) {
  const length=Math.hypot(bx-ax,bz-az),count=Math.max(2,Math.round(length/2.15)),heading=Math.atan2(bx-ax,bz-az);
  const position=(i,y)=>[ax+(bx-ax)*i/count,y,az+(bz-az)*i/count];
  const grid=[];
  for(let i=0;i<=count;i++){
    const [x,,z]=position(i,0);
    mesh(group,box,materials.concrete,x,.24,z,.54,.48,.54,heading);
    mesh(group,box,materials.steelDark,x,1.74,z,.14,3.05,.17,heading);
    mesh(group,box,materials.stripe,x,2.1,z,.18,.14,.18,heading);
    if(i%3===0)mesh(group,box,materials.amber,x,3.37,z,.12,.11,.12,heading);
    if(i===count)continue;
    for(let y=.47;y<3.23;y+=.28)grid.push(...position(i,y),...position(i+1,y));
    for(let j=1;j<9;j++)grid.push(...position(i+j/9,.45),...position(i+j/9,3.28));
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(grid,3));
  group.add(new THREE.LineSegments(geometry,materials.wire));
  if(gate){
    const [x,,z]=position(count*.5,0);
    mesh(group,box,materials.steelDark,x,3.47,z,3.2,.27,.24,heading+PI/2);
    mesh(group,box,materials.stripe,x,1.42,z,3.03,.10,.1,heading+PI/2);
    const sign=new THREE.MeshBasicMaterial({map:labelTexture('DANGER','HIGH VOLTAGE / INGEN')});
    mesh(group,new THREE.PlaneGeometry(.84,.43),sign,x+.07,1.96,z+.1,1,1,1,heading+PI/2);
  }
}

function lamp(group,x,z,warm=false) {
  mesh(group,box,materials.steelDark,x,2.6,z,.135,5.2,.16);
  mesh(group,box,materials.steel,x,5.14,z,.85,.19,.34,.3);
  mesh(group,box,materials.bulb,x,5.025,z,.67,.06,.31,.3);
  const glow=new THREE.PointLight(warm?0xffa75a:0xc1d3be,warm?62:49,25,1.65);
  glow.position.set(x,4.8,z);
  group.add(glow);return glow;
}

function vegetation(group,key) {
  const rand=seed(770+key.length*111), logs=[], branches=[], foliage=[], fronds=[], stones=[], plants=[];
  const hues=[0x3a4937,0x293e2d,0x1d3325,0x59734b,0x2f5338,0x4d653a,0x586143,0x314834];
  const shade=()=>hues[Math.floor(rand()*hues.length)];
  const leaf=leafGeometry();
  for(let i=0;i<143;i++){
    const x=(rand()-.5)*79, z=-43+rand()*54;
    if(z>-15 && Math.abs(x)<8.9)continue;
    const h=3.7+rand()*10.8,r=.28+rand()*.29,head=rand()*PI*2;
    const bottom=groundHeight(x,z);
    logs.push([x,h*.48+bottom,z,r,h,r,head,(rand()-.5)*.19,(rand()-.5)*.16,0xc4b894]);
    for(let j=0;j<4;j++){
      const theta=head+j*1.57, reach=1.6+rand()*1.65;
      const branchY=bottom+h*(.63+rand()*.34);
      const cx=x+Math.cos(theta)*reach*.61, cz=z+Math.sin(theta)*reach*.61;
      branches.push([cx,branchY,cz,r*.48,reach,r*.53,theta,.64,.62]);
      for(let n=0;n<(z>-30?16:9);n++) {
        const a=theta+n*2.39, spread=rand()*1.88, size=.43+rand()*1.15;
        foliage.push([cx+Math.cos(a)*spread,branchY+(rand()-.31)*1.75,cz+Math.sin(a)*spread,size,.88*size,size,a,(rand()-.62)*1.7,(rand()-.5)*1.11,shade()]);
      }
    }
    if(i%3===0)for(let j=0;j<11;j++){
      const a=j*.571+head,k=1.05+rand()*1.9;
      fronds.push([x,bottom+h+.01,z,k,1.8,k,a,.44+rand()*.16,0,shade()]);
    }
  }
  for(let i=0;i<154;i++){
    const x=(rand()-.5)*38,z=-27+rand()*39;
    if(Math.abs(x)<4 || z>-11 && Math.abs(x)<6)continue;
    const height=groundHeight(x,z), span=.37+rand()*.83;
    if(i%3===0){stones.push([x,height+.03,z,span,.21+rand()*.42,span*.56,rand()*6,rand(),0,0x75685a]);continue;}
    for(let j=0;j<8;j++)plants.push([x,height+.06,z,span,span*.94,span,j*.785+rand()*.5,-.16+rand()*.7,0,shade()]);
  }
  instance(group,trunk,materials.bark,[...logs,...branches]);
  instance(group,leaf,materials.leaf,[...foliage,...fronds,...plants]);
  instance(group,crown,materials.canopy,stones);
}

function site(group,key) {
  const short=views[key].label, lights=[];
  const rand=seed(113+short.length*5);
  const maintenance=key==='raptor';
  const pools = new THREE.Group();
  group.add(pools);
  for(let i=0;i<7;i++){
    const geometry=new THREE.CircleGeometry(.30+rand()*.96,19);
    for(let vertex=1;vertex<geometry.attributes.position.count;vertex++){
      const p=geometry.attributes.position, wobble=1+.17*Math.sin(vertex*1.02+i)+.12*Math.sin(vertex*2.02);
      p.setXY(vertex,p.getX(vertex)*wobble,p.getY(vertex)*wobble);
    }
    const water=mesh(pools,geometry,materials.puddle,(rand()-.5)*8,.025,-12+rand()*23,.55+rand()*.9,.61+rand()*1.33,1);
    water.rotation.set(-PI/2,0,rand()*PI);
  }
  if(maintenance){
    for(let i=0;i<4;i++){
      const z=-9.5+i*3.9;
      for(const x of [-5.7,5.7]){
        mesh(group,box,materials.concrete,x,2.45,z,.47,4.9,.57);
        mesh(group,box,materials.steelDark,x,3.9,z,.62,.65,.69);
      }
      mesh(group,box,materials.steelDark,0,4.86,z,11.7,.30,.6);
      mesh(group,box,materials.wet,-.46,4.43,z,5.8,.16,2.95);
      mesh(group,box,materials.bulb,-2.7,4.57,z,.99,.04,.17);
    }
    mesh(group,box,materials.concrete,5.9,1.01,-4.3,.49,2.02,9.0);
    fence(group,-4.7,-12,-4.7,4);fence(group,6,-12,6,-2);
    fence(group,-5.7,-12,5.7,-12,true);
    const plaque = new THREE.MeshBasicMaterial({map:labelTexture('02','RAPTOR HOLDING')});
    mesh(group,new THREE.PlaneGeometry(1.23,.62),plaque,5.66,2.0,1.2,1,1,1,-PI/2);
    lights.push(lamp(group,-6.8,-7.4,true),lamp(group,5.9,-8.2,true));
  }else{
    fence(group,-7.4,8.0,-9.2,-13);
    fence(group,7.6,8,8.4,-9);
    if(key==='rex')fence(group,-11,-13,12,-13,true);
    else fence(group,11,-11,22,-17);
    lights.push(lamp(group,-7.1,-4,key==='rex'),lamp(group,7.3,-9,key!=='triceratops'));
    const sign = new THREE.MeshBasicMaterial({map:labelTexture(views[key].label==='rex'?'03':key==='triceratops'?'01':'04',key==='rex'?'REX PADDOCK':key==='triceratops'?'MEADOWS':'BRACHIOSAURUS VALLEY')});
    mesh(group,new THREE.PlaneGeometry(1.58,.78),sign,-5.1,1.73,2.4,1,1,1,.24);
    mesh(group,box,materials.steelDark,-5.18,1.18,2.33,.11,2.34,.14);
  }
  // Utility hatches and a feeder sit in the same place the camera reports them.
  mesh(group,box,materials.steelDark,4.6,.57,-2.3,1.05,1.15,.69,.19);
  mesh(group,box,materials.steel,4.54,1.15,-2.26,1.18,.085,.78,.19);
  mesh(group,box,materials.warning,4.64,.78,-1.93,.16,.12,.018,.19);
  mesh(group,box,materials.white,4.69,.49,-1.93,.25,.23,.019,.19);
  const feeding = new THREE.Group();feeding.position.set(-4.2,.1,-5.0);group.add(feeding);
  mesh(feeding,box,materials.concrete,0,.18,0,1.95,.45,1.3);
  mesh(feeding,box,materials.wet,0,.40,0,2.13,.13,1.47);
  for(const x of [-.81,.82])mesh(feeding,box,materials.warning,x,.28,.71,.25,.32,.04);
  vegetation(group,key);
  return { lights, pools, marker:mesh(feeding,box,materials.amber,.77,.37,.695,.13,.08,.028) };
}

const loader = new GLTFLoader();
const library = new Map();
function loadModel(key) {
  if(!library.has(key))library.set(key,loader.loadAsync(parkMedia('models',key,'glb')).catch(error=>{library.delete(key);throw error;}));
  return library.get(key);
}

function rig(gltf,key) {
  // A scene has one rig per paddock. Each mounted creature owns its pose and animation mixer.
  const site=new THREE.Group(),parent=new THREE.Group(),body=clone(gltf.scene);
  const bounds=new THREE.Box3().setFromObject(body,true),center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
  const scale=views[key].height/Math.max(.001,size.y);
  const shadowMap=document.createElement('canvas');shadowMap.width=shadowMap.height=64;
  const ctx=shadowMap.getContext('2d'), falloff=ctx.createRadialGradient(32,32,1,32,32,31);
  falloff.addColorStop(0,'#050e08bc');falloff.addColorStop(.47,'#0710097d');falloff.addColorStop(1,'#09130b00');
  ctx.fillStyle=falloff;ctx.fillRect(0,0,64,64);
  const shadow=mesh(site,new THREE.PlaneGeometry(Math.max(1.8,size.x*scale*.86),Math.max(1.5,size.z*scale*.82)),
    new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowMap),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),0,-.004,.08);
  shadow.rotation.x=-PI/2;
  body.position.set(body.position.x-center.x,body.position.y-bounds.min.y,body.position.z-center.z);
  parent.add(body);parent.scale.setScalar(scale);site.add(parent);
  site.position.set(views[key].animal[0],0,views[key].animal[1]);site.rotation.y=views[key].turn;
  body.traverse(node=>{if(node.isMesh){node.frustumCulled=false;}});
  const mixer=new THREE.AnimationMixer(body), clips=new Map(gltf.animations.map(clip=>[clip.name.toLowerCase(),mixer.clipAction(clip)]));
  let current;
  function play(name,once=false) {
    const next=[...clips].find(([key])=>key.includes(name))?.[1] || clips.values().next().value;
    if(next===current || !next)return;
    next.enabled=true;next.setEffectiveTimeScale(1);next.reset();
    next.setLoop(once?THREE.LoopOnce:THREE.LoopRepeat,once?1:Infinity);next.clampWhenFinished=once;
    next.fadeIn(.24).play();if(current)current.fadeOut(.24);current=next;
  }
  play('idle');
  return { site, mixer, play };
}

const weatherLighting = {
  clear: { sky:0x596f60, light:0xf3d8a8, sun:2.15, skyPower:1.20, lamp:.42, fog:.021 },
  dusk: { sky:0x384e52, light:0xebac74, sun:1.42, skyPower:.88, lamp:.67, fog:.025 },
  storm: { sky:0x263d49, light:0xb4d4df, sun:1.02, skyPower:.94, lamp:1.00, fog:.028 },
  night: { sky:0x192936, light:0x94bbd8, sun:.73, skyPower:.77, lamp:1.24, fog:.032 },
};

export function parkCamera(canvas) {
  let renderer;
  try { renderer=new THREE.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'low-power'}); }
  catch {canvas.dataset.mode='poster';return { show(){},pause(){},hidden(){},dispose(){} };}
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(49,1,.10,135);
  const hemisphere=new THREE.HemisphereLight(0xe4ecdc,0x576451,1.2);
  const sun=new THREE.DirectionalLight(0xffdcac,2.0);sun.position.set(-12,16,-10);
  const front=new THREE.DirectionalLight(0xc1ded5,.6);front.position.set(2,7,15);
  scene.add(hemisphere,sun,front);
  scene.fog=new THREE.FogExp2(0x354b4a,.025);
  const floor=terrain(), floorMat=standard(0xa2a69a,{map:texture('ground',true),normalMap:texture('ground-normal'),roughnessMap:texture('ground-roughness'),normalScale:new THREE.Vector2(.56,.56),vertexColors:true,roughness:.76});
  mesh(scene,floor,floorMat,0,-.02,0);
  for (const [x,z,sx,sy,sz] of [[-31,-58,31,13,14],[12,-65,42,15,19],[39,-52,22,9,13]])
    mesh(scene,crown,standard(0x4c635b),x,-4,z,sx,sy,sz,.5);
  const locations=new Map();
  let bufferSmoke;
  const drops=new Float32Array(150*6), rainGeometry=new THREE.BufferGeometry();
  rainGeometry.setAttribute('position',new THREE.BufferAttribute(drops,3).setUsage(THREE.DynamicDrawUsage));
  const rain=new THREE.LineSegments(rainGeometry,new THREE.LineBasicMaterial({color:0xc7dbda,transparent:true,opacity:.18}));rain.frustumCulled=false;scene.add(rain);
  const dropletRandom=seed(431), dropData=Array.from({length:150},()=>[(dropletRandom()-.5)*32,dropletRandom()*15,-18+dropletRandom()*29,.75+dropletRandom()*.74]);
  const goal=new THREE.Vector3(), desiredPosition=new THREE.Vector3(), tint=new THREE.Color();
  let input, location, last, task, spin=0, stopped=false, pixels=0, scale=Math.min(1.4,devicePixelRatio||1), boot=0, misses=0;

  function resize(){
    const { clientWidth:width, clientHeight:height }=canvas;
    if(!width||!height)return;
    const next=Math.round(width*height*scale*scale);if(next===pixels)return;
    pixels=next;renderer.setPixelRatio(scale);renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
  }
  const observer=new ResizeObserver(()=>{resize();if(input&&!task&&!stopped)task=requestAnimationFrame(draw);});observer.observe(canvas);

  function loadLocation(key) {
    if(locations.has(key))return locations.get(key);
    const world=new THREE.Group();
    world.visible=false;scene.add(world);
    const props=site(world,key), place={world,props,rig:null};locations.set(key,place);
    loadModel(key).then(source=>{
      if(stopped)return;
      place.rig=rig(source,key);world.add(place.rig.site);
      if(key==='raptor') {
        place.partner=rig(source,key);
        place.partner.site.scale.setScalar(.91);
        place.partner.site.position.set(-2.3,.035,-7.5);
        place.partner.site.rotation.y=2.16;
        world.add(place.partner.site);
      }
      if(location===place){
        canvas.dataset.model=key;
        if(input&&!task)task=requestAnimationFrame(draw);
      }
    }).catch(()=>{place.failed=true;if(location===place)canvas.dataset.mode='poster';});
    if(!bufferSmoke)bufferSmoke=loadModel('cycad').catch(()=>null);
    bufferSmoke.then(asset=>{
      if(!asset || stopped)return;
      for(const [x,z,size,angle] of [[-6.8,2.7,1.19,.85],[6.7,-1.3,.9,2.24],[-7.6,-8,.83,3.55]]){
        const plant=asset.scene.clone(true);plant.position.set(x,groundHeight(x,z),z);plant.scale.setScalar(size);plant.rotation.y=angle;world.add(plant);
      }
    });
    return place;
  }

  function draw(timestamp){
    task=0;
    if(stopped||!input||!canvas.clientWidth||!canvas.clientHeight||renderer.getContext().isContextLost())return;
    const dt=input.paused?0:Math.min(.075,(timestamp-(last??timestamp-16))/1000);last=timestamp;
    if(timestamp-boot>2000 && ++spin%25===0 && dt>.061 && scale>.86 && ++misses>2){scale=.88;pixels=0;resize();}
    const style=weatherLighting[input.weather] || weatherLighting.clear;
    const setup=views[input.zone];
    const time=timestamp/1000, threat=input.signal==='critical'||input.signal==='urgent', scare=input.signal==='breach';
    const inactive=input.signal==='offline', searching=input.signal==='diagnose'||inactive;
    const rainFall=input.weather==='storm'||input.weather==='night';
    const sceneColor=tint.set(style.sky);scene.background=sceneColor;scene.fog.color.copy(sceneColor);scene.fog.density=style.fog;
    sun.color.set(style.light);sun.intensity=style.sun;hemisphere.intensity=style.skyPower;
    front.intensity=input.zone==='raptor'?.92:(rainFall?.75:.95);
    floorMat.roughness=rainFall?.65:.91;
    location.props.pools.visible=rainFall;
    location.props.marker.visible=threat || input.signal==='call' || input.signal==='responding';
    for(const [index,light] of location.props.lights.entries()){
      const dropout=inactive?.25:(threat?.75+.16*Math.sin(time*2.6+index):1);
      light.intensity=(index===0?69:51)*style.lamp*dropout;
    }
    rain.visible=rainFall&&!input.reduced;
    if(rain.visible){
      const points=rain.geometry.attributes.position;
      for(const [i,[x,offset,z,speed]] of dropData.entries()){
        const h=(offset-time*4.85*speed)%15, y=h<0?h+15:h;
        points.setXYZ(i*2,x+y*.075,y,z);
        points.setXYZ(i*2+1,x+y*.075-.025,y-.38*speed,z+.07);
      }
      points.needsUpdate=true;
    }
    desiredPosition.fromArray(setup.origin);goal.fromArray(setup.look);
    if(camera.aspect<1.35){goal.x*=.74;camera.fov=53;}else camera.fov=45;
    if(location.rig){
      const [x,z]=setup.animal, trotting=input.signal==='responding'||input.signal==='clear';
      const attack=location.rig.site;
      const danger=scare?Math.min(1,Math.max(0,time-(input.changeAt??time))*.89):0;
      const near=searching?.77:threat?.97:1.0;
      const drift=input.reduced?0:Math.sin(time*.65)*.44;
      const wander=trotting?Math.sin(time*.96)*1.1:drift;
      const destX=scare?desiredPosition.x*.53:x+wander+(searching?1.65:0);
      const destZ=scare?desiredPosition.z-2.8:z+(threat?1.75:trotting?-1.22:0);
      const dx=scare?THREE.MathUtils.lerp(x,destX,danger):destX;
      const dz=scare?THREE.MathUtils.lerp(z,destZ,danger):destZ;
      attack.position.x=damp(attack.position.x,dx,dt,scare?6:1.65);
      attack.position.z=damp(attack.position.z,dz,dt,scare?6:1.65);
      attack.position.y=groundHeight(attack.position.x,attack.position.z)+.035;
      const heading=scare?.16:setup.turn+(trotting?-.51:searching?.26:Math.sin(time*.28)*.19);
      attack.rotation.y=damp(attack.rotation.y,heading,dt,2.55);
      location.rig.play(scare?(input.zone==='rex'?'attack':'roar'):trotting?'walk':threat?'walk':'idle',scare);
      location.rig.mixer.update(dt*(input.reduced?.55:near));
      if(scare){goal.x=attack.position.x;goal.y=Math.min(3.6,setup.height*.68);goal.z=attack.position.z;}
      attack.visible=!inactive || threat;
      if(location.partner){
        const partner=location.partner;
        partner.site.visible=!inactive && !scare;
        partner.site.position.z=damp(partner.site.position.z,trotting?-9.4:-7.5,dt,1.8);
        partner.site.position.x=-2.3+(input.reduced?0:Math.sin(time*.58)*.55);
        partner.play(trotting?'walk':'idle');
        partner.mixer.update(dt*.83);
      }
    }
    if(!input.reduced && scare){desiredPosition.x+=.045*Math.sin(time*71);desiredPosition.y+=.043*Math.sin(time*57);}
    camera.position.copy(desiredPosition);camera.updateProjectionMatrix();camera.lookAt(goal);
    renderer.render(scene,camera);
    canvas.dataset.mode=location.failed?'poster':location.rig?'live':'loading';
    if(!input.paused)task=requestAnimationFrame(draw);
  }

  function show(options){
    const zone=Object.hasOwn(views,options.zone)?options.zone:'rex';
    const switchFeed=zone!==input?.zone;
    const changed=switchFeed||['weather','signal','reduced','paused'].some(key=>options[key]!==input?.[key]);
    if(switchFeed){
      if(location)location.world.visible=false;
      location=loadLocation(zone);location.world.visible=true;
      canvas.dataset.model=location.rig?zone:'';
      if(location.rig){location.rig.site.position.set(views[zone].animal[0],0,views[zone].animal[1]);location.rig.site.rotation.y=views[zone].turn;}
    }
    const changeAt=options.signal===input?.signal && !switchFeed?input.changeAt:performance.now()/1000;
    input={...options,zone,changeAt};
    if(!boot){boot=performance.now();resize();}
    if(!task && (!input.paused || changed))task=requestAnimationFrame(draw);
  }

  canvas.dataset.mode='loading';
  canvas.addEventListener('webglcontextlost',()=>{canvas.dataset.mode='poster';cancelAnimationFrame(task);task=0;});
  canvas.addEventListener('webglcontextrestored',()=>{if(input&&!task)task=requestAnimationFrame(draw);});
  return {
    show, pause(){if(input){input.paused=true;cancelAnimationFrame(task);task=0;}},
    hidden(){cancelAnimationFrame(task);task=0;input=null;},
    dispose(){stopped=true;cancelAnimationFrame(task);observer.disconnect();renderer.dispose();},
  };
}
