"use strict";

const canvas = document.querySelector("canvas");
const testePiratas = !squad.online && new URLSearchParams(location.search).get("teste")==="piratas";
const ctx = canvas.getContext("2d");
const cameraZoom = 0.58;
const effects = {};
for (const name of ["torre","pouso","partida","viagem","batalha","mineracao"]) {
  const sound = new Audio("audio/wav/"+name+".wav");

  sound.preload = "auto";
  sound.volume = 0.45;
  sound.preservesPitch = false;
  effects[name] = sound;
}
function playSound(name) {
  const sound = effects[name];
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
function mixEffects(frozen) {
  const engine = !frozen && (flight==="launch" && lift>0.25 ||
    flight==="free" && (keys.has("W")!==keys.has("S") || keys.has("Q")!==keys.has("E")));
  const drilling = laser.open && beam && document.hasFocus();
  fadeLoop(effects.motor,engine ? 0.65 : 0,0.88+Math.min(1,Math.abs(speed)/420)*0.5);
  fadeLoop(effects.laser,drilling ? 0.22+0.32*charge : 0,0.9+temperature/1800);
  for (const name of ["torre","pouso","partida","viagem","batalha","mineracao"]) {
    const sound = effects[name];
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
  fadeLoop(effects.motor,0,1);
  fadeLoop(effects.laser,0,1);
});
const ship = new Image(), sky = new Image(), carrier = new Image();
carrier.src = "imagens/naves/nave-mae.png";
const carrierRatio = 14.4;
const carrierSpan = carrierRatio * 148;
const home = {x: -682, y: 0};
const base = document.querySelector("#base");
const pilot = document.querySelector("#pilot");
const route = document.querySelector("#route");
const distance = document.querySelector("#distance");
ship.src = "imagens/naves/nave-inicial-corrigida.png";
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
  a.units=1;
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
const initialCount = 2+Math.floor(squad.random()*3);
for(let i=0;i<initialCount;i++) placeCopper();
let ore = belt;
let mission = "welcome", copper = 0;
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
const capacity = 10;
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
const oreDistance = () => Math.hypot(ore.x-x, ore.y-y);
const miningAvailable = () => deposits.length>0 && (mission === "active" || mission === "complete") && salvage.used()<capacity;
const inMiningRange = () => ore.detected && ore.units && !scanning && miningAvailable() && flight === "free" && !assigned && oreDistance() <= 320;
const canMine = () => mode === 3 && inMiningRange();
const modes = document.querySelector("#modes");
const modeButtons = [...modes.querySelectorAll("button")];
let mode = 1, explainedModes = false, modeCall = false;
let scanning = false, scanAge = 0;
const scanButton = document.querySelector("#scan");
const nearBelt = () => field.some(a=>Math.hypot(a.x-x,a.y-y)<440);
function startScan() {
  if (scanning || paused || flight!=="free" || mode!==3 || !nearBelt()) return;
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
const guideToOre = () => miningAvailable() && !needsDelivery() && !assigned;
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
}
let turnTime = 0;
let turnDirection = 0;
const tower = document.querySelector("#tower");
// Centros dos seis hangares no desenho da nave-mãe.
const bays = [[257,495],[250,635],[244,790],[997,495],[1004,635],[1010,790]].map(([u,v],i) => ({
  id:i+1, x:home.x+(u/1254-0.5)*carrierSpan, y:home.y+(v/1254-0.5)*carrierSpan
}));
let bay = bays[4], assigned = null, flight = "docked", lift = 0;
let motion;
x = bay.x;
y = bay.y;
const nearCarrier = () => Math.hypot(x-home.x,y-home.y) <= 1450;
const padRange = () => Math.hypot(assigned.x-x,assigned.y-y);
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
  if (flight !== "free" || !nearCarrier()) return;
  if (!assigned) {
    playSound("torre");
    assigned = bays[Math.floor(Math.random()*bays.length)];
  } else if (padRange() <= 300) {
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
  const beforeLaunch = mission !== "active" && mission !== "complete";
  if (free && !nearCarrier()) assigned = null;
  tower.hidden = beforeLaunch || (free && !nearCarrier());
  tower.disabled = !free && flight !== "docked";
  const name = "Hangar " + (assigned || bay).id;
  let message = "H · Solicitar atracagem";
  if (flight === "launch") message = "Loner E90 · Decolagem do " + name;
  else if (flight === "landing") message = "Loner E90 · Atracagem automática no " + name;
  else if (flight === "docked") message = "Atracada · " + name;
  else if (assigned) {
    message = "Atracagem autorizada · " + name + " · " + formatRange(padRange()) + "\n" +
      (padRange() <= 300 ? "H · Iniciar atracagem" : "Aproxime-se até 0,300 UA · H para cancelar");
  }
  if (tower.textContent !== message) tower.textContent = message;
  task.hidden = !free || !!assigned || beforeLaunch;
  orePin.setAttribute("visibility", (guideToOre() || combat.tracking()) ? "visible" : "hidden");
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
    const p = smooth((t-0.7)/3.3);
    const lane = home.x + (bay.id <= 3 ? -682 : 682) + squad.offset();
    x = bay.x + (lane-bay.x)*p;
    y = bay.y + (home.y-1200-bay.y)*p;
    if (t >= 4) flight = "free";
  } else {
    const p = smooth(t/2.2);
    angle = motion.angle*(1-smooth(t/1.4));
    x = motion.x + (bay.x-motion.x)*p;
    y = motion.y + (bay.y-motion.y)*p;
    lift = 1-smooth((t-1.8)/1.4);
    if (t >= 3.2) {
      assigned = null;
      flight = "docked";
      station.enter();
    }
  }
}
function drawLandingPad(scale) {
  ctx.save();
  ctx.translate((assigned.x-x)*scale,(assigned.y-y)*scale);
  const r = scale*102;
  ctx.strokeStyle = "#60fff2";
  ctx.lineWidth = 3;
  ctx.shadowBlur = 10;
  ctx.shadowColor = "#00efff";
  ctx.setLineDash([12,5]);
  ctx.lineDashOffset = -time*22;
  ctx.strokeRect(-r,-r,2*r,2*r);
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#031627ef";
  ctx.fillRect(-44,-r-28,88,23);
  ctx.fillStyle = "#82ffff";
  ctx.font = "bold 13px Arial";
  ctx.textAlign = "center";
  ctx.fillText("Hangar "+assigned.id,0,-r-12);
  ctx.restore();
}

