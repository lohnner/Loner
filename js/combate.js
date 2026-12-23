const combat=(()=>{
  const world=createBattle(),base=world.base;
  const fighter=new Image(),fort=new Image();
  fighter.src="imagens/naves/pirata.png";fort.src="imagens/naves/base-pirata.png";
  const hud=document.querySelector("#battleHud");
  const skills=document.querySelector("#skills"),attack=document.querySelector("#autoAttack"),heal=document.querySelector("#healSkill");
  const kitBadge=heal.querySelector("small");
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
    const kits=salvage.kits();
    const ready=!working && kits>0 && state.hp>0 && state.hp<22;
    if(heal.disabled===ready) heal.disabled=!ready;
    if(kitBadge.textContent!==String(kits)) kitBadge.textContent=kits;
    attack.classList.toggle("locked",selected>=0 && mode===2);
    heal.classList.toggle("working",working);
    countdown(attack,state.shotDelay);
    countdown(heal,working?8-state.repairTime:0);
  }
  let phase="locked",selected=-1,received=0,losses=0;
  let state={hp:22,kills:0,pirates:[],shots:[],bursts:[]};
  let lastShot=0,lastHull=22;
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
  function rescue(){
    if(!rescued) return false;
    next.disabled=true;
    repair(true,amount=>{
      next.disabled=false;
      if(amount || state.hp>0){
        rescued=false;
        radio.close();
      }
    });
    return true;
  }
  function laserSound(shot){
    if(document.hidden || !document.hasFocus() || audioContext.state!=="running") return;
    const dx=shot.x-x,dist=Math.hypot(dx,shot.y-y);
    const level=0.19/(1+(dist/860)**2);
    const pan=audioContext.createStereoPanner();
    pan.pan.value=Math.max(-0.8,Math.min(0.8,dx/850));
    pan.connect(audioContext.destination);
    const now=audioContext.currentTime;
    // Um ataque metálico curto e uma cauda que desce de frequência.
    function pulse(type,from,to,length,volume,delay=0){
      const osc=audioContext.createOscillator(),gain=audioContext.createGain();
      const start=now+delay;
      osc.type=type;
      osc.frequency.setValueAtTime(from,start);
      osc.frequency.exponentialRampToValueAtTime(to,start+length);
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(level*volume,start+0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001,start+length);
      osc.connect(gain).connect(pan);
      osc.start(start);osc.stop(start+length);
    }
    if(shot.owner){
      pulse("triangle",1760,145,0.31,1);
      pulse("sine",2900,700,0.09,0.34);
      pulse("sine",970,110,0.28,0.4,0.042);
    }else{
      pulse("sawtooth",690,82,0.28,0.56);
      pulse("triangle",420,54,0.4,0.9);
      pulse("square",1020,190,0.13,0.16,0.025);
    }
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
  let discoveryKey,known=false;
  function discovered(){
    if(!nickname) return false;
    if(!discoveryKey){
      discoveryKey="loner.piratas.v1."+nickname.trim().normalize("NFC").toLowerCase()+(testePiratas?".teste":"");
      try { known=localStorage.getItem(discoveryKey)==="1"; } catch {}
    }
    return known;
  }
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
    const target=state.pirates.filter(b=>b.hp>0).sort((a,b)=>range(a)-range(b))[0];
    selected=target?.i ?? -1;
  }
  function stop(){selected=-1}
  function input(now){
    const active=flight==="free" && !paused && !cargo.open && !radio.open && !mapDialog.open && !laser.open;
    if(mode!==2 || flight!=="free")stop();
    return [x,y,angle,lift,Number(flight==="docked"),now%90000000,Number(active),selected,Number(phase==="hunt")];
  }
  function receive(data){
    received=performance.now();
    for(const s of data.discharges || []){
      if(s.id<=lastShot)continue;
      lastShot=s.id;
      laserSound(s);
    }
    if(data.hp<lastHull || data.kills>state.kills) sound(155,28,0.35,0.2);
    lastHull=data.hp;
    state=data;
    if(!state.pirates[selected]?.hp)stop();
    if(data.losses>losses && flight==="free"){
      stop();releaseControls();assigned=null;
      stopShip();lift=angle=0;x=bay.x;y=bay.y;
      flight="docked";scanning=false;
      station.enter();
      greeting.textContent="Resgate dos Oris";
      rescued=true;
      speech.textContent="Rebocamos a Loner até o hangar. Sua carga está intacta. Use nosso kit de emergência para recuperar 8 pontos de casco. A Forja vende mais microrrobôs.";
      next.textContent="Ativar microrrobôs dos Oris · Grátis";
      radio.showModal();
    }
    losses=data.losses;
    if(data.kills>=3 && phase==="hunt"){
      phase="won";
      station.reward(75);
    }
  }
  function tick(dt,now,frozen){
    if(flight==="free" && nickname && !discovered() && state.pirates.some(b=>b.hp>0 && range(b)<=world.reach)){
      known=true;
      try { localStorage.setItem(discoveryKey,"1"); } catch {}
      if(mapDialog.open) drawMap();
    }
    if(!squad.online && !frozen){
      world.input(1,input(now));world.tick(dt);receive(world.snapshot(1));
    }else if(!squad.online && !paused && state.repairTime!=null){
      world.tickRepair(1,dt);
      receive(world.snapshot(1));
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
    const visible=flight==="free" && (mode===2 || distance()<1600 || state.hp<22 || working);
    hud.hidden=!visible;
    if(visible){
      const target=state.pirates[selected];
      const msg=mode!==2?"2 · Batalha":!target?"Tab · Selecionar pirata":
        (range(target)>world.reach?"Fora de alcance · Aproxime-se":"Ataque automático");
      const status=working ? "Microrrobôs · Casco "+state.hp+"/22" : msg;
      if(hud.textContent!==status)hud.textContent=status;
      hud.classList.toggle("hit",!!state.hit || state.hp<=6);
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
    if(flight==="free" && (mode===2 || distance()<1600 || state.hp<22 || state.repairTime!=null)){
      ctx.save();
      ctx.fillStyle="#051520";ctx.fillRect(-68,-109,136,22);
      ctx.fillStyle=state.hp>6?"#13775d":"#bd373e";ctx.fillRect(-66,-107,132*state.hp/22,18);
      ctx.font="bold 16px Arial";ctx.textAlign="center";ctx.fillStyle="white";
      ctx.fillText(Math.ceil(state.hp)+" / 22",0,-92);
      ctx.restore();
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
      ctx.shadowColor=ctx.strokeStyle=s.owner?"#28eaff":"#ff3421";ctx.shadowBlur=10;ctx.lineWidth=7;ctx.stroke();
      ctx.lineWidth=2.5;ctx.strokeStyle=s.owner?"#eeffff":"#ffe490";ctx.stroke();
    }
    ctx.shadowBlur=0;
    for(const burst of state.bursts){
      const t=burst.age/0.65;
      ctx.globalAlpha=1-t;
      ctx.strokeStyle="#ffbe53";ctx.lineWidth=7;
      ctx.beginPath();ctx.arc(burst.x-x,burst.y-y,15+t*108,0,Math.PI*2);ctx.stroke();
      for(let i=0;i<32;i++){
        const r=(20+t*155)*(0.5+0.5*Math.sin(i*9));
        ctx.fillStyle=i%2?"#ff7322":"#ffec9b";
        ctx.fillRect(burst.x-x+r*Math.sin(i*2.4),burst.y-y+r*Math.cos(i*2.4),9,9);
      }
    }
    ctx.restore();
    ctx.save();
    ctx.textAlign="center";ctx.font="900 23px Arial";
    ctx.lineWidth=4;ctx.strokeStyle="#130c1c";ctx.lineJoin="round";
    for(const e of state.impacts || []){
      const b=state.pirates[e.target];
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
  return {base,patrolRadius:world.patrolRadius,repair,rescue,hp:()=>state.hp,repairTime:()=>state.repairTime,drawRobots,discovered,selectNearest,stop,tracking,briefing,startHunt,thanks:()=>phase="thanks",input,receive,tick,objective,background,draw};
})();
