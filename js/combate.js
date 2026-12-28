const combat=(()=>{
  const world=createBattle(pilotStore),base=world.base;
  const viper=new Image();
  viper.src="imagens/naves/vibora.png";
  const fighter=new Image(),fort=new Image();
  fighter.src="imagens/naves/pirata.png";fort.src="imagens/naves/base-pirata.png";
  const hud=document.querySelector("#battleHud");
  const skills=document.querySelector("#skills"),attack=document.querySelector("#autoAttack");
  const burstSkill=document.querySelector("#burstSkill");
  const rollSkill=document.querySelector("#rollSkill");
  rollSkill.onclick=dodge;
  function dodge(){
    if(flight!=="free" || paused || state.rollDelay>0 || document.querySelector("dialog[open]"))return;
    const data=input(performance.now());
    data.push(2);
    if(squad.online)return squad.burst(data);
    world.input(1,data);
    receive(world.snapshot(1));
    updateSkills();
  }
  function roll(){
    const lag=squad.online?(performance.now()-received)/1000:0;
    return Math.max(0,(state.roll||0)-lag/world.rollTime);
  }
  burstSkill.onclick=burst;
  function burst(){
    if(mode!==2 || !salvage.equipped("burstE") || !world.burstKey(fleet.hullId()) || flight!=="free" || paused || state.burstDelay>0 || document.querySelector("dialog[open]"))return;
    if(selected<0)selectNearest();
    const target=pirateById(selected);
    if(!target?.hp || range(target)>world.reach)return;
    const data=input(performance.now());
    data.push(1);
    if(squad.online)return squad.burst(data);
    world.input(1,data);
    receive(world.snapshot(1));
  }
  attack.onclick=()=>{
    if(flight!=="free" || paused) return;
    selectNearest();
  };
  function countdown(button,seconds){
    const timer=button.querySelector("b");
    const text=seconds>0 ? String(Math.ceil(seconds)) : "";
    if(timer.textContent!==text) timer.textContent=text;
  }
  const pullPanel=document.querySelector("#pullPanel"),pullSkill=document.querySelector("#pullSkill"),boxImage=pullSkill.querySelector("img");
  function nearestBox(){
    let best,dist=world.pullRange;
    for(const box of state.boxes||[]){
      const d=range(box);
      if(!box.owner && d<=dist){best=box;dist=d}
    }
    return best;
  }
  function tractor(){
    if(flight!=="free" || paused || document.querySelector("dialog[open]") || state.boxes?.some(b=>b.owner===state.pilot))return;
    const box=nearestBox();
    if(!box)return bridgeUI.log("Nenhum contêiner ao alcance.");
    if(fleet.id()===0 && market.crates())return bridgeUI.log("A Loner E90 comporta apenas 1 contêiner.",2);
    if(salvage.used()>=capacity)return bridgeUI.log("Libere um espaço no porão.",2);
    stopShip();
    if(squad.online){
      squad.burst(input(performance.now()));
      squad.burst({pull:box.id});
    }else{
      syncSolo();
      world.pull(1,box.id);
    }
  }
  pullSkill.onclick=tractor;
  function drawBoxes(scale,lag){
    if(!boxImage.naturalWidth)return;
    const near=nearestBox();
    for(const box of state.boxes||[]){
      const mine=box.owner===state.pilot;
      const t=mine?Math.min(1,box.progress+lag/5):0;
      const k=1-t*t*(3-2*t);
      const dx=(box.x-x)*k,dy=(box.y-y)*k;
      if(Math.abs(dx)*scale>width/2+80 || Math.abs(dy)*scale>height/2+80)continue;
      ctx.save();
      if(mine){
        ctx.save();
        ctx.rotate(Math.atan2(dy,dx));
        const len=Math.hypot(dx,dy);
        ctx.shadowColor="#22ceff";ctx.shadowBlur=14;
        ctx.fillStyle="#32cbff40";
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(len,-22);ctx.lineTo(len,22);ctx.fill();
        for(const sign of [-1,1]){
          ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(len,sign*15);
          ctx.strokeStyle="#55dfff";ctx.lineWidth=3;ctx.stroke();
        }
        ctx.strokeStyle="#e0ffff";ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(len,0);ctx.stroke();
        for(let i=0;i<8;i++){
          const f=(i/8+time*1.6)%1;
          ctx.fillStyle="#baffff";ctx.fillRect((1-f)*len,-2,7,4);
        }
        ctx.restore();
      }
      ctx.translate(dx,dy);
      const size=76*(1-.35*t);
      ctx.shadowColor="#38dfff";ctx.shadowBlur=mine?15:5;
      ctx.drawImage(boxImage,-size/2,-size/2,size,size);
      if(mine || (near===box && !state.boxes.some(b=>b.owner===state.pilot))){
        ctx.scale(1/scale,1/scale);
        ctx.shadowBlur=0;ctx.textAlign="center";ctx.font="bold 13px Segoe UI";
        const label=mine?"Recolhendo · "+Math.ceil(5*(1-t))+" s":fleet.id()===0 && market.crates()?"Carga cheia · 1/1":"5 · Puxar contêiner";
        ctx.lineWidth=4;ctx.strokeStyle="#051424";ctx.fillStyle="#9bf5ff";
        ctx.strokeText(label,0,-34);ctx.fillText(label,0,-34);
      }
      ctx.restore();
    }
  }
  function updateSkills(){
    const free=flight==="free";
    if(skills.hidden===free) skills.hidden=pullPanel.hidden=!free;
    if(!free) return;
    const pulling=state.boxes?.find(b=>b.owner===state.pilot);
    countdown(pullSkill,pulling?(1-pulling.progress)*5:0);
    pullSkill.disabled=!!pulling || !nearestBox() || (fleet.id()===0 && market.crates()>0);
    const badge=pullSkill.querySelector("small"),n=fleet.id()===0?market.crates()+"/1":String(market.crates()||"");
    if(badge.textContent!==n)badge.textContent=n;
    rollSkill.disabled=state.rollDelay>0;
    rollSkill.classList.toggle("rolling",roll()>0);
    countdown(rollSkill,state.rollDelay);
    const key=salvage.equipped("burstE") && world.burstKey(fleet.hullId());
    burstSkill.hidden=!key;
    if(key){
      if(burstSkill.getAttribute("aria-keyshortcuts")!==key){
        burstSkill.title="Rajada tripla · 1 a 2 de dano por tiro · Recarga de "+world.burstCooldown(fleet.hullId())+" s";
        burstSkill.setAttribute("aria-keyshortcuts",key);
        burstSkill.querySelector("span").textContent=key;
      }
      burstSkill.disabled=mode!==2 || state.burstDelay>0;
      countdown(burstSkill,state.burstDelay);
    }
    attack.classList.toggle("locked",selected>=0 && mode===2);
    countdown(attack,state.shotDelay);
  }
  let selected=-1,received=0,losses=0;
  let state={hp:28,kills:0,pirates:[],shots:[],bursts:[]};
  let lastShot=0;
  let rescued=false;
  document.querySelector("#damageMin").textContent=world.damageRange.min;
  document.querySelector("#damageMax").textContent=world.damageRange.max;
  function syncSolo(){
    world.input(1,input(performance.now()));
    world.restore(1,{...salvage.loadout(),balance:salvage.account(),kits:market.kits(),crates:market.crates(),opening:market.opening(),contents:market.contents(),hold:salvage.credits()});
  }
  function fit(index,part){
    if(squad.online){
      squad.burst(input(performance.now()));
      squad.burst({fit:{index,part}});
      return;
    }
    syncSolo();
    if(!world.fit(1,index,part))return salvage.fitFailed();
    receive(world.snapshot(1));
    market.receive(world.stock(1));
  }
  function claimContainer({wreck,index,slot,amount}){
    syncSolo();
    const taken=world.claim(1,wreck,index,amount);
    market.receive(world.stock(1));
    salvage.collected({wreck,index,slot,taken});
  }
  function trade(request){
    syncSolo();
    const receipt=world.trade(1,nickname,request);
    market.receive(world.stock(1),receipt);
  }
  function repairBlock(){
    if(flight!=="free" || paused)return "Disponível em voo";
    if(state.repairLeft>0)return "Reparo em andamento";
    if(state.hp>=fleet.maxHp())return "Casco intacto";
    return "";
  }
  function activateRepair(){
    if(repairBlock() || !market.kits() || document.querySelector("dialog[open]"))return;
    if(squad.online)squad.burst(input(performance.now()));
    else syncSolo();
    repair(false,started=>{
      if(started && !squad.online)market.receive(world.stock(1));
    });
  }
  function repair(emergency,done){
    function finish(started){
      if(started) sound(420,960,0.3,0.08);
      done(started);
    }
    if(squad.online) return squad.repair(emergency,finish);
    const started=world.repair(1,emergency);
    if(started) receive(world.snapshot(1));
    finish(started);
  }
  function restoreHull(){
    next.disabled=true;
    repair(true,()=>{
      next.disabled=false;
      const ready=state.hp===fleet.maxHp();
      speech.textContent=ready?"Sua nave voltou ao hangar com o casco totalmente restaurado. Confira seu inventário.":"Aguardando a confirmação do reparo pelo servidor.";
      next.textContent=ready?"Voltar ao convés":"Tentar novamente";
    });
  }
  function rescue(){
    if(!rescued)return false;
    if(state.hp<fleet.maxHp())restoreHull();
    else{
      rescued=false;
      fleet.arrive();
      radio.close();
    }
    return true;
  }
  let lastBurst=0,rescueDelay=0;
  const weapons={
    player:new Audio("audio/wav/tiro-nave.wav"),
    pirate:new Audio("audio/wav/tiro-pirata.wav"),
    blast:new Audio("audio/wav/explosao-nave.wav")
  };
  for(const clip of Object.values(weapons))clip.preload="auto";
  function combatSound(event,type){
    if(document.hidden || !document.hasFocus())return;
    const clip=weapons[type];
    const voice=clip.paused?clip:clip.cloneNode();
    const level=type==="blast" ? .63 : type==="pirate" ? .78 : .52;
    voice.volume=level/(1+(range(event)/1200)**2);
    voice.currentTime=0;
    voice.play().catch(()=>{});
  }
  function sound(start,end,seconds,volume){
    if(!document.hasFocus() || audioContext.state!=="running") return;
    const osc=audioContext.createOscillator(),amp=audioContext.createGain(),now=audioContext.currentTime;
    osc.type="triangle";
    osc.frequency.setValueAtTime(start,now);
    osc.frequency.exponentialRampToValueAtTime(end,now+seconds);
    amp.gain.setValueAtTime(volume,now);
    amp.gain.exponentialRampToValueAtTime(0.0001,now+seconds);
    osc.connect(amp).connect(audioContext.destination);
    osc.start(now);osc.stop(now+seconds);
  }
  const nearestBase=()=>world.bases.reduce((nearest,site)=>range(site)<range(nearest)?site:nearest);
  const distance=()=>range(nearestBase());
  const visited=new Set();
  const discovered=site=>visited.has(site.number) || career.knows("piratas."+site.number);
  const range=b=>Math.hypot(b.x-x,b.y-y);
  const visiblePirates=new Set();
  function selectNearest(){
    const pirates=state.pirates.filter(b=>visiblePirates.has(b.i));
    const pilots=(state.opponents||[]).filter(b=>squad.visible(b.i-3));
    const target=pirates.concat(pilots).filter(b=>b.hp>0).sort((a,b)=>range(a)-range(b))[0];
    selected=target?.i ?? -1;
  }
  function stop(){selected=-1}
  const pirateById=id=>(world.isPilot(id)?state.opponents:state.pirates)?.find(b=>b.i===id);
  function input(now){
    const active=flight==="free" && !paused && !cargo.open && !radio.open && !mapDialog.open;
    if(flight!=="free" || (world.isPilot(selected) && world.protectedAt(x,y)))stop();
    return [x,y,angle,lift,Number(flight==="docked" || flight==="destroyed"),now%90000000,Number(active),mode===2?selected:-1,mode,fleet.hullId()];
  }
  function receive(data){
    if(data.hullId!==fleet.hullId())return;
    if(data.spills>(state.spills||0))salvage.loseHold();
    if(data.collectedBox!=null && data.collectedBox!==state.collectedBox && data.hp){
      market.setCrates(data.crates);
      salvage.refresh();
      bridgeUI.log("Contêiner recolhido · "+data.crates+" no porão.");
    }
    recovery.remember(data.wrecks);
    received=performance.now();
    for(const s of data.discharges || []){
      if(s.id<=lastShot)continue;
      lastShot=s.id;
      combatSound(s,s.owner?"player":"pirate");
    }
    for(const burst of data.bursts){
      if(burst.id<=lastBurst)continue;
      lastBurst=burst.id;
      combatSound(burst,"blast");
    }
    if(state.hullId===data.hullId && data.hp>0 && data.hp<state.hp)sound(155,28,0.35,0.2);
    const kills=(data.baseKills||0)-(state.baseKills||0);
    if(kills>0)levels.gain(kills*20);
    if(kills>0)
      bridgeUI.log("Nave pirata destruída.",2);
    state=data;
    if(!pirateById(selected)?.hp || (world.isPilot(selected) && !squad.visible(selected-3)))stop();
    if(data.losses>losses && flight==="free"){
      stop();releaseControls();assigned=null;
      stopShip();
      flight="destroyed";
      rescueDelay=world.blastDuration;
    }
    losses=data.losses;
  }
  function tick(dt,now,frozen){
    if(flight==="destroyed" && !frozen && (rescueDelay-=dt)<=0){
      lift=angle=0;x=bay.x;y=bay.y;
      flight="docked";
      station.enter({rescue:true});
      greeting.textContent="Resgate dos Orix";
      rescued=true;
      speech.textContent="Rebocamos sua nave até o hangar.";
      next.textContent="Restaurando casco…";
      restoreHull();
      radio.showModal();
    }
    if(flight==="free" && nickname){
      const site=nearestBase();
      if(range(site)<=1600 && !discovered(site)){
        visited.add(site.number);
        career.discover("piratas."+site.number);
        bridgeUI.log("Base pirata "+site.number+" descoberta em Oris.",2);
        if(mapDialog.open)drawMap();
      }
    }
    if(!squad.online && !frozen){
      world.input(1,input(now));
      world.restore(1,{...salvage.loadout(),hold:salvage.credits(),kits:market.kits(),crates:market.crates()});
      world.tick(dt);receive(world.snapshot(1));
    }else if(!squad.online && !paused){
      const switched=state.hullId!==fleet.hullId();
      if(switched)world.input(1,input(now));
      if(switched)receive(world.snapshot(1));
    }
    updateSkills();
    const visible=flight==="free" && (mode===2 || selected>=0 || distance()<1600 || state.hp<fleet.maxHp());
    hud.hidden=!visible;
    if(visible){
      const target=pirateById(selected);
      const msg=mode!==2?(target?"Alvo selecionado · 2 para atacar":"2 · Batalha"):!target?"Tab · Selecionar alvo":
        (!salvage.laser()?"Laser automático ausente":range(target)>world.reach?"Fora de alcance · Aproxime-se":"Ataque automático");
      const status=msg;
      if(hud.textContent!==status)hud.textContent=status;
      hud.classList.toggle("hit",!!state.hit || state.hp<=fleet.maxHp()*.28);
    }
  }
  let nebula;
  function haze(){
    const tile=document.createElement("canvas");
    tile.width=tile.height=768;
    const g=tile.getContext("2d");
    for(let i=0;i<160;i++){
      const a=i*2.4,r=315*Math.sqrt(i/160);
      const cx=384+Math.cos(a)*r,cy=384+Math.sin(a)*r*0.72+48*Math.sin(cx/90);
      const cloud=g.createRadialGradient(cx,cy,0,cx,cy,30+70*Math.abs(Math.sin(i)));
      cloud.addColorStop(0,["#f0422340","#89265866","#400e2877","#ff893536"][i%4]);
      cloud.addColorStop(1,"#32062700");
      g.fillStyle=cloud;g.fillRect(cx-100,cy-100,200,200);
    }
    return tile;
  }
  function background(scale){
    const base=nearestBase(),d=range(base);
    if(d>2800) return;
    nebula??=haze();
    ctx.save();
    ctx.globalAlpha=Math.min(1,(2800-d)/1300);
    ctx.translate(width/2+(base.x-x)*scale*0.6,height/2+(base.y-y)*scale*0.6);
    ctx.rotate(-0.34+0.018*Math.sin(time*0.2));
    const side=4000*scale;
    ctx.drawImage(nebula,-side/2,-side/2,side,side);
    ctx.fillStyle="#ff9861";
    for(let i=0;i<115;i++){
      const a=i*2.4+time*0.018,r=scale*(210+13*i);
      ctx.fillRect(Math.cos(a)*r,Math.sin(a)*r,1+i%2,1+i%2);
    }
    ctx.restore();
  }
  function explosion(burst,lag){
    const t=Math.min(1,(burst.age+lag)/world.blastDuration);
    const spread=1-(1-t)**3;
    ctx.save();
    ctx.translate(burst.x-x,burst.y-y);
    ctx.globalCompositeOperation="lighter";
    const radius=80+spread*115;
    const glow=ctx.createRadialGradient(0,0,0,0,0,radius);
    glow.addColorStop(0,"#fff6cc");
    glow.addColorStop(.27,"#ffb52e");
    glow.addColorStop(.58,"#ff41029c");
    glow.addColorStop(1,"#ff320000");
    ctx.globalAlpha=(1-t)**2;
    ctx.fillStyle=glow;
    ctx.fillRect(-radius,-radius,radius*2,radius*2);
    ctx.globalAlpha=Math.max(0,1-2*t);
    ctx.strokeStyle="#ffda8e";ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(0,0,28+spread*210,0,Math.PI*2);ctx.stroke();
    for(let i=0;i<44;i++){
      const a=i*2.4+burst.id;
      const r=(16+spread*215)*(0.68+.32*Math.sin(i*9));
      const dx=Math.sin(a),dy=Math.cos(a);
      ctx.globalAlpha=(1-t)**1.5;
      ctx.strokeStyle=i%3?"#ff8436":"#fff7bb";
      ctx.lineWidth=2+i%4;
      ctx.beginPath();
      ctx.moveTo(dx*r,dy*r);
      ctx.lineTo(dx*(r+22*(1-t)),dy*(r+22*(1-t)));
      ctx.stroke();
    }
    for(let i=0;i<14;i++){
      const a=i*2.4+burst.id,r=spread*(48+36*Math.sin(i*7));
      const size=(.12+t)*radius*(.5+.15*Math.cos(i));
      ctx.save();
      ctx.translate(r*Math.cos(a),r*Math.sin(a));
      ctx.scale(size/radius,size/radius);
      ctx.globalAlpha=Math.max(0,1-t*1.5);
      ctx.fillStyle=glow;
      ctx.fillRect(-radius,-radius,radius*2,radius*2);
      ctx.globalCompositeOperation="source-over";
      ctx.globalAlpha=Math.sin(Math.PI*t)*t*.65;
      ctx.drawImage(vapor,-radius/2,-radius/2,radius,radius);
      ctx.restore();
    }
    ctx.restore();
  }
  function drawHealth(hp,scale=1,model=fleet.model(),max=fleet.maxHp()){
    ctx.save();
    ctx.scale(scale,scale);
    ctx.translate(0,-74*Math.max(0,(model.scale||1)-1));
    ctx.fillStyle="#051520";ctx.fillRect(-68,-109,136,22);
    ctx.fillStyle=hp>max*.28?"#13775d":"#bd373e";ctx.fillRect(-66,-107,132*hp/max,18);
    ctx.font="bold 16px Arial";ctx.textAlign="center";ctx.fillStyle="white";
    ctx.fillText(Math.ceil(hp)+" / "+max,0,-92);
    ctx.restore();
  }
  // Coordenadas relativas ao casco, compartilhadas com o voo remoto.
  function drones(left=state.repairLeft){
    if(!left)return;
    const t=8-left,deploy=Math.min(1,t*3,left*3);
    ctx.save();
    ctx.globalAlpha=deploy;
    for(let i=0;i<3;i++){
      const a=i*2.094+t*1.85,dx=Math.cos(a),dy=Math.sin(a);
      const tx=.19*dx,ty=.3*dy;
      const x=(.25+.16*deploy)*dx,y=(.34+.12*deploy)*dy;
      ctx.shadowBlur=6;ctx.shadowColor="#43ffe1";
      ctx.lineWidth=.014;ctx.strokeStyle="#78ffdc";
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx,ty);ctx.stroke();
      for(let k=0;k<5;k++){
        const r=(t*3.2+k/5)%1,b=k*8.7+i;
        ctx.fillStyle=k%2?"#fff8b0":"#7fffdc";
        ctx.fillRect(tx+Math.cos(b)*r*.105,ty+Math.sin(b)*r*.1,.024*(1-r),.025);
      }
      ctx.save();ctx.translate(x,y);ctx.rotate(a);
      ctx.fillStyle="#e9f3ff";ctx.beginPath();ctx.arc(0,0,.085,0,Math.PI*2);ctx.fill();
      ctx.shadowBlur=0;ctx.lineWidth=.013;ctx.strokeStyle="#132235";ctx.stroke();
      ctx.fillStyle="#f98021";ctx.fillRect(-.017,-.08,.034,.16);
      ctx.fillStyle="#0c2735";ctx.beginPath();ctx.ellipse(-.01,0,.048,.067,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#6affef";for(const side of [-1,1])ctx.fillRect(-.034,side*.027-.01,.034,.02);
      ctx.restore();
    }
    ctx.restore();
  }
  function draw(scale){
    const lag=squad.online?Math.min(0.07,(performance.now()-received)/1000):0;
    ctx.save();
    ctx.scale(scale,scale);
    const base=nearestBase();
    if(range(base)<2000 && fort.naturalWidth){
      const bx=base.x-x,by=base.y-y;
      ctx.drawImage(fort,bx-182,by-182,364,364);
      ctx.fillStyle="#ff6633";
      for(const side of [-1,1]){
        ctx.shadowColor="#ff4700";ctx.shadowBlur=16;
        ctx.beginPath();ctx.ellipse(bx+side*30,by+170,12,5+2*Math.sin(time*5),0,0,Math.PI*2);ctx.fill();
      }
      ctx.shadowBlur=0;
    }
    if(flight==="free" && (mode===2 || distance()<1600 || state.hp<fleet.maxHp())){
      drawHealth(state.hp);
    }
    drawBoxes(scale,lag);
    visiblePirates.clear();
    for(const b of state.pirates){
      if(!b.hp || !fighter.naturalWidth) continue;
      const dx=b.x-x+b.vx*lag,dy=b.y-y+b.vy*lag;
      const extent=51*(Math.abs(Math.cos(b.a))+Math.abs(Math.sin(b.a)));
      if((Math.abs(dx)-extent)*scale<width/2 && (Math.abs(dy)-extent)*scale<height/2)visiblePirates.add(b.i);
      ctx.save();ctx.translate(dx,dy);
      if(b.i===selected){
        ctx.strokeStyle="#ffe076";ctx.lineWidth=4;
        for(let i=0;i<4;i++){
          ctx.beginPath();ctx.moveTo(-56,-34);ctx.lineTo(-56,-56);ctx.lineTo(-34,-56);ctx.stroke();
          ctx.rotate(Math.PI/2);
        }
      }
      ctx.save();ctx.rotate(b.a);
      if(b.flash>0)ctx.filter="brightness(2)";
      ctx.fillStyle="#ff6d39";ctx.beginPath();ctx.moveTo(-6,44);ctx.lineTo(0,64+4*Math.sin(time*40));ctx.lineTo(6,44);ctx.fill();
      ctx.drawImage(b.center.viper && viper.naturalWidth?viper:fighter,-51,-51,102,102);
      ctx.restore();
      ctx.fillStyle="#260b18";ctx.fillRect(-39,-71,78,8);
      ctx.fillStyle="#ff5549";ctx.fillRect(-37,-69,74*b.hp/b.maxHp,4);
      ctx.textAlign="center";ctx.font="bold 16px Arial";ctx.fillStyle="#ffd4c5";
      const label=(b.center.viper?"Víbora":"Pirata")+" Nv. "+b.level+" · "+b.hp+"/"+b.maxHp;
      if(b.center.viper)ctx.fillStyle="#ffbf52";
      ctx.strokeStyle="#210c1b";ctx.lineWidth=4;ctx.strokeText(label,0,-78);ctx.fillText(label,0,-78);
      ctx.restore();
    }
    ctx.lineCap="round";
    for(const s of state.shots){
      const incoming=!s.missed && (s.owner?s.target===state.pilot+3:s.target===state.pilot);
      if(incoming){
        ctx.save();ctx.rotate(Math.atan2(s.y-y,s.x-x));
        ctx.strokeStyle="#ff6743";ctx.lineWidth=4;
        ctx.beginPath();ctx.moveTo(103,-11);ctx.lineTo(91,0);ctx.lineTo(103,11);ctx.stroke();
        ctx.restore();
      }
      if(s.wait>0){
        ctx.fillStyle=incoming?"#ff7441":"#80ebff";
        ctx.beginPath();ctx.arc(s.x-x,s.y-y,6+8*(1-s.wait/.7),0,Math.PI*2);ctx.fill();
        continue;
      }
      const sx=s.x-x+s.vx*lag,sy=s.y-y+s.vy*lag;
      ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(sx-s.vx*0.029,sy-s.vy*0.029);
      ctx.shadowColor=ctx.strokeStyle=s.rapid?"#7974ff":s.owner?"#28eaff":"#ff3421";ctx.shadowBlur=10;ctx.lineWidth=7;ctx.stroke();
      ctx.lineWidth=2.5;ctx.strokeStyle=s.owner?"#eeffff":"#ffe490";ctx.stroke();
    }
    ctx.shadowBlur=0;
    for(const burst of state.bursts)explosion(burst,lag);
    ctx.restore();
    ctx.save();
    ctx.textAlign="center";ctx.font="900 23px Arial";
    ctx.lineWidth=4;ctx.strokeStyle="#130c1c";ctx.lineJoin="round";
    for(const e of state.impacts || []){
      const b=pirateById(e.target);
      const age=e.age+lag;
      const px=e.owner ? ((b?.x??e.x)-x)*scale : [0,-42,42][e.lane%3];
      const py=(e.owner ? ((b?.y??e.y)-y)*scale-96*scale : -114*scale)-8-44*age;
      const label=e.damage?"−"+e.damage:"Esquiva!";
      ctx.globalAlpha=Math.max(0,Math.min(1,(1.15-age)*3));
      ctx.fillStyle=!e.damage?"#73fff5":e.owner?"#ffdf60":"#ff655b";
      ctx.strokeText(label,px,py);ctx.fillText(label,px,py);
    }
    ctx.restore();
  }
  function attackPilot(id){
    if(flight!=="free" || paused || !squad.visible(id) || !pirateById(id+3))return;
    selectMode(2);
    selected=id+3;
  }
  return {fit,claimContainer,tractor,bases:world.bases,overStation:world.overStation,galaxy:world.galaxy,zones:world.zones,trade,repairBlock,activateRepair,drones,dodge,roll,safeZone:world.safeZone,protectedAt:world.protectedAt,drawHealth,attackPilot,locked:id=>selected===id+3,base,fort,burst,patrolRadius:world.patrolRadius,rescue,hp:()=>state.hp,discovered,selectNearest,stop,input,receive,tick,background,draw};
})();