function resize() {
  if (mapDialog.open) drawMap();
  redraw = true;
  width = innerWidth;
  height = innerHeight;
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
  const hunt = known && combat.tracking();
  const active = hunt || guideToOre();
  const goal = hunt ? combat.base : ore;
  const destination = assigned || home;
  const mate=squad.peer();
  const [mx,my]=mate?.state||[x,y];
  const points=[{x,y},{x:mx,y:my},destination];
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
  if (assigned) {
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
  if (known) {
    const px=mapX(combat.base.x),py=(combat.base.y-(top+bottom)/2)*zoom;
    g.fillStyle="#ff574f";g.fillRect(px-6,py-6,12,12);
    label("Base pirata",px,py-17,"#ff9181");
  }
  if (active && !hunt) {
    drawStone(g,ore,mapX(goal.x),oy,36);
    label(ore===belt ? "Asteroides" : "Cobre",mapX(goal.x),oy-23,"#ffe069");
  }
  if(mate?.state){
    const sx=mapX(mx),sy=(my-(top+bottom)/2)*zoom;
    g.fillStyle="#62ffef";g.beginPath();g.arc(sx,sy,6,0,2*Math.PI);g.fill();
    label(mate.name,sx,sy-15,"#62ffef");
  }
  const direction = by > py ? 1 : -1;
  label(assigned ? "Hangar "+assigned.id : "Nave-mãe",bx,by+direction*32+4,"#69ecff");
  label("Você",mapX(x),py+(active ? 32 : -direction*28+4),"#ffae62");
  g.textAlign = "left";
  g.font = "12px Arial";
  label("Grade · " + formatRange(spanUnits),-w/2+12,-h/2+19,"#afc6df");
  document.querySelector("#range").textContent = assigned ? "Hangar " + assigned.id + " · " + formatRange(padRange()) : "Nave-mãe · " + distance.textContent;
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
  if (station.busy()) return;
  if (e.code === "KeyI" && !mapDialog.open) return toggleCargo();
  if (e.code === "KeyR" && !paused && !mapDialog.open && (cargo.open || flight==="free")) return salvage.repair();
  if (cargo.open) return;
  if (station.inside()) return station.key(e);
  if (e.code === "KeyM") return toggleMap();
  if (mapDialog.open) return;
  if (e.code==="Tab" && mode===2 && flight==="free" && !paused) {
    e.preventDefault();
    return combat.selectNearest();
  }
  if (modeKey && flight==="free" && !paused) return selectMode(Number(modeKey[1]));
  if (e.code === "KeyP") togglePause();
  if (e.code === "KeyH") {
    if (mode===3 && nearBelt()) startScan();
    else contactTower();
  }
  if (e.code === "KeyF" && !paused && !salvage.openNearby() && canMine()) startMining();
  if (/^Key[WASDQE]$/.test(e.code)) press(e.code[3], true);
});
addEventListener("keyup", e => {
  if (e.code==="KeyE") keyCharging=false;
  press(e.code.slice(3), false);
});
addEventListener("blur", releaseControls);
document.querySelector("#pause").onclick = togglePause;
document.querySelector("#resume").onclick = togglePause;
document.querySelector("#full").onclick = () => document.fullscreenElement
  ? document.exitFullscreen() : document.documentElement.requestFullscreen();

