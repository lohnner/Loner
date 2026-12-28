"use strict";

const canvas = document.querySelector("canvas");
const testMode = !squad.online && new URLSearchParams(location.search).get("teste");
const testePiratas = testMode==="piratas";
const testeForja = testMode==="forja";
const testePolicia = testMode==="policia";
const testeTransporte = testMode==="transporte";
const ctx = canvas.getContext("2d");
const cameraZoom = 0.58;
const effects = {};
const oneShots=["escotilha","pouso","partida","viagem","batalha"];
for (const name of oneShots) {
  const sound = new Audio(name==="escotilha"?"audio/wav/escotilha-hidraulica.wav":"audio/wav/"+name+".wav");

  sound.preload = "auto";
  sound.volume = 0.45;
  sound.preservesPitch = false;
  effects[name] = sound;
}
// As portas internas abrem em 0,48 s e podem tocar com o voo pausado.
effects.porta=new Audio("audio/wav/escotilha.wav");
effects.porta.preload="auto";
effects.porta.volume=.55;
effects.porta.playbackRate=1.4/.48;
const hatchSeconds=3.3;
const closeAfterLanding=3.2;
const closedHold=1;
effects.escotilha.volume=.95;
effects.escotilha.playbackRate=3/hatchSeconds;
function playSound(name) {
  const sound = effects[name];
  sound.resumeLater = false;
  sound.currentTime = 0;
  sound.play().catch(()=>{});
}
// O áudio roda no relógio do navegador, independente dos quadros do jogo.
const audioContext = new AudioContext();
function resumeEffects() {
  if (audioContext.state === "suspended") audioContext.resume().catch(()=>{});
}
addEventListener("pointerdown",resumeEffects);
addEventListener("keydown",resumeEffects);
async function prepareLoop(name) {
  const bytes = Uint8Array.from(atob(loopClips[name]),c=>c.charCodeAt(0));
  const clip = await audioContext.decodeAudioData(bytes.buffer);
  const fade = Math.round(clip.sampleRate*0.42);
  const margin = Math.round(clip.sampleRate*0.12);
  const length = clip.length-2*margin-fade;
  const buffer = audioContext.createBuffer(clip.numberOfChannels,length,clip.sampleRate);
  for (let ch=0;ch<clip.numberOfChannels;ch++) {
    const input = clip.getChannelData(ch).subarray(margin);
    const output = buffer.getChannelData(ch);
    output.set(input.subarray(0,length));
    // Sobrepõe o fim e o início mantendo a potência durante a transição.
    for(let i=0;i<fade;i++) {
      const a = i/(fade-1)*Math.PI/2;
      output[i]=input[length+i]*Math.cos(a)+input[i]*Math.sin(a);
    }
  }
  const source = audioContext.createBufferSource();
  const gain = audioContext.createGain();
  gain.gain.value = 0;
  source.buffer = buffer;
  source.loop = true;
  source.connect(gain).connect(audioContext.destination);
  source.start();
  effects[name] = {source,gain,volume:0,rate:1};
}
prepareLoop("motor");
function fadeLoop(sound,volume,rate) {
  if (!sound) return;
  const now = audioContext.currentTime;
  if (sound.volume !== volume) {
    sound.gain.gain.setTargetAtTime(volume,now,volume ? 0.035 : 0.025);
    sound.volume=volume;
  }
  if (volume && Math.abs(rate-sound.rate)>0.002) {
    sound.source.playbackRate.setTargetAtTime(rate,now,0.06);
    sound.rate=rate;
  }
}
const nearbyEngines=new Map();
function createFlyby(id){
  const source=audioContext.createBufferSource(),gain=audioContext.createGain();
  const tone=audioContext.createBiquadFilter(),space=audioContext.createPanner();
  const stereo=audioContext.createStereoPanner();
  source.buffer=effects.motor.source.buffer;
  source.loop=true;
  gain.gain.value=0;
  tone.type="lowpass";
  tone.Q.value=-3;
  space.panningModel="HRTF";
  space.rolloffFactor=0;
  space.positionZ.value=-120;
  source.connect(tone).connect(space).connect(stereo).connect(gain).connect(audioContext.destination);
  source.start(0,((id*.618)%1)*source.buffer.duration);
  const voice={source,gain,tone,space,stereo,volume:0,rate:1};
  nearbyEngines.set(id,voice);
  return voice;
}
function mixFlybys(peers){
  const now=audioContext.currentTime;
  const audible=[];
  for(const {id,drawn} of peers){
    if(!drawn)continue;
    const {vx=0,vy=0}=drawn;
    const velocity=Math.hypot(vx,vy);
    const dx=drawn.x-x,dy=drawn.y-y,d=Math.hypot(dx,dy);
    if(velocity<8 || d>=1100)continue;
    const power=Math.min(1,velocity/440);
    const volume=.68*Math.sqrt(power)*(1-d/1100)**1.35;
    const approach=((driftX-vx)*dx+(driftY-vy)*dy)/Math.max(100,d);
    // No Canvas, Y cresce para baixo. No áudio espacial, cresce para cima.
    const elevation=-dy/Math.hypot(dy,160);
    const rate=.93+.29*power+.14*elevation+.16*Math.tanh(approach/400);
    audible.push({id,dx,dy,volume,rate,elevation});
  }
  // Limita o custo do áudio 3D e o volume combinado em grupos grandes.
  audible.sort((a,b)=>b.volume-a.volume);
  const loudest=audible.slice(0,4);
  const level=Math.max(1,Math.hypot(...loudest.map(v=>v.volume))/.72);
  for(const {id,dx,dy,volume,rate,elevation} of loudest){
    const voice=nearbyEngines.get(id)||createFlyby(id);
    voice.space.positionX.setTargetAtTime(dx,now,.035);
    voice.space.positionY.setTargetAtTime(-dy,now,.035);
    voice.stereo.pan.setTargetAtTime(.48*dx/Math.hypot(dx,dy,120),now,.035);
    voice.tone.frequency.setTargetAtTime(3700*2**(elevation*1.6),now,.05);
    fadeLoop(voice,volume/level,rate);
  }
  for(const [id,voice] of nearbyEngines){
    if(loudest.some(v=>v.id===id))continue;
    fadeLoop(voice,0,1);
    voice.source.stop(now+.15);
    nearbyEngines.delete(id);
  }
}
function mixEffects(frozen) {
  const turbo=!frozen && boosting();
  const engine = !frozen && (flight==="launch" && lift>0.25 ||
    flight==="free" && (turbo || keys.has("W")!==keys.has("S")));
  const rpm=0.88+Math.min(1,Math.abs(speed)/fleet.limit(1))*0.5;
  fadeLoop(effects.motor,turbo ? .74 : engine ? .65 : 0,turbo ? rpm*1.32 : rpm);
  const listening=squad.online && !frozen && flight==="free" && !document.hidden &&
    document.hasFocus() && audioContext.state==="running" && effects.motor;
  if(listening || nearbyEngines.size)mixFlybys(listening?squad.peers():[]);
  for (const name of oneShots) {
    const sound = effects[name];
    if(name==="escotilha" && station.inside())continue;
    if (frozen && !sound.paused) {
      sound.pause();
      sound.resumeLater = true;
    } else if (!frozen && sound.resumeLater) {
      sound.resumeLater = false;
      sound.play().catch(()=>{});
    }
  }
}
addEventListener("blur",()=> {
  if(nearbyEngines.size)mixFlybys([]);
  fadeLoop(effects.motor,0,1);
});
let ship = fleet.loner;
const sky = new Image(), carrier = new Image();
const landingDeck = new Image();
landingDeck.src="imagens/cenarios/plataforma.png";
carrier.src = "imagens/naves/nave-mae-hangares.png";
const carrierRatio = 20;
const carrierSpan = carrierRatio * 148;
const home=combat.safeZone;
home.name="Orix";
const forge = createForge(combat.zones[1]);
const police = createPolice(combat.zones[3]);
const scrap = createScrap(combat.zones[4]);
const freight = createFreight(combat.zones[2]);
const outposts=[forge,police,scrap,freight];
const testPort=testeTransporte?freight:testePolicia?police:testeForja?forge:null;
const nearbyOutpost=()=>outposts.find(port=>port.near(x,y));
const distance = document.querySelector("#distance");
sky.src = "imagens/cenarios/universo.png";
const meter = document.querySelector("output");
const bar = document.querySelector(".track div");
const panel = document.querySelector("section");
const mapDialog = document.querySelector("dialog");
const chart = document.querySelector("#chart");
const radio = document.querySelector("#radio");
const task = document.querySelector("#task");
const hint = document.querySelector("#hint");
const rock = new Image();
rock.src = "imagens/cenarios/asteroides.png";
// Escala fictícia do mapa. A física continua em coordenadas internas.
const unitsPerAU = 1000;
const auNumber = value => (value/unitsPerAU).toFixed(3).replace(".",",");
const formatRange = value => auNumber(Math.ceil(value)) + " UA";
let gameStage="welcome";
let capacity = 10;
const cargo = document.querySelector("#cargo");
function toggleCargo(box) {
  if (cargo.open) return cargo.close();
  keys.clear();
  turnTime = 0;
  controls.forEach(el => el.classList.remove("active"));
  salvage.inventory(box);
  document.querySelector("#flightStatus").textContent = ({free:"Em voo",docked:"Atracada · Hangar "+bay.id,landing:"Atracando",launch:"Decolando"})[flight];
  document.querySelector("#cargoSpeed").textContent = auNumber(Math.round(speed))+" UA/s";
  cargo.showModal();
}
document.querySelector("#cargoButton").onclick = toggleCargo;
document.querySelector("#closeCargo").onclick = toggleCargo;
const modes = document.querySelector("#modes");
const modeButtons = [...modes.querySelectorAll("button")];
let mode=1;
function selectMode(value) {
  if(!fleet.limit(value))return;
  if (value===mode) return;
  mode=value;
  playSound(["","viagem","batalha"][mode]);
  modeButtons.forEach((button,i)=>button.setAttribute("aria-pressed",String(i+1===mode)));
}
modeButtons.forEach((button,i)=>button.onclick=()=>selectMode(i+1));
const keys = new Set();
const controls = [...document.querySelectorAll("kbd")];
const flightKeys=document.querySelector("#flightKeys");
const toggleKeys=document.querySelector("#toggleKeys");
toggleKeys.onclick=()=>{
  flightKeys.hidden=!flightKeys.hidden;
  toggleKeys.setAttribute("aria-expanded",String(!flightKeys.hidden));
  toggleKeys.title=flightKeys.hidden?"Mostrar comandos (F1)":"Recolher comandos (F1)";
};
let width, height, stars, paused = false, redraw = true;
let angle = 0, speed = 0, x = 0, y = 0, time = 0;
let driftX = 0, driftY = 0;
function stopShip() {
  driftX = driftY = speed = turnTime = 0;
  boostUntil=0;
}
let turnTime = 0;
let turnDirection = 0;
const tower = document.querySelector("#tower");
// Centros dos seis hangares no desenho da nave-mãe.
const bayScale = carrierSpan/1254;
const bays = [[234,483],[234,669],[234,854],[1020,483],[1020,669],[1020,854]].map(([u,v],i) => ({
  id:i+1, x:home.x+(u-627)*bayScale, y:home.y+(v-627)*bayScale,
  w:90*bayScale, h:51*bayScale
}));
let bay = bays[4], assigned = null, flight = "docked", lift = 0;
const hangars=[bays,...outposts.map(port=>port.bays)];
const visitors=new Map();
let busyUntil=0;
function dockState(){
  if(!assigned || (flight!=="free" && flight!=="landing"))return null;
  const site=hangars.findIndex(list=>list.includes(assigned));
  return [site,hangars[site].indexOf(assigned),assigned.opened||0,flight==="landing"?motion.t:-1];
}
function rejectDock(site,index){
  if(flight!=="free" || assigned!==hangars[site][index])return;
  assigned=null;
  busyUntil=performance.now()+2200;
  updateTower();
}
function prepareHangars(){
  squad.prepare();
  visitors.clear();
  for(const peer of squad.peers()){
    const dock=peer.drawn?.dock;
    if(!dock)continue;
    const door=hangars[dock[0]][dock[1]];
    if(door!==assigned)visitors.set(door,peer);
  }
}
let motion;
x = bay.x;
y = bay.y;
const nearCarrier = () => Math.hypot(x-home.x,y-home.y) <= 2050;
const padRange = () => Math.hypot(assigned.x-x,assigned.y-y);
const onPad = () => Math.abs(x-assigned.x)<=assigned.w-74 && Math.abs(y-assigned.y)<=assigned.h-60;
const sideways = () => Math.abs(Math.cos(angle))<=Math.sin(Math.PI/12)+1e-8;
function beginManeuver(mode) {
  keys.clear();
  stopShip();
  controls.forEach(el => el.classList.remove("active"));
  playSound(mode==="launch" ? "partida" : "pouso");
  motion = {x,y,angle:Math.atan2(Math.sin(angle),Math.cos(angle)),t:0};
  flight = mode;
  updateTower();
}
function launch() {
  selectMode(1);
  beginManeuver("launch");
}
function contactTower() {
  if(paused || mapDialog.open || radio.open)return;
  if (flight === "docked") return;
  const available=nearbyOutpost()?.bays || (nearCarrier() ? bays : null);
  if (flight !== "free" || !available) return;
  if (!assigned) {
    const vacant=available.filter(door=>!visitors.has(door));
    if(!vacant.length)busyUntil=performance.now()+2200;
    else assigned=vacant[Math.floor(Math.random()*vacant.length)];
  } else if (padRange() <= 300) {
    if(assigned.opened!==1 || !onPad() || !sideways())return updateTower();
    bay = assigned;
    beginManeuver("landing");
  } else {
    assigned = null;
  }
  updateTower();
}
tower.onclick = contactTower;
function updateTower() {
  const free = flight === "free";
  modes.hidden = !free;
  const beforeLaunch = gameStage==="welcome";
  const port=nearbyOutpost();

  if (free && assigned && !(port?.bays || (nearCarrier() ? bays : [])).includes(assigned)) assigned = null;
  tower.hidden = beforeLaunch || (free && !nearCarrier() && !port);
  tower.disabled = !free && flight !== "docked";
  const name = "Hangar " + (assigned || bay).id;
  let message = (port ? port.name+" · " : "")+"H · Solicitar atracagem";
  if(performance.now()<busyUntil)message="Hangar ocupado · H para tentar novamente";
  if (flight === "launch") message = fleet.name()+" · Decolagem do " + name;
  else if (flight === "landing") message = name+(lift>0?" · Descendo":
    bay.opened===0?" · Comporta fechada":bay.opened<1?" · Fechando comporta":" · Nave atracada");
  else if (flight === "docked") message = "Atracada · " + name;
  else if (assigned) {
    const instruction=assigned.opened!==1?"Abrindo escotilha…":
      padRange()>300?"Aproxime-se da plataforma · H para cancelar":
      !onPad()?"Centralize a nave sobre o H":
      !sideways()?"A / D · Vire a nave para a esquerda ou direita":"H · Iniciar atracagem";
    message = "Atracagem autorizada · " + name + " · " + formatRange(padRange()) + "\n" + instruction;
  }
  if (tower.textContent !== message) tower.textContent = message;
  task.hidden=!free || !!assigned;
}
function smooth(t) {
  t = Math.max(0,Math.min(1,t));
  return t*t*(3-2*t);
}
function updateManeuver(dt) {
  if (flight === "docked") return;
  motion.t += dt;
  const t = motion.t;
  if (flight === "launch") {
    lift = smooth(t/1.3);
    angle=motion.angle;
    const p = smooth((t-0.7)/3.3);
    const port=outposts.find(site=>site.bays.includes(bay));
    const center=port || home;
    const clearance=port?1350:carrierSpan/2+100;
    if(sideways()){
      const spacing=port?0:Math.floor(squad.pad()/3)*160;
      x=bay.x+(center.x+Math.sign(angle)*(clearance+spacing)-bay.x)*p;
      y=bay.y;
    }else{
      x=bay.x+(port?0:squad.offset())*p;
      y=bay.y+(center.y-clearance-bay.y)*p;
    }
    if (t >= 4) flight = "free";
  } else {
    const p = smooth(t/.95);
    const facing=Math.sign(motion.angle)*Math.PI/2;
    angle = motion.angle+(facing-motion.angle)*p;
    x = motion.x + (bay.x-motion.x)*p;
    y = motion.y + (bay.y-motion.y)*p;
    lift = 1-smooth((t-.95)/1.25);
    const closingTime=t-closeAfterLanding;
    if(closingTime>=0){
      if(bay.opening){
        bay.opening=false;
        playSound("escotilha");
      }
      bay.opened=Math.max(0,1-closingTime/hatchSeconds);
    }
    if (closingTime >= hatchSeconds+closedHold) {
      assigned = null;
      flight = "docked";
      station.enter();
    }
  }
}
// Ajusta as laterais ao vão de cada hangar sem deformar o círculo central.
function drawLandingDeck(w,h) {
  const sw=landingDeck.naturalWidth, sh=landingDeck.naturalHeight;
  const side=Math.round(sw/4), middle=sw-2*side;
  const half=middle*h/sh;
  ctx.drawImage(landingDeck,0,0,side,sh,-w,-h,w-half+1,2*h);
  ctx.drawImage(landingDeck,sw-side,0,side,sh,half-1,-h,w-half+1,2*h);
  ctx.drawImage(landingDeck,side,0,middle,sh,-half,-h,2*half,2*h);
}
// O contexto está centrado no casco, em unidades do universo.
function drawHangars(image,span,cx,cy,doors,dt) {
  for (const door of doors) {
    const launching=flight==="launch" && bay===door && lift<1;
    const landing=flight==="landing" && bay===door;
    const visitor=visitors.get(door);
    const remote=visitor?.drawn.dock;
    const nearby=!remote && !door.remote || Math.hypot(door.x-x,door.y-y)<1800;
    if(remote && remote[3]>=0 && !(door.remote?.[3]>=0) && nearby && remote[3]<.6)playSound("pouso");
    door.remote=remote;
    const opening=remote ? remote[3]<closeAfterLanding : assigned===door && !landing || launching;
    // Dispara uma vez por mudança de sentido, inclusive se cancelar no meio.
    if(!landing && opening!==!!door.opening){
      door.opening=opening;
      if(nearby && !launching && (opening || door.opened>0) && (!remote || remote[2]<1))playSound("escotilha");
    }
    const progress=(door.opened || 0)+(opening ? dt : -dt)/hatchSeconds;
    if(remote)door.opened=remote[2];
    else if(!landing)door.opened=launching ? 1 : Math.max(0,Math.min(1,progress));
    if (!door.opened) continue;
    const {w,h}=door;
    const shift=w*smooth(door.opened);
    ctx.save();
    ctx.translate(door.x-cx,door.y-cy);
    ctx.beginPath();
    ctx.roundRect(-w,-h,2*w,2*h,18);
    ctx.clip();
    drawLandingDeck(w,h);
    if (shift<w) {
      const ratio=image.naturalWidth/span;
      const u=(door.x-cx+span/2)*ratio, v=(door.y-cy+span/2-h)*ratio;
      for (const side of [-1,1]) {
        const left=side<0 ? -w : 0;
        ctx.drawImage(image,u+left*ratio,v,w*ratio,2*h*ratio,
          left+side*shift,-h,w,2*h);
      }
      drawHatchSteam(w,h,shift,opening ? door.opened : 1-door.opened,opening);
    }
    ctx.restore();
  }
}
function drawHatchSteam(w,h,shift,progress,opening){
  ctx.save();
  for(const side of [-1,1])for(let i=0;i<14;i++){
    const age=(progress*3+i/14)%1;
    const d=h*(.23+.65*age);
    const px=side*(opening ? shift*.92-age*w*.22 : shift+age*w*.24);
    const py=h*((i%2?1:-1)*(.78-age*.64)+.12*Math.sin(i*5));
    ctx.globalAlpha=.48*Math.sin(Math.PI*age)*Math.min(1,progress*10,(1-progress)*5);
    ctx.drawImage(vapor,px-d/2,py-d/2,d,d);
  }
  ctx.restore();
}
function drawLandingPad(scale,door=assigned,name="") {
  ctx.save();
  ctx.translate((door.x-x)*scale,(door.y-y)*scale);
  ctx.font = "bold 14px Arial";
  ctx.textAlign = "center";
  ctx.shadowColor = "#000";
  ctx.shadowBlur = 4;
  ctx.fillStyle = "#fff";
  ctx.fillText("Hangar "+door.id+(name?" · "+name:""),0,-scale*(door.h+37)-5);
  ctx.restore();
}

