"use strict";

const canvas = document.querySelector("canvas");
const testMode = !squad.online && new URLSearchParams(location.search).get("teste");
const testePiratas = testMode==="piratas";
const testeCobre = testMode==="cobre";
const testeForja = testMode==="forja";
const testePolicia = testMode==="policia";
const testeRaspagem = testMode==="raspagem";
const testeTransporte = testMode==="transporte";
const testeCargas = testMode==="cargas";
const ctx = canvas.getContext("2d");
const cameraZoom = 0.58;
const effects = {};
const oneShots=["escotilha","pouso","partida","viagem","batalha","mineracao"];
for (const name of oneShots) {
  const sound = new Audio(name==="escotilha"?"audio/wav/escotilha-hidraulica.wav":"audio/wav/"+name+".wav");

  sound.preload = "auto";
  sound.volume = 0.45;
  sound.preservesPitch = false;
  effects[name] = sound;
}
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
for (const name of ["motor","laser"]) prepareLoop(name);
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
  const engine = !frozen && (flight==="launch" && lift>0.25 ||
    flight==="free" && (boosting() || keys.has("W")!==keys.has("S") || keys.has("Q")!==keys.has("E")));
  const drilling = laser.open && beam && document.hasFocus();
  fadeLoop(effects.motor,engine ? 0.65 : 0,0.88+Math.min(1,Math.abs(speed)/fleet.limit(1))*0.5);
  const listening=squad.online && !frozen && flight==="free" && !document.hidden &&
    document.hasFocus() && audioContext.state==="running" && effects.motor;
  if(listening || nearbyEngines.size)mixFlybys(listening?squad.peers():[]);
  fadeLoop(effects.laser,drilling ? 0.22+0.32*charge : 0,0.9+temperature/1800);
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
  fadeLoop(effects.laser,0,1);
});
let ship = fleet.loner;
const sky = new Image(), carrier = new Image();
const landingDeck = new Image();
landingDeck.src="imagens/cenarios/plataforma.png";
carrier.src = "imagens/naves/nave-mae-hangares.png";
const carrierRatio = 20;
const carrierSpan = carrierRatio * 148;
const home = {x: -682, y: 0};
const forge = createForge(home);
const police = createPolice(home);
const scrap = createScrap(home);
const freight = createFreight(home);
const outposts=[forge,police,scrap,freight];
const testPort=testeTransporte || testeCargas ? freight : testeRaspagem ? scrap : testePolicia ? police : testeForja ? forge : null;
const nearbyOutpost=()=>outposts.find(port=>port.near(x,y));
const knownPorts=new Set();
for (const port of outposts) port.pin.setAttribute("visibility","hidden");
function revealPort(port,save=true) {
  if (knownPorts.has(port)) return;
  knownPorts.add(port);
  port.pin.setAttribute("visibility","visible");
  if (save) career.discover(port.pin.id);
}
const base = document.querySelector("#base");
const pilot = document.querySelector("#pilot");
const route = document.querySelector("#route");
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
const mine = document.querySelector("#mine");
const laser = document.querySelector("#laser");
const feedback = document.querySelector("#feedback");
const needle = document.querySelector("#needle");
const orePin = document.querySelector("#orePin");
const rock = new Image();
rock.src = "imagens/cenarios/asteroides.png";
// Escala fictícia do mapa. A física continua em coordenadas internas.
const unitsPerAU = 1000;
salvage.init();
const auNumber = value => (value/unitsPerAU).toFixed(3).replace(".",",");
const formatRange = value => auNumber(Math.ceil(value)) + " UA";
const deposits = [];
const field = [];
const belt = {x:0,y:-9520,sprite:4};
function placeCopper() {
  const available = field.filter(a=>!a.units);
  if (!available.length) return;
  const a = available[Math.floor(squad.random()*available.length)];
  a.units=40+Math.floor(squad.random()*71);
  a.detected=false;
  a.oreSprite=Math.floor(squad.random()*3);
  a.heat=285+squad.random()*60;
  deposits.push(a);
}
for (let i=0; i<260; i++) {
  const stone = {
    x: home.x-1700+squad.random()*4100, y:-10800+squad.random()*2400,
    size: 28+squad.random()**2*178, sprite:3+i%6, rotation:squad.random()*Math.PI*2
  };
  if (field.every(a => Math.hypot(a.x-stone.x,a.y-stone.y) > (a.size+stone.size)*0.55+45))
    field.push(stone);
}
// Um cobre para os Oris e até quatro para o contrato da Vesta.
const initialCount = 5+Math.floor(squad.random()*2);
for(let i=0;i<initialCount;i++) placeCopper();
let ore = belt;
let mission = "welcome", copper = 0, bars = 0, metal = 0, plates = 0;
const jobTarget = 1;
const copperTimeLimit = 30;
const needsDelivery = () => mission==="active" && copper>=jobTarget;
const pendingOre = [];
function restoreOre() {
  const now = Date.now();
  let changed = false;
  for(let i=pendingOre.length-1;i>=0;i--) {
    if (pendingOre[i]>now) continue;
    placeCopper();
    pendingOre.splice(i,1);
    changed=true;
  }
  if (changed) {
    if (!laser.open) ore=nearestDeposit();
    redraw=true;
  }
}
setInterval(restoreOre,1000);
let capacity = 10;
const cargo = document.querySelector("#cargo");
function toggleCargo(box) {
  if (cargo.open) return cargo.close();
  keys.clear();
  turnTime = 0;
  controls.forEach(el => el.classList.remove("active"));
  salvage.inventory(box);
  lostCargo.inventory();
  document.querySelector("#flightStatus").textContent = ({free:"Em voo",docked:"Atracada · Hangar "+bay.id,landing:"Atracando",launch:"Decolando"})[flight];
  document.querySelector("#cargoSpeed").textContent = auNumber(Math.round(speed))+" UA/s";
  cargo.showModal();
}
document.querySelector("#cargoButton").onclick = toggleCargo;
document.querySelector("#closeCargo").onclick = toggleCargo;
const oreDistance = () => Math.hypot(ore.x-x, ore.y-y);
const miningAvailable = () => fleet.canMine() && deposits.length>0 && mission!=="welcome" && salvage.room("Cobre")>0;
const inMiningRange = () => ore.detected && ore.units && !scanning && miningAvailable() && flight === "free" && !assigned && oreDistance() <= 320;
const canMine = () => mode === 3 && inMiningRange() && salvage.room("Cobre")>=ore.units;
const modes = document.querySelector("#modes");
const modeButtons = [...modes.querySelectorAll("button")];
let mode = 1, explainedModes = false, modeCall = false;
let scanning = false, scanAge = 0;
const scanButton = document.querySelector("#scan");
const nearBelt = () => field.some(a=>Math.hypot(a.x-x,a.y-y)<440);
function startScan() {
  if (!fleet.canMine() || scanning || paused || flight!=="free" || mode!==3 || !nearBelt()) return;
  scanning = true;
  scanAge = 0;
}
scanButton.onclick = startScan;
function updateScan(dt) {
  if (!scanning) return;
  scanAge += dt;
  if (scanAge>=2.4) {
    scanning=false;
    for(const a of deposits) a.detected=true;
    ore=nearestDeposit();
  }
}
function selectMode(value) {
  if(!fleet.limit(value))return;
  if(value===3 && ship===fleet.hauler)lostCargo.collect();
  if (value===mode) return;
  scanning=false;
  combat.stop();
  mode=value;
  playSound(["","viagem","batalha","mineracao"][mode]);
  modeButtons.forEach((button,i)=>button.setAttribute("aria-pressed",String(i+1===mode)));
}
modeButtons.forEach((button,i)=>button.onclick=()=>selectMode(i+1));
function explainModes() {
  explainedModes = modeCall = true;
  stopShip();
  keys.clear();
  controls.forEach(el=>el.classList.remove("active"));
  greeting.textContent = "Chegamos ao campo, " + nickname + "!";
  speech.textContent = "Aperte 3 para ativar a mineração e H para fazer uma varredura. Os sensores vão destacar o cobre. Depois, use 1 para voltar ao modo de viagem. Se encontrar problemas, aperte 2 para entrar em combate.";
  next.textContent = "Entendi, Luma";
  radio.showModal();
}
const guideToOre = () => !career.active() && miningAvailable() && !needsDelivery() && !assigned;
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
let driftX = 0, driftY = 0, boostSpeed=0;
function stopShip() {
  driftX = driftY = speed = turnTime = boostSpeed = 0;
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
  if (paused || mapDialog.open || laser.open || radio.open) return;
  if (flight === "docked") return;
  const available=nearbyOutpost()?.bays || (nearCarrier() ? bays : null);
  if (flight !== "free" || !available) return;
  if (!assigned) {
    const vacant=available.filter(door=>!visitors.has(door));
    if(!vacant.length)busyUntil=performance.now()+2200;
    else assigned = testeCargas && available===freight.bays ? vacant[0] : vacant[Math.floor(Math.random()*vacant.length)];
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
  const beforeLaunch = mission==="welcome";
  const port=nearbyOutpost();
  if (free && port) revealPort(port);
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
  task.hidden = !free || !!assigned || beforeLaunch;
  orePin.setAttribute("visibility", !assigned && (career.goal() || guideToOre() || combat.tracking()) ? "visible" : "hidden");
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
  if (down && !paused && !mapDialog.open && flight === "free") keys.add(key);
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
  mapDialog.showModal();
  drawMap();
}

function drawMap() {
  const g = chart.getContext("2d");
  const w = chart.clientWidth, h = chart.clientHeight;
  const ratio = Math.min(devicePixelRatio, 2);
  chart.width = w * ratio;
  chart.height = h * ratio;
  g.setTransform(ratio, 0, 0, ratio, w*ratio/2, h*ratio/2);
  const known = combat.discovered();
  const hunt = !assigned && known && combat.tracking();
  const target=career.goal();
  const active = !!target || hunt || guideToOre();
  const goal = target || (hunt ? combat.base : ore);
  const destination = assigned || home;
  const mates=squad.peers().filter(squad.ally);
  const points=[{x,y},...mates.map(({state})=>({x:state[0],y:state[1]})),destination,home,...knownPorts];
  if(active) points.push(goal);
  if(known) points.push(combat.base);
  const top=Math.min(...points.map(p=>p.y)), bottom=Math.max(...points.map(p=>p.y));
  const left=Math.min(...points.map(p=>p.x)), right=Math.max(...points.map(p=>p.x));
  const zoom = Math.min((w-120)/Math.max(1,right-left),
    Math.max(1,h-132)/Math.max(1,bottom-top), Math.min(w,h)/2200);
  const mapX = worldX => (worldX-(left+right)/2)*zoom;
  const bx = mapX(destination.x), by = (destination.y-(top+bottom)/2)*zoom;
  const py = (y-(top+bottom)/2)*zoom, oy = (goal.y-(top+bottom)/2)*zoom;
  // Grade ancorada na nave-mãe, com escala em UA.
  const unit = 10 ** Math.floor(Math.log10(75/zoom));
  const spanUnits = [1,2,5,10].find(n => n*unit*zoom >= 32)*unit;
  const step = spanUnits*zoom;
  g.strokeStyle = "#16304a";
  g.beginPath();
  for (let i = bx % step - Math.ceil(w/2/step)*step; i<w/2; i+=step) {
    g.moveTo(i,-h/2); g.lineTo(i,h/2);
  }
  for (let j = by % step - Math.ceil(h/2/step)*step; j<h/2; j+=step) {
    g.moveTo(-w/2,j); g.lineTo(w/2,j);
  }
  g.stroke();
  g.strokeStyle = "#78eaff";
  g.setLineDash([5,6]);
  g.beginPath();
  if (active) g.strokeStyle = hunt ? "#ff6457" : "#ffe069";
  g.moveTo(active ? mapX(goal.x) : bx,active ? oy : by); g.lineTo(mapX(x),py); g.stroke();
  g.setLineDash([]);
  const mapY = worldY => (worldY-(top+bottom)/2)*zoom;
  for (const port of knownPorts) g.drawImage(port.hull,mapX(port.x)-22,mapY(port.y)-22,44,44);
  if(known && combat.fort.naturalWidth){
    const px=mapX(combat.base.x),py=mapY(combat.base.y);
    g.save();
    g.shadowColor="#ff3a25";
    g.shadowBlur=8;
    g.drawImage(combat.fort,px-25,py-25,50,50);
    g.restore();
  }
  if (assigned) {
    g.drawImage(carrier,mapX(home.x)-21,mapY(home.y)-21,42,42);
    g.strokeStyle = "#60fff2";
    g.strokeRect(bx-10,by-10,20,20);
  } else g.drawImage(carrier,bx-21,by-21,42,42);
  g.save();
  g.translate(mapX(x),py);
  g.rotate(angle);
  g.fillStyle = "#ff942a";
  g.strokeStyle = "#fff0cd";
  const arrow = new Path2D("M0 -15 11 11 0 6 -11 11Z");
  g.fill(arrow); g.stroke(arrow);
  g.restore();
  g.textAlign = "center";
  g.font = "bold 13px Arial";
  g.strokeStyle = "#030b18";
  g.lineWidth = 4;
  function label(text, px, py, color) {
    g.fillStyle = color;
    g.strokeText(text,px,py);
    g.fillText(text,px,py);
  }
  for (const port of knownPorts) label(port.name,mapX(port.x),mapY(port.y)+37,
    port===freight?"#ffb4bf":port===scrap?"#9ff2b0":port===police?"#93c7ff":"#ffb36c");
  const remoteBay=assigned && !bays.includes(assigned);
  if (remoteBay) label("Nave-mãe",mapX(home.x),mapY(home.y)-28,"#69ecff");
  if (hunt) {
    drawStone(g,belt,mapX(belt.x),mapY(belt.y),32);
    label("Asteroides",mapX(belt.x),mapY(belt.y)-21,"#ffe069");
  }
  if (known) label("Base pirata",mapX(combat.base.x),mapY(combat.base.y)-32,"#ff9181");
  if (target) {
    const gx=mapX(target.x);
    g.save();
    g.strokeStyle="#ffe069";g.lineWidth=2;
    g.beginPath();g.arc(gx,oy,knownPorts.has(target)?26:10,0,Math.PI*2);g.stroke();
    g.restore();
    if(!knownPorts.has(target))label(career.label(),gx,oy-18,"#ffe069");
  } else if (active && !hunt) {
    drawStone(g,ore,mapX(goal.x),oy,36);
    label(ore===belt ? "Asteroides" : "Cobre",mapX(goal.x),oy-23,"#ffe069");
  }
  for(const mate of mates){
    const [mx,my]=mate.state;
    const sx=mapX(mx),sy=(my-(top+bottom)/2)*zoom;
    g.fillStyle="#62ffef";g.beginPath();g.arc(sx,sy,6,0,2*Math.PI);g.fill();
    label(mate.name,sx,sy-15,"#62ffef");
  }
  const direction = remoteBay ? -1 : by > py ? 1 : -1;
  label(assigned ? "Hangar "+assigned.id : "Nave-mãe",bx,by+direction*32+4,"#69ecff");
  const closePort=[...knownPorts].find(port=>Math.hypot(mapX(x)-mapX(port.x),py-mapY(port.y))<62);
  const pilotLabelX=closePort ? mapX(closePort.x)+(mapX(closePort.x)<0 ? 64 : -64) : mapX(x);
  label("Você",pilotLabelX,closePort ? py+4 : py+(active ? 32 : -direction*28+4),"#ffae62");
  g.textAlign = "left";
  g.font = "12px Arial";
  label("Grade · " + formatRange(spanUnits),-w/2+12,-h/2+19,"#afc6df");
  document.querySelector("#range").textContent = target ? career.label()+" · "+formatRange(Math.hypot(target.x-x,target.y-y)) : assigned ? "Hangar " + assigned.id + " · " + formatRange(padRange()) : "Nave-mãe · " + distance.textContent;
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
  if (el.textContent === "M") {
    el.onclick = toggleMap;
    continue;
  }
  el.onpointerdown = e => {
    el.setPointerCapture(e.pointerId);
    press(el.textContent, true);
  };
  el.onlostpointercapture = () => press(el.textContent, false);
}
addEventListener("keydown", e => {
  if(document.querySelector("#companies").open)return;
  if(e.key==="F1" && !e.ctrlKey && !e.altKey && !e.metaKey){
    e.preventDefault();
    if(!e.repeat && !station.inside() && !document.querySelector("dialog[open]")) toggleKeys.click();
    return;
  }
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
  const modeKey = /^(?:Digit|Numpad)([123])$/.exec(e.code);
  if (radio.open) {
    if (modeCall && modeKey) {
      next.click();
      selectMode(Number(modeKey[1]));
    }
    return;
  }
  if (laser.open) {
    if (e.code === "KeyE" || e.code === "Space") {
      e.preventDefault();
      if (!ore.units) laser.close();
      else if (e.code === "KeyE") chargeWithKey();
    }
    return;
  }
  if (station.busy() || recovery.busy() || flight==="destroyed") return;
  if (e.code === "KeyI" && !mapDialog.open) return toggleCargo();
  if (e.code === "KeyR" && !paused && !mapDialog.open && (cargo.open || flight==="free")) return salvage.repair();
  if (cargo.open) return;
  if (e.code === "KeyM") return toggleMap();
  if (mapDialog.open) return;
  if (station.inside()) return station.key(e);
  if (e.code==="Tab" && mode===2 && flight==="free" && !paused) {
    e.preventDefault();
    return combat.selectNearest();
  }
  if(fleet.id()>=4 && flight==="free" && !paused){
    if(e.code==="KeyV")return selectMode(1);
    if(modeKey?.[1]==="1")return combat.burst();
  }
  if (modeKey && flight==="free" && !paused) return selectMode(Number(modeKey[1]));
  if (e.code === "KeyP") togglePause();
  if (!paused && flight==="free" && (e.code==="KeyF" || e.code==="KeyH") && recovery.interact(e.code)) return;
  if (e.code === "KeyH") {
    if (mode===3 && fleet.canMine() && nearBelt()) startScan();
    else contactTower();
  }
  if (e.code === "KeyF" && !paused && !salvage.openNearby() && canMine()) startMining();
  if(e.key==="Shift")press("Shift",true);
  if (/^Key[WASDQE]$/.test(e.code)) press(e.code[3], true);
});
addEventListener("keyup", e => {
  if (e.code==="KeyE") keyCharging=false;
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

  // Mantém o marcador na borda quando a nave-mãe sai do alcance.
  const hunt = !assigned && combat.tracking();
  const target=career.goal();
  const active = !!target || hunt || guideToOre();
  const goal = target || (hunt ? combat.base : ore);
  const tx = assigned ? assigned.x-x : dx, ty = assigned ? assigned.y-y : dy;
  const divisor = Math.max(assigned ? 12 : 30, Math.abs(tx)/68, Math.abs(ty)/68);
  const mx = tx/divisor, my = ty/divisor;
  base.setAttribute("transform", "translate(" + mx + " " + my + ")");
  const oreScale = Math.max(22,Math.abs(goal.x-x)/68,Math.abs(goal.y-y)/68);
  const targetY = active ? (goal.y-y)/oreScale : my;
  const targetX = active ? (goal.x-x)/oreScale : mx;
  orePin.setAttribute("transform", "translate(" + targetX + " " + targetY + ")");
  orePin.setAttribute("fill",hunt ? "#ff554d" : "#ffe069");
  route.setAttribute("stroke", hunt ? "#ff554d" : active ? "#ffe069" : "#65eaff");
  route.setAttribute("d", "M0 0L" + targetX + " " + targetY);
  pilot.setAttribute("transform", "rotate(" + angle*180/Math.PI + ")");
  const spanUnits = target?Math.hypot(target.x-x,target.y-y):Math.hypot(tx,ty);
  const caption = target?career.label():assigned ? "Hangar " + assigned.id : "Nave-mãe";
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
function boosting(){
  return flight==="free" && keys.has("Shift") && !keys.has("S") && !station.empty();
}
function enginePower(){
  if(flight==="launch")return lift>.3?1:0;
  if(flight!=="free" || paused || document.querySelector("dialog[open]"))return 0;
  if(boosting())return 2;
  return keys.has("W") && !keys.has("S")?1:0;
}
function moveShip(dt,thrust,side) {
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
    const bonus=fleet.boost();
    boostSpeed=boost?bonus:Math.max(0,boostSpeed-h*bonus*2.5);
    const limit=station.empty()?100:fleet.limit(mode)+(boost?bonus:0);
    const forward=thrust>0?limit:thrust*Math.min(limit,180);
    const lateral=side*Math.min(215,limit*0.75);
    const norm=Math.max(1,Math.hypot(forward,lateral)/limit);
    const sin=Math.sin(angle),cos=Math.cos(angle);
    const tx=(forward*sin+lateral*cos)/norm;
    const ty=(-forward*cos+lateral*sin)/norm;
    const dx=tx-driftX,dy=ty-driftY;
    const gap=Math.hypot(dx,dy);
    const coasting=!thrust && !side;
    const braking=tx*driftX+ty*driftY<0;
    // Corrigir o desvio lateral mais rápido que a aceleração em linha reta.
    const slip=Math.abs(tx*driftY-ty*driftX)/Math.max(1,Math.hypot(tx,ty));
    const accel=boost?Math.max(740,fleet.boost()*1.8):coasting?140:Math.max(braking?440:230,Math.min(840,slip*2.5));
    const blend=coasting?1:1-Math.exp(-h/(boost ? .16 : .42));
    const step=gap?Math.min(blend,accel*h/gap):0;
    driftX+=dx*step;
    driftY+=dy*step;
    speed=Math.hypot(driftX,driftY);
    const cap=station.empty()?100:(fleet.id()===0 && !boost?fleet.limit(1):fleet.limit(mode))+boostSpeed;
    if(speed>cap){
      driftX*=cap/speed;
      driftY*=cap/speed;
      speed=cap;
    }
    x+=driftX*h;
    y+=driftY*h;
    career.trace();
    station.burn(speed*h);
  }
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
    moveShip(dt,thrust,keys.has("E")-keys.has("Q"));
    vx = driftX;
    vy = driftY;
  }
  updateScan(dt);
  updateTower();
  if (miningAvailable() && !laser.open) {
    ore = nearestDeposit();
    if (!explainedModes && dt>0 && flight==="free" && nearBelt()) explainModes();
  }
  if (document.hidden) return;
  meter.value = auNumber(Math.round(speed));
  bar.style.width = Math.min(1, speed / (fleet.limit(1)+(boosting()?fleet.boost():0))) * 100 + "%";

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
  prepareHangars();
  for (const port of outposts) {
    port.draw(x,y,size/148,dt);
    port.track(x,y);
  }
  drawCarrier(size,dt);
  drawField(size);
  combat.objective();
  recovery.draw(size/148);
  combat.draw(size/148);
  salvage.draw(size/148);
  lostCargo.draw(size/148,dt);
  squad.draw(size/148,true);
  for(const [door,peer] of visitors)drawLandingPad(size/148,door,peer.name);
  career.guide(size/148,dt);
  if(flight==="destroyed"){ctx.restore();return}
  if (assigned) drawLandingPad(size/148);
  if(flight==="landing"){
    // Só o trecho do casco e da fumaça entre as duas folhas fica visível.
    drawLandingEffects(size/148,fleet.model(),bay,motion.t);
  }
  // O casco assenta no piso enquanto a sombra se aproxima dele.
  ctx.translate(0,size*.05*(1-lift));
  ctx.rotate(angle);
  const hull = size * fleet.flightScale(fleet.model(),lift) * (0.78 + 0.22*lift);
  ctx.scale(hull, hull);
  if (flight==="free") drawModeBorder();
  drawThruster(enginePower(),lift,fleet.model());
  drawHull();
  ctx.restore();
}
function drawThruster(power,elevation,model){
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
  if(model.image===fleet.titan){
    for(const side of [-1,1]){
      ctx.save();
      ctx.translate(side*.144,.17);
      ctx.scale(.62,.55);
      ctx.beginPath();
      ctx.moveTo(-radius,.44);ctx.lineTo(0,.44+length);ctx.lineTo(radius,.44);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}
function drawHull(){
  ctx.shadowBlur = 0;
  ctx.shadowColor = "#000c";
  ctx.shadowBlur = 3 + 12*lift;
  ctx.shadowOffsetY = 3 + 10*lift;
  ctx.drawImage(ship, -0.5, -0.5, 1, 1);
  combat.drawRobots(ctx);
}

let last = 0;
function advanceGame() {
  const now = performance.now();
  const dt = Math.min((now-last)/1000, 2);
  last = now;
  salvage.checkHour();
  recovery.expire();
  const frozen = cargo.open || paused || mapDialog.open || radio.open || laser.open || recovery.busy();
  if(recovery.busy()) recovery.tick(now);
  if (laser.open && firing) heatRock(dt);
  if (!paused && !cargo.open && !mapDialog.open && !radio.open && !station.busy()) station.tick(dt);
  combat.tick(dt,now,frozen);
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
if (!testePiratas && !testeCobre && !testPort) radio.showModal();
Promise.all([fleet.loner.decode(),fleet.tug.decode(),fleet.miner.decode(),fleet.hauler.decode(),fleet.fighter.decode(),fleet.titan.decode(),recovery.image.decode(),sky.decode(),carrier.decode(),landingDeck.decode(),rock.decode(), ...outposts.map(port=>port.hull.decode())]).then(() => {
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
if (testePiratas || testeCobre || testPort) {
  nickname = testeTransporte ? "Teste Rota Sul" : testeRaspagem ? "Teste Garra" : testePolicia ? "Teste Sentinela" : testeForja ? "Teste Vesta" : "Piloto de teste";
  document.querySelector("#pilotName").textContent = nickname;
  levels.load();
  nick.hidden = true;
  next.disabled = false;
  explainedModes = true;
  flight = "free";
  lift = 1;
  if (testeCargas) {
    document.title="Loner · Teste de cargas da Rota Sul";
    mission="complete";
    x=freight.bays[0].x;
    y=freight.bays[0].y+245;
    fleet.test(3);
    lostCargo.seed(x,y);
    updateObjective();
  } else if (testeRaspagem) {
    document.title="Loner · Teste de raspagem";
    mission="complete";
    x=scrap.x+2050;
    y=scrap.y;
    fleet.test();
    selectMode(3);
    recovery.seed(x,y);
  } else if (testPort) {
    const port=testPort;
    document.title = "Loner · Teste da "+port.name;
    mission="complete";
    copper=testeForja ? 7 : 0;
    x=port.x;
    y=port.y+450;
    updateObjective();
  } else if (testeCobre) {
    fleet.test(2);
    document.title = "Loner · Teste de mineração";
    mission = "active";
    for (const stone of deposits) stone.detected=true;
    ore=deposits[0];
    x=ore.x;
    y=ore.y+210;
    selectMode(3);
    updateObjective();
  } else {
    document.title = "Loner · Teste da missão 02";
    mission = "complete";
    combat.startHunt();
    x = combat.base.x;
    y = combat.base.y + combat.patrolRadius + 400;
    for(let i=salvage.kits();i<5;i++) salvage.addKit();
    selectMode(2);
  }
  updateTower();
}
radio.oncancel = e => e.preventDefault();
next.onclick = () => {
  if (combat.rescue()) return;
  if (modeCall) {
    modeCall = false;
    radio.close();
    return;
  }
  if (combat.briefing()) return;
  if (mission === "welcome") {
    if (!squad.join(nick.value.trim())) return;
    nickname = nick.value.trim();
    levels.load();
    document.querySelector("#pilotName").textContent = nickname;
    nick.hidden = true;
    career.begin();
    return;
  }
  radio.close();
};
function nearestDeposit() {
  const range = stone => Math.hypot(stone.x-x, stone.y-y);
  const known = deposits.filter(a=>a.detected);
  if (!known.length) return belt;
  return known.reduce((a,b) => range(a) < range(b) ? a : b);
}

function updateObjective() {
  task.querySelector("b").textContent = needsDelivery() ? "◆ Entregue 1 cobre à Luma na Forja" : "◆ Cobre para a Forja · 0/1";
}

function drawStone(g, stone, px, py, size) {
  const cell = rock.width/3;
  const row = Math.floor(stone.sprite/3);
  g.save();
  g.translate(px,py);
  g.rotate(stone.rotation || 0);
  g.drawImage(rock, (stone.sprite%3)*cell, row*cell, cell, cell,
    -size/2, -size/2, size, size);
  g.restore();
}

function drawField(size) {
  const scale = size/148;
  for (const stone of field) {
    const sx = (stone.x-x)*scale, sy = (stone.y-y)*scale;
    const side = stone.size*scale;
    if (Math.abs(sx)>width/2+side || Math.abs(sy)>height/2+side) continue;
    drawStone(ctx,stone,sx,sy,side);
    if (stone.units && stone.detected && miningAvailable() && !assigned) {
      ctx.save();
      ctx.strokeStyle = stone === ore ? "#ffe069" : "#ffe06966";
      ctx.lineWidth = 2;
      for (let i=0;i<4;i++) {
        ctx.beginPath();
        ctx.arc(sx,sy,Math.max(14,side*0.58),i*Math.PI/2+0.55,i*Math.PI/2+1.02);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  const inBelt = nearBelt();
  scanButton.hidden = !scanning && (!inBelt || mode!==3 || !miningAvailable());
  scanButton.disabled = scanning;
  scanButton.textContent = scanning ? "Varredura · "+Math.floor(scanAge/2.4*100)+"%" : "H · Varredura";
  if (scanning) {
    ctx.save();
    const r = Math.hypot(width,height)*0.56*scanAge/2.4;
    const wave=ctx.createRadialGradient(0,0,0,0,0,Math.max(1,r));
    wave.addColorStop(0,"#ffd33d00");
    wave.addColorStop(0.8,"#ffd33d08");
    wave.addColorStop(1,"#ffda4644");
    ctx.fillStyle=wave;
    ctx.strokeStyle="#ffe56a";
    ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.restore();
    hint.textContent="Analisando asteroides…";
    mine.hidden=true;
    return;
  }
  if (fleet.scraper()) {
    mine.hidden=true;
    hint.textContent="F · Saquear   /   Modo 3 e H · Raspar";
    if(mission==="complete") task.querySelector("b").textContent="Garra R1 · Metal × "+metal;
    return;
  }
  if(ship===fleet.hauler){
    mine.hidden=true;
    hint.textContent=lostCargo.status();
    if(mission==="complete")task.querySelector("b").textContent="Rota Sul C1 · Cargas "+lostCargo.count()+"/2";
    return;
  }
  if(!fleet.canMine()){
    mine.hidden=true;
    hint.textContent=(fleet.id()>=4?"V":"1")+" · Viagem   /   2 · Batalha";
    if(mission==="complete")task.querySelector("b").textContent=fleet.name()+" · Porão "+salvage.used()+"/"+capacity;
    return;
  }
  if(ore.detected && oreDistance()<=320 && ore.units>salvage.room("Cobre")){
    mine.hidden=true;
    hint.textContent="Libere espaço para "+ore.units+" cobres.";
    return;
  }
  if (inBelt && ore===belt && miningAvailable() && !needsDelivery()) {
    hint.textContent=mode===3 ? "Procure veios de cobre" : "3 · Ativar mineração";
    mine.hidden=true;
    return;
  }
  if (needsDelivery()) {
    hint.textContent = nearCarrier() ? "H · Solicitar atracagem" : mode===3 ? "1 · Voltar ao modo de viagem" : "Volte à nave-mãe · " + formatRange(Math.hypot(x-home.x,y-home.y));
    mine.hidden = !canMine();
    return;
  }
  if (!deposits.length) {
    hint.textContent = "Nenhum veio de cobre detectado";
    mine.hidden = true;
    return;
  }
  if (mission === "complete") {
    task.querySelector("b").textContent = "✓ Trabalho concluído · Porão " + salvage.used() + "/" + capacity;
    if (oreDistance()>320 || !salvage.room("Cobre")) {
      hint.textContent = !salvage.room("Cobre") ? "Porão cheio" : "I · Inventário";
      mine.hidden = true;
      return;
    }
  } else if (mission !== "active" && mission!=="company") return;
  const near = canMine();
  const message = formatRange(oreDistance()) + " · " + (near ? "Cobre × "+ore.units : inMiningRange() ? "3 · Ativar mineração" : "Siga o losango amarelo");
  if (hint.textContent !== message) hint.textContent = message;
  mine.hidden = !near;
}

const abort = document.querySelector("#abort");
const sample = document.querySelector("#sample").getContext("2d");
const timer = document.querySelector("#timer");
const gauge = document.querySelector("#gauge");
const cutResult = document.querySelector("#cutResult");
let resultTimeout, learnedCut=false, teaching=false;
const lessonKey = () => "loner.copper.v1."+nickname.toLowerCase()+career.scope();
let charge = 0;
const zone = document.querySelector("#zone");
let firing = false, beam = false, temperature = 20, elapsed = 0, cut = 0;
let pointerId = null, aim = null, aligned = false, travel = 0;
let keyCharging = false, hoverPoint = null;
const endpoints = [
  [[146,175],[270,59]],
  [[150,158],[267,75]],
  [[156,162],[265,70]]
];
let path = [], bands = [];
function randomizeCut() {
  const [[x0,y0],[x1,y1]]=endpoints[ore.oreSprite];
  const dx=x1-x0, dy=y1-y0, length=Math.hypot(dx,dy);
  // Reta, arco ou S suave. A variação lateral é pequena até no veio mais estreito.
  const shape=Math.floor(Math.random()*3);
  const bend=(Math.random()<0.5 ? -1 : 1)*(6+Math.random()*4);
  const tilt=Math.random()*12-6;
  const start=0.02+Math.random()*0.06, end=0.98-Math.random()*0.06;
  path=Array.from({length:17},(_,i)=>{
    const t=i/16, along=start+(end-start)*t;
    const offset=tilt*(2*t-1)+bend*Math.sin(shape*Math.PI*t)/(shape || 1);
    return [x0+dx*along-dy*offset/length,y0+dy*along+dx*offset/length];
  });
  if (Math.random()<0.5) path.reverse();
  bands=teaching ? [260,480] : [240+Math.random()*70,450+Math.random()*60];
  if (!teaching && Math.random()<0.5) bands.reverse();
}
const targetHeat = () => bands[cut<0.5 ? 0 : 1];
function cutPosition() {
  const n = path.length-1;
  const segment = Math.min(n-1,Math.floor(cut*n+1e-8));
  const f = cut*n-segment;
  const [px,py] = path[segment].map((v,i)=>v+(path[segment+1][i]-v)*f);
  return {points:path,segment,px,py};
}
function drawCut() {
  const g = sample;
  const {points,segment,px,py} = cutPosition();
  g.save();
  g.setTransform(3,0,0,3,-210,0);
  g.clearRect(70,0,280,220);
  drawStone(g,{sprite:ore.oreSprite},210,110,219);
  g.lineJoin = "round";
  g.lineCap = "round";
  g.beginPath();
  for (const [u,v] of points) g.lineTo(u,v);
  g.strokeStyle = "#8efbff";
  g.setLineDash([3,5]);
  g.lineWidth = 2;
  g.stroke();
  g.setLineDash([]);
  if (cut<0.5) {
    g.save();
    g.translate(...points[(points.length-1)/2]);
    g.rotate(Math.PI/4);
    g.fillStyle="#112636";
    g.fillRect(-3,-3,6,6);
    g.strokeRect(-3,-3,6,6);
    g.restore();
  }
  g.beginPath();
  for(let i=0;i<=segment;i++) g.lineTo(...points[i]);
  g.lineTo(px,py);
  g.shadowColor = "#ff6a08";
  g.shadowBlur = 16;
  g.lineWidth = 4;
  g.strokeStyle = "#ffb646";
  g.stroke();
  if (beam && aim) {
    const [ax,ay] = aim;
    g.beginPath();
    g.moveTo(34,220);
    g.lineTo(ax,ay);
    g.strokeStyle = aligned ? "#ffb646" : "#ff5047";
    g.stroke();
    g.strokeStyle = "white";
    g.lineWidth = 1.7;
    g.stroke();
    for(let i=0;i<14;i++) {
      const r = (elapsed*90+i*13)%35;
      const a = i*2.4;
      g.fillStyle = "#ffda81";
      g.fillRect(ax+r*Math.cos(a),ay+r*Math.sin(a),2,2);
    }
  }
  g.shadowColor = temperature>650 ? "red" : "#54faff";
  g.strokeStyle = temperature>650 ? "#ff7047" : "#8efbff";
  g.lineWidth = 2.5;
  if (gauge.classList.contains("ready") && aligned) g.strokeStyle="#6affca";
  if (!beam) {
    g.fillStyle="#8efbff";
    g.beginPath();
    g.arc(px,py,3,0,Math.PI*2);
    g.fill();
  }
  g.beginPath();
  g.arc(px,py,9,0,Math.PI*2);
  g.stroke();
  g.restore();
}
function coachCut(low,ready) {
  if (!teaching) return;
  let tip;
  if (!beam) tip = "Posicione o mouse no círculo azul e segure E ou o botão esquerdo.";
  else if (temperature>low+200) tip = "Solte o botão ou a tecla e espere a agulha voltar à faixa.";
  else if (!aligned) tip = "Volte com o mouse ao círculo. É dali que o corte continua.";
  else if (!ready) tip = (cut>=0.5 ? "A faixa mudou! " : "")+"Segure para aquecer até a agulha entrar na faixa azul.";
  else if (temperature>low+155 && (keyCharging || pointerId!==null))
    tip = "Solte para esfriar e continue seguindo a linha enquanto a faixa estiver verde.";
  else if (!keyCharging && pointerId===null && charge<0.35)
    tip = "Segure E ou o botão esquerdo para recarregar o laser.";
  else tip = cut>=0.5 ? "Siga até a ponta do pontilhado para coletar o cobre." :
    "Faixa verde! Siga o pontilhado devagar até o losango e pare ali. A faixa vai mudar.";
  if (feedback.textContent!==tip) feedback.textContent=tip;
}
function showHeat() {
  timer.value=copperTimeLimit-elapsed;
  timer.classList.toggle("urgent",timer.value<6);
  needle.style.left = Math.min(100,temperature/8)+"%";
  const low = targetHeat();
  zone.style.left = low/8+"%";
  const ready=temperature>=low && temperature<=low+200;
  gauge.classList.toggle("ready",ready);
  gauge.setAttribute("aria-valuenow",Math.round(temperature));
  coachCut(low,ready);
  drawCut();
}

function startMining() {
  if (!canMine() || laser.open) return;
  stopShip();
  redraw = true;
  keys.clear();
  controls.forEach(el => el.classList.remove("active"));
  temperature = 20;
  elapsed = cut = 0;
  if (!testeCobre && !learnedCut) {
    try { learnedCut=pilotStore.getItem(lessonKey())==="1"; } catch {}
  }
  teaching=!learnedCut;
  feedback.hidden=!teaching;
  if (!teaching) feedback.textContent="";
  timer.hidden=teaching;
  cutResult.hidden=true;
  randomizeCut();
  releaseBeam();
  showHeat();
  laser.showModal();
}
mine.onclick = startMining;
abort.onclick = () => laser.close();
laser.oncancel = e => { if (firing && !teaching) e.preventDefault(); };
function cursorPoint(e) {
  const box = sample.canvas.getBoundingClientRect();
  return [70+(e.clientX-box.left)*280/box.width,(e.clientY-box.top)*220/box.height];
}
function releaseBeam() {
  charge = 0;
  keyCharging=false;
  hoverPoint=null;
  pointerId = aim = null;
  beam = aligned = false;
  travel = 0;
}
function chargeWithKey() {
  const {px,py}=cutPosition();
  const point=hoverPoint || [px,py];
  const onPath=Math.hypot(point[0]-px,point[1]-py)<=12;
  if (!beam && !onPath) return;
  keyCharging=true;
  aim=point;
  aligned=onPath;
  charge=Math.max(charge,0.08);
  firing=beam=true;
  abort.disabled=!teaching;
}
sample.canvas.onpointerdown = e => {
  if (!ore.units || pointerId !== null || e.button !== 0) return;
  const {px,py} = cutPosition();
  const point = cursorPoint(e);
  const onPath = Math.hypot(point[0]-px,point[1]-py)<=12;
  if (!beam && !onPath) return;
  sample.canvas.setPointerCapture(e.pointerId);
  pointerId = e.pointerId;
  aim = point;
  aligned = onPath;
  charge = Math.max(charge,0.08);
  firing = beam = true;
  abort.disabled = !teaching;
};
sample.canvas.onpointermove = e => {
  hoverPoint=cursorPoint(e);
  if (!beam || (pointerId !== null && pointerId !== e.pointerId)) return;
  const previous = aim;
  aim = hoverPoint;
  const {points,segment,px,py} = cutPosition();
  const dx = aim[0]-px, dy = aim[1]-py;
  const distance = Math.hypot(dx,dy);
  if (!aligned) {
    aligned = distance <= 11;
    return;
  }
  if (distance>17) {
    aligned = false;
    return;
  }
  const low = targetHeat();
  if (temperature<low || temperature>low+200) return;
  // Só conta o deslocamento real ao longo do trecho atual do veio.
  const [u,v] = points[segment], [a,b] = points[segment+1];
  const length = Math.hypot(a-u,b-v);
  const project = (x,y) => ((a-u)*x+(b-v)*y)/length;
  const forward = project(aim[0]-previous[0],aim[1]-previous[1]);
  if (forward <= 0) return;
  const advance = Math.min(travel,project(dx,dy));
  if (advance <= 0) return;
  travel -= advance;
  const n = points.length-1;
  const limit = cut<0.5 ? 0.5 : 1;
  const [tx,ty] = points[n*limit];
  cut = Math.min(limit,cut+advance/(n*length));
  if (limit-cut<0.03 && Math.hypot(aim[0]-tx,aim[1]-ty)<6) cut=limit;
  if (cut===1) finishAttempt(true);
};
function stopCharging(e) {
  if (e.pointerId === pointerId) pointerId = null;
}
sample.canvas.onpointerup = stopCharging;
sample.canvas.onpointercancel = stopCharging;
sample.canvas.onlostpointercapture = stopCharging;
sample.canvas.onpointerleave = () => {
  hoverPoint=null;
  if (pointerId === null) aligned = false;
};
sample.canvas.oncontextmenu = e => e.preventDefault();
addEventListener("blur",()=>{ pointerId = null; keyCharging=false; });

function heatRock(dt) {
  if (!teaching) {
    dt = Math.min(dt,copperTimeLimit-elapsed);
    elapsed += dt;
  }
  const charging = keyCharging || pointerId !== null;
  if (beam) {
    charge = Math.max(0,Math.min(1,charge+dt*(charging ? 0.85 : -0.25)));
    if (!charge) releaseBeam();
  }
  const heating = ore.heat*(temperature<targetHeat() ? 1 : 0.12);
  temperature = Math.max(20,temperature+dt*(charging ? heating : beam ? -95 : -155));
  if (teaching) temperature=Math.min(temperature,760);
  const low = targetHeat();
  const safe = temperature>=low && temperature<=low+200;
  travel = safe && beam && aligned ? Math.min(12,travel+dt*78) : 0;
  showHeat();
  if (cut>=1 || temperature>=800 || elapsed>=copperTimeLimit) finishAttempt(cut>=1);
}

function finishAttempt(success) {
  firing = false;
  releaseBeam();
  abort.disabled = false;
  const yieldCount=ore.units;
  ore.units = 0;
  if (success) {
    copper+=yieldCount;
    if(ore.starter)career.finish(2);
    else if(yieldCount>0)levels.gain(2,40);
    learnedCut=true;
    if (!testeCobre) {
      try { pilotStore.setItem(lessonKey(),"1"); } catch {}
    }
  }
  cutResult.textContent=success ? "+"+yieldCount+" cobre" : (temperature>=800 ? "Superaquecimento" : "Tempo esgotado")+" · Veio perdido";
  cutResult.hidden=false;
  clearTimeout(resultTimeout);
  resultTimeout=setTimeout(()=>cutResult.hidden=true,2400);
  redraw = true;
  if (mission==="active") updateObjective();
  if(!success && ore.starter && career.active()){
    ore.units=yieldCount;
    cutResult.textContent="Tente novamente no mesmo veio";
    laser.close();
    return;
  }
  deposits.splice(deposits.indexOf(ore),1);
  ore.detected=false;
  pendingOre.push(Date.now()+(40+Math.random()*50)*60000);
  laser.close();
}

laser.onclose = () => {
  firing=false;
  releaseBeam();
  ore = nearestDeposit();
  redraw = true;
};

function completeJob() {
  if (!station.inside() || !needsDelivery()) return;
  copper -= jobTarget;
  mission = "complete";
  orePin.setAttribute("visibility", "hidden");
  task.querySelector("b").textContent = "✓ Trabalho concluído";
  hint.textContent = "Cobre entregue aos Oris · " + jobTarget;
  greeting.textContent = "Bom apetite, " + nickname + "!";
  speech.textContent = "Obrigada por trazer o cobre, " + nickname + "! Pode deixar aqui na bancada. Já acertei o aluguel da Loner E90 e reservei seu jantar. Pegue sua sopa grátis no restaurante à direita. Aqui você pode vender o cobre que sobrar.";
  combat.thanks();
  next.textContent = "Ouvir o chamado de socorro";
  keys.clear();
  turnTime = 0;
  controls.forEach(el => el.classList.remove("active"));
  radio.showModal();
}