const wrap = (n, size) => ((n % size) + size) % size;
function drawCarrier(playerSize) {
  const dx = home.x - x, dy = home.y - y;
  const scale = playerSize / 148;
  const side = playerSize * carrierRatio;
  ctx.drawImage(carrier, dx*scale - side/2, dy*scale - side/2, side, side);

  // Mantém o marcador na borda quando a nave-mãe sai do alcance.
  const hunt = combat.tracking();
  const active = hunt || guideToOre();
  const goal = hunt ? combat.base : ore;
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
  const spanUnits = Math.hypot(tx, ty);
  const caption = assigned ? "Hangar " + assigned.id : "Nave-mãe";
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
    const limit=station.empty()?100:mode===3?130:mode===2?300:420;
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
    const accel=coasting?140:Math.max(braking?440:230,Math.min(840,slip*2.5));
    const blend=coasting?1:1-Math.exp(-h/0.42);
    const step=gap?Math.min(blend,accel*h/gap):0;
    driftX+=dx*step;
    driftY+=dy*step;
    speed=Math.hypot(driftX,driftY);
    if(station.empty() && speed>limit){
      driftX*=limit/speed;
      driftY*=limit/speed;
      speed=limit;
    }
    x+=driftX*h;
    y+=driftY*h;
    station.burn(speed*h);
  }
}