// Nuvens curtas de vapor junto às laterais do casco, no plano do piso.
const vapor=document.createElement("canvas");
vapor.width=vapor.height=64;
const vaporCtx=vapor.getContext("2d");
const haze=vaporCtx.createRadialGradient(32,32,0,32,32,32);
haze.addColorStop(0,"#f6fbff");
haze.addColorStop(.45,"#d4e3f8a0");
haze.addColorStop(1,"#a3b8d200");
vaporCtx.fillStyle=haze;
vaporCtx.fillRect(0,0,64,64);
function drawLandingEffects(scale,model,door,t){
  if(door.opened<1){
    const gap=door.w*smooth(door.opened)*scale;
    const halfHeight=door.h*scale;
    ctx.beginPath();
    ctx.rect(-gap,-halfHeight,2*gap,2*halfHeight);
    ctx.clip();
  }
  ctx.save();
  ctx.scale(scale,scale);
  drawTouchdown(148*Math.min(1,model.scale||1),door,t);
  ctx.restore();
}
function drawTouchdown(size,door,t) {
  const age=t-1.8;
  if(age<0 || age>=1.4)return;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-door.w,-door.h,door.w*2,door.h*2,18);
  ctx.clip();
  for(let i=0;i<64;i++){
    const life=(age-(i%8)*.05)/1.05;
    if(life<0 || life>=1)continue;
    const a=i*2.39996;
    const spread=1-(1-life)**2;
    const dx=Math.cos(a)*size*(.27+spread*(.45+.18*Math.sin(i*13)));
    const dy=Math.sin(a)*size*(.2+spread*.35)-life*8;
    const d=size*(.12+life*.52)*(1+.2*Math.cos(i));
    ctx.globalAlpha=Math.min(1,life*8)*(1-life)**1.4*.78;
    ctx.drawImage(vapor,dx-d/2,dy-d/2,d,d);
  }
  ctx.restore();
}

