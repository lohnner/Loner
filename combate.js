const combat=(()=>{
  const world=createBattle(),base=world.base;
  const fighter=new Image(),fort=new Image();
  fighter.src="pirata.png";fort.src="base-pirata.png";
  const hud=document.querySelector("#battleHud");
  let phase="locked",selected=-1,received=0,losses=0;
  let state={hp:22,kills:0,pirates:[],shots:[],bursts:[]};
  let lastShot=0,lastHull=22;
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
      speech.textContent="Siga o sinal vermelho no radar. Ao encontrar a patrulha, você vai registrar a base no mapa. Aperte 2 para entrar em batalha e Tab para selecionar o pirata mais próximo. O canhão dispara a cada 2 segundos. Quando derrubar o alvo, aperte Tab de novo.";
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
    for(const s of data.shots){
      if(s.id<=lastShot)continue;
      lastShot=s.id;
      if(Math.hypot(s.x-x,s.y-y)<950) sound(s.owner?1050:480,85,0.14,0.075);
    }
    if(data.hp<lastHull || data.kills>state.kills) sound(155,28,0.35,0.2);
    lastHull=data.hp;
    state=data;
    if(!state.pirates[selected]?.hp)stop();
    if(data.losses>losses && flight==="free"){
      stop();releaseControls();assigned=null;
      speed=lift=angle=0;x=bay.x;y=bay.y;
      flight="docked";scanning=false;
      station.enter();
      greeting.textContent="Resgate dos Oris";
      speech.textContent="Seu casco não resistiu. Trouxemos a Loner de volta ao hangar para reparos. A carga está intacta e as baixas da patrulha continuam valendo.";
      next.textContent="Voltar ao convés";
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
    }
    const visible=flight==="free" && (mode===2 || distance()<1600 || state.hp<22);
    hud.hidden=!visible;
    if(visible){
      const target=state.pirates[selected];
      const msg=mode!==2?"2 · Batalha":!target?"Tab · Selecionar pirata mais próximo":
        (range(target)>world.reach?"Fora de alcance · Aproxime-se":"Ataque automático · 2 s")+"   |   Tab · Alvo mais próximo";
      if(hud.textContent!==msg)hud.textContent=msg;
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
    if(flight==="free" && (mode===2 || distance()<1600 || state.hp<22)){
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
  }
  return {base,discovered,selectNearest,stop,tracking,briefing,startHunt,thanks:()=>phase="thanks",input,receive,tick,objective,background,draw};
})();