function fly(dt) {
  time += dt;
  let vx = 0, vy = 0, thrust = 0;
  if (flight !== "free") {
    const oldX = x, oldY = y;
    updateManeuver(dt);
    if (dt > 0) {
      vx = (x-oldX)/dt;
      vy = (y-oldY)/dt;
      speed = flight === "free" ? 0 : Math.hypot(vx,vy);
    }
    thrust = flight === "launch" && lift > 0.3 ? 1 : 0;
  } else {
    thrust = keys.has("W") - keys.has("S");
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
  bar.style.width = Math.min(1, speed / 420) * 100 + "%";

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
  const size = cameraZoom * Math.min(148, width*0.23, height*0.18) * (1 + 0.38*(1-lift));
  ctx.imageSmoothingQuality = "high";
  drawCarrier(size);
  drawField(size);
  combat.objective();
  combat.draw(size/148);
  salvage.draw(size/148);
  squad.draw(size/148);
  if (assigned) drawLandingPad(size/148);
  ctx.rotate(angle);
  const hull = size * (0.78 + 0.22*lift);
  ctx.scale(hull, hull);
  if (flight==="free") drawModeBorder();
  const length = thrust > 0 ? 0.42 + 0.05*Math.sin(time*47) : 0.08;
  const flame = ctx.createLinearGradient(0, 0.44, 0, 0.44+length);
  flame.addColorStop(0, "#fff");
  flame.addColorStop(0.26, "#00faff");
  flame.addColorStop(1, "#0088ff00");
  ctx.fillStyle = flame;
  ctx.shadowColor = "#00eaff";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(-0.065, 0.44);
  ctx.lineTo(0, 0.44+length);
  ctx.lineTo(0.065, 0.44);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowColor = "#000c";
  ctx.shadowBlur = 3 + 12*lift;
  ctx.shadowOffsetY = 3 + 10*lift;
  ctx.drawImage(ship, -0.5, -0.5, 1, 1);
  combat.drawRobots(ctx);
  ctx.restore();
}

let last = 0;
function advanceGame() {
  const now = performance.now();
  const dt = Math.min((now-last)/1000, 2);
  last = now;
  salvage.checkHour();
  const frozen = cargo.open || paused || mapDialog.open || radio.open || laser.open;
  if (laser.open && firing) heatRock(dt);
  if (!paused && !cargo.open && !mapDialog.open && !radio.open && !station.busy()) station.tick(dt);
  combat.tick(dt,now,frozen);
  if (!station.inside() && (!frozen || redraw)) fly(frozen ? 0 : dt);
  squad.publish(now);
  mixEffects(frozen || station.inside());
  redraw = false;
}
function frame() {
  if (!document.hidden) advanceGame();
  requestAnimationFrame(frame);
}
if (!testePiratas) radio.showModal();
Promise.all([ship.decode(), sky.decode(), carrier.decode(), rock.decode()]).then(() => {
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
if (testePiratas) {
  document.title = "Loner · Teste da missão 02";
  nickname = "Piloto de teste";
  document.querySelector("#pilotName").textContent = nickname;
  nick.hidden = true;
  next.disabled = false;
  mission = "complete";
  explainedModes = true;
  combat.startHunt();
  flight = "free";
  lift = 1;
  x = combat.base.x;
  y = combat.base.y + combat.patrolRadius + 400;
  for(let i=salvage.kits();i<5;i++) salvage.addKit();
  selectMode(2);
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
    mission = "rental";
    nickname = nick.value.trim();
    document.querySelector("#pilotName").textContent = nickname;
    nick.hidden = true;
    greeting.textContent = "Prazer em te conhecer!";
    next.focus();
    speech.textContent = "Ouvi um ronco daqui, " + nickname + ". Por um segundo achei que fosse o motor da nave! Vocês, humanos, precisam comer todo dia, né? Se quiser ganhar o jantar, sei de um serviço na Forja.";
    next.textContent = "Tem algum trabalho pra mim?";
    return;
  }
  if (mission === "rental") {
    mission = "story";
    greeting.textContent = "Seu primeiro trabalho";
    speech.textContent = "A Forja precisa de uma unidade de cobre pra consertar um painel. O pagamento dá pra cobrir o aluguel da nave e ainda sobra pra uma refeição quente.";
    next.textContent = "E que nave eu vou pilotar?";
    return;
  }
  if (mission === "story") {
    mission = "briefing";
    greeting.textContent = "01 · Cobre para a Forja";
    speech.textContent = "A Loner E90. É uma das naves que os Oris alugam aqui no hangar. Ela é Tier E em mineração e Tier E em batalha. Tem cobre no campo de asteroides ao norte. Quando voltar, me encontra aqui na Forja. Só preciso de uma unidade. O resto é seu.";
    next.textContent = "Aceitar missão";
    return;
  }
  if (mission === "briefing") {
    mission = "active";
    launch();
    updateObjective();
    orePin.setAttribute("visibility", "visible");
    task.hidden = false;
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
    if (oreDistance()>320 || salvage.used()>=capacity) {
      hint.textContent = salvage.used()>=capacity ? "Porão cheio" : "I · Inventário";
      mine.hidden = true;
      return;
    }
  } else if (mission !== "active") return;
  const near = canMine();
  const message = formatRange(oreDistance()) + " · " + (near ? "Cobre × 1" : inMiningRange() ? "3 · Ativar mineração" : "Siga o losango amarelo");
  if (hint.textContent !== message) hint.textContent = message;
  mine.hidden = !near;
}

const pulse = document.querySelector("#pulse");
const abort = document.querySelector("#abort");
const sample = document.querySelector("#sample").getContext("2d");
const stock = document.querySelector("#stock");
const temp = document.querySelector("#temp");
const timer = document.querySelector("#timer");
const stable = document.querySelector("#stable");
const hold = document.querySelector("#hold");
const chargeBar = document.querySelector("#charge");
const chargeValue = document.querySelector("#chargeValue");
let charge = 0;
const zone = document.querySelector("#zone");
let firing = false, beam = false, temperature = 20, elapsed = 0, cut = 0;
let pointerId = null, aim = null, aligned = false, travel = 0;
let keyCharging = false, hoverPoint = null;
const templates = [
  [[146,175],[174,148],[187,123],[220,109],[240,85],[270,59]],
  [[150,158],[169,139],[201,136],[224,108],[245,104],[267,75]],
  [[156,162],[181,148],[197,116],[226,104],[238,82],[265,70]]
];
let path = [], bands = [];
function randomizeCut() {
  // Mantém os pontos no interior de cada silhueta.
  const anchors = templates[ore.oreSprite];
  const segments = 5+Math.floor(Math.random()*4);
  const style = Math.floor(Math.random()*4);
  const sign = Math.random()<0.5 ? -1 : 1;
  const amplitude = ore.oreSprite===0 ? 8 : 14;
  path = Array.from({length:segments+1},(_,i)=>{
    const t = i/segments;
    const k = Math.min(4,Math.floor(t*5));
    const curve = [Math.sin(t*Math.PI*2), i%2 ? 1 : -1,
      Math.sin(t*Math.PI), Math.sin(t*3*Math.PI)][style];
    const offset = (curve*sign*0.78+Math.random()*0.44-0.22)*amplitude;
    return anchors[k].map((v,j)=>v+(anchors[k+1][j]-v)*(t*5-k)+offset);
  });
  if (Math.random()<0.5) path.reverse();
  bands = [240+Math.floor(Math.random()*11)*10,430+Math.floor(Math.random()*11)*10];
  if (Math.random()<0.5) bands.reverse();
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
  g.scale(2,2);
  g.clearRect(0,0,420,220);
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
  if (cut === 0 && !beam) {
    g.fillStyle = "#8efbff";
    g.font = "bold 12px Arial";
    g.textAlign = px<210 ? "right" : "left";
    g.fillText("INÍCIO",px+(px<210 ? -15 : 15),py+4);
  }
  g.beginPath();
  g.arc(px,py,9,0,Math.PI*2);
  g.stroke();
  g.restore();
}
function showHeat() {
  timer.textContent = "Tempo · "+(copperTimeLimit-elapsed).toFixed(1).replace(".",",")+" s";
  stable.textContent = "Corte · "+Math.floor(cut*100)+"%";
  hold.value = cut;
  chargeBar.value = charge;
  chargeValue.textContent = Math.ceil(charge*100)+"%";
  temp.textContent = Math.floor(temperature)+" °C";
  needle.style.left = Math.min(100,temperature/8)+"%";
  const low = targetHeat();
  zone.style.left = low/8+"%";
  zone.style.width = "25%";
  drawCut();
}

function startMining() {
  if (!canMine() || laser.open || salvage.used()>=capacity) return;
  stopShip();
  redraw = true;
  keys.clear();
  controls.forEach(el => el.classList.remove("active"));
  temperature = 20;
  elapsed = cut = 0;
  randomizeCut();
  releaseBeam();
  pulse.textContent = "Laser em espera";
  stock.textContent = "Cobre × 1  ·  Porão "+salvage.used()+" / "+capacity;
  feedback.textContent = "Comece pelo círculo azul. A faixa muda na metade.";
  showHeat();
  laser.showModal();
}
mine.onclick = startMining;
abort.onclick = () => laser.close();
laser.oncancel = e => { if (firing) e.preventDefault(); };
function cursorPoint(e) {
  // O canvas usa object-fit: contain e pode ter margens internas.
  const box = sample.canvas.getBoundingClientRect();
  const scale = Math.min(box.width/420,box.height/220);
  return [210+(e.clientX-box.left-box.width/2)/scale,
    110+(e.clientY-box.top-box.height/2)/scale];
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
  if (!beam && !onPath) {
    feedback.textContent="Posicione o mouse no círculo azul e segure E.";
    return;
  }
  keyCharging=true;
  aim=point;
  aligned=onPath;
  charge=Math.max(charge,0.08);
  firing=beam=true;
  abort.disabled=true;
}
sample.canvas.onpointerdown = e => {
  if (!ore.units || pointerId !== null || e.button !== 0) return;
  const {px,py} = cutPosition();
  const point = cursorPoint(e);
  const onPath = Math.hypot(point[0]-px,point[1]-py)<=12;
  if (!beam && !onPath) {
    feedback.textContent = "No círculo, clique ou segure E para começar.";
    return;
  }
  sample.canvas.setPointerCapture(e.pointerId);
  pointerId = e.pointerId;
  aim = point;
  aligned = onPath;
  charge = Math.max(charge,0.08);
  firing = beam = true;
  abort.disabled = true;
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
    aligned = distance <= 6;
    return;
  }
  if (distance>13) {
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
  cut = Math.min((segment+1)/n,cut+advance/(n*length));
  if (cut>0.995 && Math.hypot(aim[0]-a,aim[1]-b)<7) cut=1;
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
  dt = Math.min(dt,copperTimeLimit-elapsed);
  elapsed += dt;
  const charging = keyCharging || pointerId !== null;
  if (beam) {
    charge = Math.max(0,Math.min(1,charge+dt*(charging ? 0.85 : -0.25)));
    if (!charge) releaseBeam();
  }
  const heating = ore.heat*(temperature<targetHeat() ? 1 : 0.32);
  temperature = Math.max(20,temperature+dt*(charging ? heating : beam ? -95 : -155));
  const low = targetHeat();
  const safe = temperature>=low && temperature<=low+200;
  travel = safe && beam && aligned ? Math.min(5,travel+dt*55) : 0;
  feedback.textContent = !beam ? "Recarregue no círculo azul." :
    temperature>low+200 ? (charging ? "Solte para esfriar!" : "Aguarde a faixa azul.") :
    !aligned ? "Devagar! Volte ao círculo azul." :
    safe ? "Siga o pontilhado devagar." : "Aqueça até a faixa azul.";
  pulse.textContent = charging ? "Carregando" : beam ? "Laser ativo" : "Sem potência";
  showHeat();
  if (cut>=1 || temperature>=800 || elapsed>=copperTimeLimit) finishAttempt(cut>=1);
}

function finishAttempt(success) {
  firing = false;
  releaseBeam();
  abort.disabled = false;
  pulse.textContent = "Rocha esgotada";
  ore.units = 0;
  if (success) copper++;
  feedback.textContent = success ? "Corte completo! +1 cobre" :
    (temperature>=800 ? "Superaquecimento" : "Tempo esgotado")+" · 1 cobre perdido";
  stock.textContent = "Porão · "+salvage.used()+" / "+capacity;
  showHeat();
  redraw = true;
  if (mission==="active") updateObjective();
  deposits.splice(deposits.indexOf(ore),1);
  ore.detected=false;
  pendingOre.push(Date.now()+(40+Math.random()*50)*60000);
  abort.focus();
}

laser.onclose = () => {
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