function resize() {
  if (mapDialog.open) drawMap();
  redraw = true;
  width = canvas.clientWidth || document.querySelector("#deck").clientWidth || innerWidth;
  height = canvas.clientHeight || document.querySelector("#deck").clientHeight || innerHeight;
  const scale = Math.min(devicePixelRatio, 2);
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  stars = Array.from({length: Math.ceil(width * height / 2100)}, () => ({
    x: Math.random() * width, y: Math.random() * height,
    depth: 0.12 + Math.random() ** 2, phase: Math.random() * 6.28
  }));
}
resize();
addEventListener("resize", resize);

function press(key, down) {
  if (!down && (key === "A" || key === "D")) turnTime = 0;
  if (down && !paused && !mapDialog.open && flight === "free") {
    if(key==="Q" && !keys.has(key))combat.dodge();
    if(key==="Shift" && !keys.has(key))startBoost();
    keys.add(key);
  }
  else keys.delete(key);
  for (const el of controls) el.classList.toggle("active", keys.has(el.textContent));
}
function releaseControls() {
  keys.clear();
  turnTime = 0;
  controls.forEach(el => el.classList.remove("active"));
}
function togglePause() {
  paused = !paused;
  panel.hidden = !paused;
  releaseControls();
  if (paused) document.querySelector("#resume").focus();
}
function toggleMap() {
  if (mapDialog.open) return mapDialog.close();
  keys.clear();
  turnTime = 0;
  controls.forEach(el => el.classList.remove("active"));
  galaxyMap.reset();
  mapDialog.showModal();
  drawMap();
}

