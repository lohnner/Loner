const combat=(()=>{
  const world=createBattle(),base=world.base;
  const fighter=new Image(),fort=new Image();
  fighter.src="imagens/naves/pirata.png";fort.src="imagens/naves/base-pirata.png";
  const hud=document.querySelector("#battleHud");
  const skills=document.querySelector("#skills"),attack=document.querySelector("#autoAttack"),heal=document.querySelector("#healSkill");
  const kitBadge=heal.querySelector("small");
  const burstSkill=document.querySelector("#burstSkill");
  burstSkill.onclick=burst;
  function burst(){
    if(fleet.id()<4 || flight!=="free" || paused || state.burstDelay>0 || document.querySelector("dialog[open]"))return;
    selectMode(2);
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
    selectMode(2);
    selectNearest();
  };
  heal.onclick=()=>{if(flight==="free" && !paused) salvage.repair()};
  function countdown(button,seconds){
    const timer=button.querySelector("b");
    const text=seconds>0 ? String(Math.ceil(seconds)) : "";
    if(timer.textContent!==text) timer.textContent=text;
  }
  function updateSkills(working){
    const free=flight==="free";
    if(skills.hidden===free) skills.hidden=!free;
    if(!free) return;
    burstSkill.hidden=fleet.id()<4;
    if(!burstSkill.hidden){
      burstSkill.disabled=state.burstDelay>0;
      countdown(burstSkill,state.burstDelay);
    }
    const kits=salvage.kits();
    const ready=!working && kits>0 && state.hp>0 && state.hp<fleet.maxHp();
    if(heal.disabled===ready) heal.disabled=!ready;
    if(kitBadge.textContent!==String(kits)) kitBadge.textContent=kits;
    attack.classList.toggle("locked",selected>=0 && mode===2);
    heal.classList.toggle("working",working);
    countdown(attack,state.shotDelay);
    countdown(heal,working?8-state.repairTime:0);
  }
  let phase="locked",selected=-1,received=0,losses=0;
  let state={hp:22,kills:0,pirates:[],shots:[],bursts:[]};
  let lastShot=0;
  let rescued=false;
  const preview=document.querySelector("#repairPreview");
  document.querySelector("#damageMin").textContent=world.damageRange.min;
  document.querySelector("#damageMax").textContent=world.damageRange.max;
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
      speech.textContent=ready?"Sua nave voltou ao hangar com o casco totalmente restaurado. Sua carga está intacta.":"Aguardando a confirmação do reparo pelo servidor.";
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
    voice.playbackRate=event.cannon ? .58 : 1;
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
  const distance=()=>Math.hypot(base.x-x,base.y-y);
  const tracking=()=>phase==="hunt" && !assigned;
  let known=false;
  const discovered=()=>known || career.knows("piratas");
  function startHunt(){ phase="hunt"; }
  function briefing(){
    if(phase==="thanks"){
      phase="offer";
      greeting.textContent="02 · Pedágio de sangue";
      speech.textContent="Uma mineradora acabou de pedir socorro. Três piratas montaram uma base nos arredores do cinturão de cobre. Cobram uma taxa de cada nave que passa e abrem fogo contra quem se recusa a pagar. Derrube os três caças e os Oris pagam 75 créditos.";
      next.textContent="Aceitar missão";
      return true;
    }
    if(phase==="offer"){
      startHunt();
      greeting.textContent="Armas da Loner E90";
      speech.textContent="Siga o sinal vermelho no radar. Ao encontrar a patrulha, você vai registrar a base no mapa. Aperte 2 para entrar em batalha e Tab para selecionar o pirata mais próximo. O canhão dispara a cada 3 segundos. Quando derrubar o alvo, aperte Tab de novo.";
      next.textContent="Voltar ao convés";
      return true;
    }
    return false;
  }
  const range=b=>Math.hypot(b.x-x,b.y-y);
  function selectNearest(){
    const target=state.pirates.concat((state.opponents||[]).filter(b=>squad.visible(b.i-3))).filter(b=>b.hp>0).sort((a,b)=>range(a)-range(b))[0];
    selected=target?.i ?? -1;
  }
  function stop(){selected=-1}
  const pirateById=id=>(id>=4?state.opponents:state.pirates)?.find(b=>b.i===id);
  function input(now){
    const active=flight==="free" && !paused && !cargo.open && !radio.open && !mapDialog.open && !laser.open && !recovery.busy();
    if(mode!==2 || flight!=="free")stop();
    const guard=career.ambush();
    return [x,y,angle,lift,Number(flight==="docked" || flight==="destroyed"),now%90000000,Number(active),selected,Number(phase==="hunt"),fleet.hullId(),...(guard?[guard.x,guard.y]:[])];
  }
  function receive(data){
    if(data.hullId!==fleet.hullId())return;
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
    if(kills>0)levels.gain(4,kills*20);
    if(kills>0 || data.pirates.some(p=>p.center && !p.hp && pirateById(p.i)?.hp))
      bridgeUI.log("Nave pirata destruída.",2);
    state=data;
    if(!pirateById(selected)?.hp || (selected>=4 && !squad.visible(selected-3)))stop();
    const guard=pirateById(3);
    if(guard?.hp===0)career.cleared(guard.center);
    if(data.losses>losses && flight==="free"){
      recovery.close();
      stop();releaseControls();assigned=null;
      stopShip();scanning=false;
      flight="destroyed";
      rescueDelay=world.blastDuration;
    }
    losses=data.losses;
    if(data.kills>=3 && phase==="hunt"){
      phase="won";
      station.reward(75);
    }
  }
  function tick(dt,now,frozen){
    if(flight==="destroyed" && !frozen && (rescueDelay-=dt)<=0){
      lift=angle=0;x=bay.x;y=bay.y;
      flight="docked";
      station.enter({rescue:true});
      greeting.textContent="Resgate dos Oris";
      rescued=true;
      speech.textContent="Rebocamos sua nave até o hangar.";
      next.textContent="Restaurando casco…";
      restoreHull();
      radio.showModal();
    }
    if(flight==="free" && nickname && !discovered() && state.pirates.some(b=>!b.center && b.hp>0 && range(b)<=world.reach)){
      known=true;
      career.discover("piratas");
      if(mapDialog.open) drawMap();
    }
    if(!squad.online && !frozen){
      world.input(1,input(now));world.tick(dt);receive(world.snapshot(1));
    }else if(!squad.online && !paused){
      const switched=state.hullId!==fleet.hullId();
      if(switched)world.input(1,input(now));
      world.tickRepair(1,dt);
      if(switched || state.repairTime!=null)receive(world.snapshot(1));
    }
    const working=state.repairTime!=null;
    updateSkills(working);
    if(cargo.open){
      salvage.updateRepair();
      preview.hidden=!working;
      if(working){
        const g=preview.getContext("2d");
        g.setTransform(360,0,0,360,180,180);
        g.clearRect(-0.5,-0.5,1,1);
        drawRobots(g);
      }
    }
    const visible=flight==="free" && (mode===2 || distance()<1600 || state.hp<fleet.maxHp() || working);
    hud.hidden=!visible;
    if(visible){
      const target=pirateById(selected);
      const msg=mode!==2?"2 · Batalha":!target?"Tab · Selecionar alvo":
        (range(target)>world.reach?"Fora de alcance · Aproxime-se":"Ataque automático");
      const status=working ? "Microrrobôs · Casco "+state.hp+"/"+fleet.maxHp() : msg;
      if(hud.textContent!==status)hud.textContent=status;
      hud.classList.toggle("hit",!!state.hit || state.hp<=fleet.maxHp()*.28);
    }
  }
  function objective(){
    if(phase!=="hunt" && phase!=="won") return;
    const title=phase==="won"?"✓ Rota liberada · +75 CR":"02 · Pedágio de sangue · "+state.kills+"/3";
    if(task.querySelector("b").textContent!==title)task.querySelector("b").textContent=title;
    if(phase==="hunt" && !nearBelt() && !scanning){
      const d=distance();
      const msg=d>1400?"Base pirata · "+formatRange(d):mode!==2?"2 · Ativar batalha":"Destrua os caças · Nível 1";
      if(hint.textContent!==msg) hint.textContent=msg;
    }
  }
  // Névoa em camadas, gerada uma vez e deslocada com a câmera.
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
    const d=distance();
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
  // Coordenadas locais do casco. Cada robô percorre uma faixa e solda em paradas curtas.
  function drawRobots(g,t=state.repairTime){
    if(t==null) return;
    g.save();
    g.shadowOffsetX=g.shadowOffsetY=g.shadowBlur=0;
    g.scale(0.01,0.01);
    for(let i=0;i<3;i++){
      const phase=t+i/3;
      const u=phase%1;
      const walk=Math.min(1,u/0.48);
      const step=Math.floor(phase)+walk*walk*(3-2*walk);
      const progress=(1-Math.cos(step*Math.PI/4))/2;
      const side=i-1;
      g.save();
      g.translate(side*(10+19*progress),side?-9+36*progress:30-59*progress);
      g.rotate(side*0.42+Math.sin(step*2)*0.25);
      g.strokeStyle="#ffa849";g.lineWidth=1.6;g.lineCap="round";
      for(const dir of [-1,1]){
        const stride=walk<1?Math.sin(u*38)*dir:0;
        g.beginPath();g.moveTo(dir*3,-1);g.lineTo(dir*7,-4+stride);
        g.moveTo(dir*3,1);g.lineTo(dir*7,5-stride);g.stroke();
      }
      g.fillStyle="#07192b";g.fillRect(-5,-5,10,10);
      g.fillStyle="#d2efff";g.fillRect(-4,-4,8,3);g.fillRect(-4,2,8,2);
      g.fillStyle="#59ffec";g.fillRect(-3,-0.5,6,2);
      if(walk===1){
        g.translate(0,-7);
        g.shadowColor="#36faff";g.shadowBlur=7;
        g.fillStyle="#ecffff";g.beginPath();g.arc(0,0,2+Math.sin(t*49),0,Math.PI*2);g.fill();
        for(let j=0;j<5;j++){
          const r=(t*5+j*0.37)%1;
          g.fillStyle=j%2?"#ffd17b":"#72fff6";
          g.fillRect(Math.sin(j*7.4)*r*11,-Math.abs(Math.cos(j*7.4))*r*13,1.6,1.6);
        }
      }
      g.restore();
    }
    g.restore();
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
  function drawHealth(hp,scale=1,model=fleet.model()){
    const max=model.hp||22;
    ctx.save();
    ctx.scale(scale,scale);
    ctx.translate(0,-74*Math.max(0,(model.scale||1)-1));
    ctx.fillStyle="#051520";ctx.fillRect(-68,-109,136,22);
    ctx.fillStyle=hp>max*.28?"#13775d":"#bd373e";ctx.fillRect(-66,-107,132*hp/max,18);
    ctx.font="bold 16px Arial";ctx.textAlign="center";ctx.fillStyle="white";
    ctx.fillText(Math.ceil(hp)+" / "+max,0,-92);
    ctx.restore();
  }
  function draw(scale){
    const lag=squad.online?Math.min(0.07,(performance.now()-received)/1000):0;
    ctx.save();
    ctx.scale(scale,scale);
    if(distance()<2000 && fort.naturalWidth){
      const bx=base.x-x,by=base.y-y;
      ctx.drawImage(fort,bx-182,by-182,364,364);
      ctx.fillStyle="#ff6633";
      for(const side of [-1,1]){
        ctx.shadowColor="#ff4700";ctx.shadowBlur=16;
        ctx.beginPath();ctx.ellipse(bx+side*30,by+170,12,5+2*Math.sin(time*5),0,0,Math.PI*2);ctx.fill();
      }
      ctx.shadowBlur=0;
    }
    if(flight==="free" && (mode===2 || distance()<1600 || state.hp<fleet.maxHp() || state.repairTime!=null)){
      drawHealth(state.hp);
    }
    for(const b of state.pirates){
      if(!b.hp || !fighter.naturalWidth) continue;
      ctx.save();ctx.translate(b.x-x+b.vx*lag,b.y-y+b.vy*lag);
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
      ctx.drawImage(fighter,-51,-51,102,102);
      ctx.restore();
      ctx.fillStyle="#260b18";ctx.fillRect(-39,-71,78,8);
      ctx.fillStyle="#ff5549";ctx.fillRect(-37,-69,74*b.hp/12,4);
      ctx.textAlign="center";ctx.font="bold 16px Arial";ctx.fillStyle="#ffd4c5";
      ctx.strokeStyle="#210c1b";ctx.lineWidth=4;ctx.strokeText("Pirata Nv. 1 · "+b.hp+"/12",0,-78);ctx.fillText("Pirata Nv. 1 · "+b.hp+"/12",0,-78);
      ctx.restore();
    }
    ctx.lineCap="round";
    for(const s of state.shots){
      const sx=s.x-x+s.vx*lag,sy=s.y-y+s.vy*lag;
      ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(sx-s.vx*0.029,sy-s.vy*0.029);
      ctx.shadowColor=ctx.strokeStyle=s.cannon?"#ff9b24":s.rapid?"#7974ff":s.owner?"#28eaff":"#ff3421";ctx.shadowBlur=s.cannon?22:10;ctx.lineWidth=s.cannon?16:7;ctx.stroke();
      ctx.lineWidth=s.cannon?6:2.5;ctx.strokeStyle=s.owner?"#eeffff":"#ffe490";ctx.stroke();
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
      const label="−"+e.damage;
      ctx.globalAlpha=Math.max(0,Math.min(1,(1.15-age)*3));
      ctx.fillStyle=e.owner?"#ffdf60":"#ff655b";
      ctx.strokeText(label,px,py);ctx.fillText(label,px,py);
    }
    ctx.restore();
  }
  function attackPilot(id){
    if(flight!=="free" || paused || !squad.visible(id) || !pirateById(id+3))return;
    selectMode(2);
    selected=id+3;
  }
  return {drawHealth,attackPilot,locked:id=>selected===id+3,base,fort,burst,patrolRadius:world.patrolRadius,repair,rescue,hp:()=>state.hp,repairTime:()=>state.repairTime,drawRobots,discovered,selectNearest,stop,tracking,briefing,startHunt,thanks:()=>phase="thanks",input,receive,tick,objective,background,draw};
})();