function drawMap() {
  galaxyMap.draw(x,y,angle,squad.peers().filter(squad.ally));
  galaxyMap.radar(chart,16500,true);
  document.querySelector("#range").textContent=assigned?"Hangar "+assigned.id+" · "+formatRange(padRange()):home.name+" · "+formatRange(Math.hypot(x-home.x,y-home.y));
}

const miniMap = document.querySelector("aside");
miniMap.onclick = toggleMap;
miniMap.onkeydown = e => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    toggleMap();
  }
};
document.querySelector("#closeMap").onclick = toggleMap;
for (const el of controls) {
  if (el.textContent === "M" || el.textContent==="N") {
    el.onclick = el.textContent==="N"?()=>toggleCargo("modules"):toggleMap;
    continue;
  }
  el.onpointerdown = e => {
    el.setPointerCapture(e.pointerId);
    press(el.textContent, true);
  };
  el.onlostpointercapture = () => press(el.textContent, false);
}
addEventListener("keydown", e => {
  if(document.querySelector("#journey").open || document.querySelector("#withdraw").open)return;
  if(e.key==="F1" && !e.ctrlKey && !e.altKey && !e.metaKey){
    e.preventDefault();
    if(!e.repeat && !station.inside() && !document.querySelector("dialog[open]")) toggleKeys.click();
    return;
  }
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
  const modeKey = /^(?:Digit|Numpad)([123])$/.exec(e.code);
  if(radio.open || station.busy() || flight==="destroyed")return;
  if((e.code==="KeyI" || e.code==="KeyN") && !mapDialog.open){
    const gear=e.code==="KeyN";
    if(cargo.open && !cargo.classList.contains("looting") && gear!==cargo.classList.contains("fitting")){
      return salvage.inventory(gear?"modules":null);
    }
    return toggleCargo(gear?"modules":null);
  }
  if (cargo.open) return;
  if (e.code === "KeyM") return toggleMap();
  if (mapDialog.open) return;
  if (station.inside()) return station.key(e);
  if(e.code==="Digit5" || e.code==="Numpad5")return combat.tractor();
  if(e.code==="KeyE" && fleet.id()===0)return combat.burst();
  if (e.code==="Tab" && (mode===1 || mode===2) && flight==="free" && !paused) {
    e.preventDefault();
    return combat.selectNearest();
  }
  if(fleet.id()===4 && flight==="free" && !paused){
    if(e.code==="KeyV")return selectMode(1);
    if(modeKey?.[1]==="1")return combat.burst();
  }
  if (modeKey && flight==="free" && !paused) return selectMode(Number(modeKey[1]));
  if (e.code === "KeyP") togglePause();
  if(e.code==="KeyF")recovery.interact();
  if(e.code==="KeyH")contactTower();
  if(e.key==="Shift")press("Shift",true);
  if (/^Key[WASDQ]$/.test(e.code)) press(e.code[3], true);
});
addEventListener("keyup", e => {
  if(e.key==="Shift" && !e.shiftKey)press("Shift",false);
  press(e.code.slice(3), false);
});
addEventListener("blur", releaseControls);
document.querySelector("#pause").onclick = togglePause;
document.querySelector("#resume").onclick = togglePause;
document.querySelector("#full").onclick = () => document.fullscreenElement
  ? document.exitFullscreen() : document.documentElement.requestFullscreen();

const wrap = (n, size) => ((n % size) + size) % size;
function drawCarrier(playerSize,dt) {
  const dx = home.x - x, dy = home.y - y;
  const scale = playerSize / 148;
  ctx.save();
  ctx.translate(dx*scale,dy*scale);
  ctx.scale(scale,scale);
  ctx.drawImage(carrier,-carrierSpan/2,-carrierSpan/2,carrierSpan,carrierSpan);
  drawHangars(carrier,carrierSpan,home.x,home.y,bays,dt);
  ctx.restore();

  galaxyMap.radar(document.getElementById("radar"));
  const target=assigned||home;
  const spanUnits=Math.hypot(target.x-x,target.y-y);
  const caption=assigned?"Hangar "+assigned.id:home.name;
  if (distance.previousElementSibling.textContent !== caption) distance.previousElementSibling.textContent = caption;
  const label = formatRange(spanUnits);
  if (distance.textContent !== label) distance.textContent = label;
}

// Máscaras em memória para acompanhar o contorno do casco sem alterar o PNG.
const outlines = [];
function drawModeBorder() {
  const color = ["","#194f98","#ff3f44","#ffd23e"][mode];
  if (!outlines[mode]) {
    const mask = document.createElement("canvas");
    mask.width=mask.height=256;
    const g=mask.getContext("2d");
    g.drawImage(ship,0,0,256,256);
    g.globalCompositeOperation="source-in";
    g.fillStyle=color;
    g.fillRect(0,0,256,256);
    outlines[mode]=mask;
  }
  ctx.save();
  ctx.globalAlpha = mode===1 ? 0.72 : 0.94;
  ctx.shadowColor=color;
  ctx.shadowBlur=mode===1 ? 5 : 10;
  ctx.drawImage(outlines[mode],-.535,-.535,1.07,1.07);
  ctx.shadowBlur=0;
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6, r=mode===1 ? .014 : .022;
    ctx.drawImage(outlines[mode],-.5+r*Math.cos(a),-.5+r*Math.sin(a),1,1);
  }
  ctx.restore();
}

// A rotação só muda a direção dos propulsores. A velocidade fica no referencial do universo.
const boostBonus=100, boostDuration=3000, boostCooldown=6000;
const boostStatus=document.querySelector("#boostStatus");
let boostUntil=0,boostReady=0;
function startBoost(now=performance.now()){
  if(!salvage.equipped("driveE") || now<boostReady || keys.has("S") || station.empty() || document.querySelector("dialog[open]"))return;
  boostUntil=now+boostDuration;
  boostReady=boostUntil+(fleet.id()===0?10000:boostCooldown);
}
function boosting(now=performance.now()){
  return flight==="free" && salvage.equipped("driveE") && now<boostUntil && !keys.has("S") && !station.empty();
}
function showBoost(now){
  const active=boosting(now);
  const left=Math.ceil(((active?boostUntil:boostReady)-now)/1000);
  const text=left<=0?"Velocidade":(active?"Boost ":"Recarga ")+left+" s";
  if(boostStatus.textContent===text)return;
  boostStatus.textContent=text;
  boostStatus.className=active?"active":left>0?"cooling":"";
}
function enginePower(){
  if(flight==="launch")return lift>.3?1:0;
  if(flight!=="free" || paused || document.querySelector("dialog[open]"))return 0;
  if(boosting())return 2;
  return keys.has("W") && !keys.has("S")?1:0;
}
function moveShip(dt,thrust) {
  const turn = keys.has("D") - keys.has("A");
  if (!turn || turn !== turnDirection) turnTime = 0;
  turnDirection = turn;
  // Subpassos mantêm as curvas e a frenagem estáveis em quadros longos.
  while(dt>0) {
    const h=Math.min(dt,1/60);
    dt-=h;
    if(turn) {
      const ramp=Math.min(1,(turnTime+h/2)/0.32);
      angle+=turn*(0.75+1.75*ramp)*h;
      turnTime+=h;
    }
    const boost=boosting();
    const limit=station.empty()?100:fleet.limit(mode)+(boost?boostBonus:0);
    const forward=thrust>0?limit:thrust*Math.min(limit,180);
    const tx=forward*Math.sin(angle),ty=-forward*Math.cos(angle);
    const dx=tx-driftX,dy=ty-driftY;
    const gap=Math.hypot(dx,dy);
    const coasting=!thrust;
    const braking=tx*driftX+ty*driftY<0;
    // Corrigir o desvio lateral mais rápido que a aceleração em linha reta.
    const slip=Math.abs(tx*driftY-ty*driftX)/Math.max(1,Math.hypot(tx,ty));
    const accel=boost?740:coasting?140:Math.max(braking?440:230,Math.min(840,slip*2.5));
    const blend=coasting?1:1-Math.exp(-h/(boost ? .16 : .42));
    const step=gap?Math.min(blend,accel*h/gap):0;
    driftX+=dx*step;
    driftY+=dy*step;
    speed=Math.hypot(driftX,driftY);
    const cap=!station.empty() && fleet.id()===0 && !boost?fleet.limit(1):limit;
    if(speed>cap){
      driftX*=cap/speed;
      driftY*=cap/speed;
      speed=cap;
    }
    const {left,right,top,bottom}=combat.galaxy;
    const nx=x+driftX*h,ny=y+driftY*h;
    x=Math.max(left,Math.min(nx,right));
    y=Math.max(top,Math.min(ny,bottom));
    if(nx!==x || ny!==y){
      if(nx!==x)driftX=0;
      if(ny!==y)driftY=0;
      speed=Math.hypot(driftX,driftY);
    }
    station.burn(speed*h,combat.overStation(x,y)?h:0);
  }
}

const zoneAlert=document.querySelector("#zoneAlert");
let wasProtected=true,warningUntil=0;
function updateZone(){
  const safe=flight!=="free" || combat.protectedAt(x,y);
  if(!safe && wasProtected)warningUntil=performance.now()+4300;
  wasProtected=safe;
  const region=combat.galaxy.at(x,y);
  const current=document.getElementById("currentRegion");
  const {left,right,top,bottom}=combat.galaxy;
  const edge=x===left||x===right||y===top||y===bottom;
  const service=flight==="free" && combat.overStation(x,y);
  const location=region.name+" · Nv. "+region.level+(service?" · Manutenção":edge?" · Limite do mapa":"");
  if(current.textContent!==location)current.textContent=location;
  zoneAlert.hidden=safe || performance.now()>=warningUntil;
}
function fly(dt) {
  time += dt;
  let vx = 0, vy = 0;
  if (flight==="destroyed") {
    speed=0;
  } else if (flight !== "free") {
    const oldX = x, oldY = y;
    updateManeuver(dt);
    if (dt > 0) {
      vx = (x-oldX)/dt;
      vy = (y-oldY)/dt;
      speed = flight === "free" ? 0 : Math.hypot(vx,vy);
    }
  } else {
    const thrust = boosting()?1:keys.has("W") - keys.has("S");
    moveShip(dt,thrust);
    vx = driftX;
    vy = driftY;
  }
  updateTower();
  updateZone();
  if (document.hidden) return;
  showBoost(performance.now());
  meter.value = auNumber(Math.round(speed));
  bar.style.width = Math.min(1, speed / (fleet.limit(1)+(boosting()?boostBonus:0))) * 100 + "%";

  // O cenário distante se desloca menos que as estrelas próximas.
  const scale = Math.max(width / sky.width, height / sky.height) * 1.07;
  const w = sky.width * scale, h = sky.height * scale;
  ctx.drawImage(sky, (width-w)*0.5 - width*0.03*Math.sin(x/2200),
    (height-h)*0.5 - height*0.03*Math.sin(y/2200), w, h);
  combat.background(cameraZoom*Math.min(148,width*0.23,height*0.18)/148);
  ctx.strokeStyle = "#e1f4ff";
  ctx.lineCap = "round";
  for (const star of stars) {
    const d = star.depth * cameraZoom;
    const sx = wrap(star.x - x*d, width), sy = wrap(star.y - y*d, height);
    ctx.globalAlpha = 0.36 + d*0.35 + Math.sin(time*2 + star.phase)*0.18;
    ctx.lineWidth = 0.5 + d;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + vx*d*0.023, sy + vy*d*0.023 + 0.1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(width/2, height/2);
  const size = cameraZoom * Math.min(148, width*0.23, height*0.18) * (1 + 0.08*(1-lift));
  ctx.imageSmoothingQuality = "high";
  drawAsteroids(size/148);
  prepareHangars();
  for (const port of outposts) {
    port.draw(x,y,size/148,dt);
  }
  drawCarrier(size,dt);
  recovery.draw(size/148);
  combat.draw(size/148);
  squad.draw(size/148,true);
  for(const [door,peer] of visitors)drawLandingPad(size/148,door,peer.name);
  if(flight==="destroyed"){ctx.restore();return}
  if (assigned) drawLandingPad(size/148);
  if(flight==="landing"){
    // Só o trecho do casco e da fumaça entre as duas folhas fica visível.
    drawLandingEffects(size/148,fleet.model(),bay,motion.t);
  }
  // O casco assenta no piso enquanto a sombra se aproxima dele.
  ctx.translate(0,size*.05*(1-lift));
  ctx.rotate(angle);
  const hull = size * (fleet.model().scale||1) * (0.78 + 0.22*lift);
  ctx.scale(hull, hull);
  const roll=flight==="free"?combat.roll():0;
  if (flight==="free" && !roll) drawModeBorder();
  drawThruster(enginePower(),lift);
  drawHull(roll);
  combat.drones();
  ctx.restore();
}
function drawThruster(power,elevation){
  if(!elevation)return;
  ctx.save();
  ctx.globalAlpha=elevation;
  const length=power===2 ? .74+.06*Math.sin(time*58) : power===1 ? .42+.05*Math.sin(time*47) : .08;
  const flame = ctx.createLinearGradient(0, 0.44, 0, 0.44+length);
  flame.addColorStop(0, "#fff");
  flame.addColorStop(0.26,power===2?"#baffff":"#00faff");
  flame.addColorStop(1, "#0088ff00");
  ctx.fillStyle = flame;
  ctx.shadowColor = "#00eaff";
  ctx.shadowBlur=power===2?24:power?14:5;
  const radius=power===2 ? .086 : .065;
  ctx.beginPath();
  ctx.moveTo(-radius,.44);
  ctx.lineTo(0,.44+length);
  ctx.lineTo(radius,.44);
  ctx.fill();
  ctx.restore();
}
// A face oculta usa só o contorno do casco, sem inventar peças laterais.
const rollShadows=new WeakMap();
function rollShadow(sprite){
  if(rollShadows.has(sprite))return rollShadows.get(sprite);
  const layer=document.createElement("canvas");
  layer.width=layer.height=256;
  const g=layer.getContext("2d");
  g.drawImage(sprite,0,0,256,256);
  g.globalCompositeOperation="source-in";
  const shade=g.createLinearGradient(0,0,256,50);
  shade.addColorStop(0,"#3988a8");
  shade.addColorStop(.42,"#081328");
  shade.addColorStop(.72,"#122745");
  shade.addColorStop(1,"#54c5db");
  g.fillStyle=shade;g.fillRect(0,0,256,256);
  rollShadows.set(sprite,layer);
  return layer;
}
function drawRoll(sprite,remaining){
  const t=1-remaining,turn=Math.PI*2;
  const a=2*turn*t-.68*Math.sin(turn*t)-.21*Math.sin(2*turn*t);
  const light=Math.min(1,Math.min(t,remaining)*8);
  const shadow=rollShadow(sprite);
  ctx.save();
  ctx.shadowBlur=0;
  // As silhuetas acompanham o giro com um pequeno atraso.
  for(let i=3;i>=0;i--){
    const phase=a-i*.28*light;
    const face=Math.cos(phase),bank=Math.sin(phase);
    const span=Math.hypot(face,.23*bank);
    ctx.save();
    ctx.translate(0,.44);
    ctx.rotate(.16*bank);
    ctx.translate(0,-.44);
    ctx.scale(span,1+.055*light);
    if(i){
      ctx.globalAlpha=(4-i)*.08*light;
      ctx.drawImage(shadow,-.5,-.5+i*.033,1,1);
    }else{
      const dark=Math.min(1,(1-face)*1.16);
      ctx.shadowColor="#49deff";ctx.shadowBlur=light*(4+dark*7);
      ctx.drawImage(dark===1?shadow:sprite,-.5,-.5,1,1);
      if(dark>0 && dark<1){
        ctx.shadowBlur=0;ctx.globalAlpha=dark;
        ctx.drawImage(shadow,-.5,-.5,1,1);
      }
    }
    ctx.restore();
  }
  // Os rastros acompanham as pontas das asas.
  const trail=ctx.createLinearGradient(0,.2,0,.69);
  trail.addColorStop(0,"#bdffff");
  trail.addColorStop(.48,"#55dfff9a");
  trail.addColorStop(1,"#1289ff00");
  ctx.globalAlpha=light;ctx.lineCap="round";ctx.strokeStyle=trail;
  ctx.lineWidth=.017;ctx.shadowColor="#28ceff";ctx.shadowBlur=4;
  for(const side of [-1,1]){
    ctx.beginPath();
    for(let j=0;j<=12;j++){
      const u=j/12,b=a-u*1.1;
      const px=.035*Math.sin(b)+side*.39*Math.cos(b);
      const py=.23+u*.46+side*.06*Math.sin(b);
      ctx.lineTo(px,py);
    }
    ctx.stroke();
  }
  ctx.restore();
}
function drawHull(roll){
  if(roll)return drawRoll(ship,roll);
  ctx.shadowBlur = 0;
  ctx.shadowColor = "#000c";
  ctx.shadowBlur = 3 + 12*lift;
  ctx.shadowOffsetY = 3 + 10*lift;
  ctx.drawImage(ship, -0.5, -0.5, 1, 1);
}

let last = 0;
function advanceGame() {
  const now = performance.now();
  const dt = Math.min((now-last)/1000, 2);
  last = now;
  recovery.expire();
  const frozen=cargo.open || paused || mapDialog.open || radio.open;
  if (!paused && !cargo.open && !mapDialog.open && !radio.open && !station.busy()) station.tick(dt);
  const dockService=flight==="docked" && station.inside() && !paused;
  if(dockService)station.burn(0,dt);
  combat.tick(dt,now,frozen && !dockService);
  if (!station.inside() && (!frozen || redraw)) fly(frozen ? 0 : dt);
  squad.publish(now);
  mixEffects(frozen || station.inside());
  redraw = false;
}
function frame(now) {
  if(typeof bridgeUI!=="undefined")bridgeUI.frame(now);
  if (!document.hidden) advanceGame();
  requestAnimationFrame(frame);
}
if(!testePiratas && !testPort)radio.showModal();
Promise.all([fleet.loner.decode(),fleet.tug.decode(),fleet.miner.decode(),fleet.hauler.decode(),fleet.fighter.decode(),recovery.image.decode(),sky.decode(),carrier.decode(),landingDeck.decode(),rock.decode(), ...outposts.map(port=>port.hull.decode())]).then(() => {
  last = performance.now();
  // Em abas ocultas o navegador pode suspender requestAnimationFrame.
  setInterval(()=>{ if (document.hidden) advanceGame(); },100);
  document.addEventListener("visibilitychange",()=>{
    if (document.hidden) releaseControls();
    else redraw=true;
  });
  requestAnimationFrame(frame);
});


const next = document.querySelector("#next");
const nick = document.querySelector("#nick");
let nickname = "";
nick.oninput = () => next.disabled = !nick.value.trim();
nick.onkeydown = e => {
  if (e.key === "Enter" && !e.isComposing) {
    e.preventDefault();
    next.click();
  }
};
const greeting = document.querySelector("#greeting");
const speech = document.querySelector("#speech");
if(testePiratas || testPort){
  nickname="Piloto de teste";
  document.querySelector("#pilotName").textContent = nickname;
  levels.load();
  nick.hidden = true;
  next.disabled = false;
  flight = "free";
  lift = 1;
  gameStage="free";
  if(testPort){x=testPort.x;y=testPort.y+450}
  else{
    x = combat.base.x;
    y = combat.base.y + combat.patrolRadius + 400;
    selectMode(2);
  }
  updateTower();
}
radio.oncancel = e => e.preventDefault();
next.onclick = () => {
  if (combat.rescue()) return;
  if (gameStage === "welcome") {
    if (!squad.join(nick.value.trim())) return;
    nickname = nick.value.trim();
    document.querySelector("#pilotName").textContent = nickname;
    nick.hidden = true;
    career.begin();
    return;
  }
  radio.close();
};
// Cada setor mantém a mesma paisagem quando o piloto volta. Só os setores
// próximos ficam na memória e as pedras não participam da física ou do radar.
const asteroidSeed=Math.floor(squad.random()*4294967296);
const asteroidSectors=new Map();
function asteroidSector(col,row){
  let seed=asteroidSeed ^ Math.imul(col,73856093) ^ Math.imul(row,19349663);
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const stones=[];
  const cx=(col+.2+random()*.6)*1600,cy=(row+.2+random()*.6)*1600;
  const roll=random();
  const count=roll<.24?0:roll<.67?1:3+Math.floor(random()*6);
  const axis=random()*Math.PI*2;
  for(let i=0;i<count;i++){
    const a=axis+i*2.4+random()*.45,r=155*Math.sqrt(i);
    const px=cx+Math.cos(a)*r,py=cy+Math.sin(a)*r;
    const stone={x:px,y:py,sprite:Math.floor(random()*9),rotation:random()*Math.PI*2,
      size:i===0?95+random()*125:40+random()*88};
    if(Math.hypot(px-home.x,py-home.y)<1550 || outposts.some(p=>Math.hypot(px-p.x,py-p.y)<1200))continue;
    stones.push(stone);
  }
  return stones;
}
function drawAsteroids(scale){
  if(!scale)return;
  const halfW=width/(2*scale),halfH=height/(2*scale);
  const col=Math.floor(x/1600),row=Math.floor(y/1600);
  const cols=Math.ceil((halfW+550)/1600),rows=Math.ceil((halfH+550)/1600);
  for(const [key,sector] of asteroidSectors){
    if(Math.abs(sector.col-col)>cols || Math.abs(sector.row-row)>rows)asteroidSectors.delete(key);
  }
  ctx.save();
  for(let i=col-cols;i<=col+cols;i++)for(let j=row-rows;j<=row+rows;j++){
    const key=i+","+j;
    if(!asteroidSectors.has(key))asteroidSectors.set(key,{col:i,row:j,stones:asteroidSector(i,j)});
    for(const stone of asteroidSectors.get(key).stones){
      const dx=stone.x-x,dy=stone.y-y;
      if(Math.abs(dx)>halfW+stone.size || Math.abs(dy)>halfH+stone.size)continue;
      drawStone(ctx,stone,dx*scale,dy*scale,stone.size*scale);
    }
  }
  ctx.restore();
}
function drawStone(g, stone, px, py, size) {
  const cell = rock.width/3;
  const row = Math.floor(stone.sprite/3);
  g.save();
  g.globalAlpha=1;
  g.translate(px,py);
  g.rotate(stone.rotation || 0);
  g.drawImage(rock, (stone.sprite%3)*cell, row*cell, cell, cell,
    -size/2, -size/2, size, size);
  g.restore();
}
