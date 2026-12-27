const squad = (() => {
  const publicGame=location.origin==="https://lohnner.github.io" && location.pathname.startsWith("/Loner/");
  const epoch=publicGame?20261226:Number(document.documentElement.dataset.room);
  const badge=document.querySelector("#crew");
  const pilots=new Map(),sprites=new Map();
  let ticket,socket,slot=0,pad=0,limit=16,connecting=false,leaving=false;
  let group=0,inviteTimer;
  const actions=document.querySelector("#pilotActions"),invite=document.querySelector("#partyInvite"),leave=document.querySelector("#partyLeave");
  function option(panel,label,run){
    const button=document.createElement("button");
    button.textContent=label;
    button.onclick=()=>{panel.hidden=true;run()};
    panel.append(button);
    return button;
  }
  function invitation({invite:id,name}){
    invite.textContent=name+" convidou você para o grupo";
    option(invite,"Aceitar",()=>burst({party:"accept",id}));
    option(invite,"Recusar",()=>burst({party:"decline",id}));
    invite.hidden=false;
    clearTimeout(inviteTimer);
    inviteTimer=setTimeout(()=>invite.hidden=true,20000);
  }
  leave.onclick=()=>burst({party:"leave"});
  addEventListener("pointerdown",e=>{if(!actions.contains(e.target))actions.hidden=true});
  addEventListener("contextmenu",e=>{
    if(!slot || flight!=="free" || paused || document.querySelector("dialog[open]"))return;
    const box=canvas.getBoundingClientRect();
    const px=e.clientX-box.left-box.width/2,py=e.clientY-box.top-box.height/2;
    if(Math.abs(px)>box.width/2 || Math.abs(py)>box.height/2)return;
    const distance=p=>Math.hypot(px-p.screen.dx,py-p.screen.dy);
    const peer=[...pilots.values()].filter(p=>p.samples.length && p.screen && distance(p)<=p.screen.r).sort((a,b)=>distance(a)-distance(b))[0];
    if(!peer)return;
    e.preventDefault();
    const id=peer.id;
    actions.textContent=peer.name;
    if(group && group===peer.group)option(actions,"Sair do grupo",leave.onclick);
    else {
      if(!peer.group)option(actions,"Convidar para o grupo",()=>{
        burst({party:"invite",id});
        bridgeUI.log("Convite enviado a "+peer.name+".");
      });
      const safe=combat.protectedAt(x,y) || combat.protectedAt(peer.state[0],peer.state[1]);
      const attack=option(actions,safe?"Protegido · PvE":"Atacar",()=>combat.attackPilot(id));
      attack.disabled=safe;
      if(!safe)attack.className="hostile";
    }
    actions.hidden=false;
    actions.style.left=Math.min(e.clientX,innerWidth-actions.offsetWidth-8)+"px";
    actions.style.top=Math.min(e.clientY,innerHeight-actions.offsetHeight-8)+"px";
  });
  let ping=null,bestEcho=Infinity,lastEcho;
  async function measurePing(){
    const link=socket;
    if(!slot || connecting || link?.readyState!==1)return;
    // O WebSocket local devolve a marca de tempo do próprio piloto a cada atualização.
    const echo=bestEcho;
    bestEcho=Infinity;
    const rtt=link.roundTrip?await link.roundTrip().catch(()=>null):null;
    if(link===socket && link.readyState===1){
      const ms=rtt??echo;
      ping=Number.isFinite(ms)?Math.round(ms):null;
    }
  }
  let repairReply;
  function repair(emergency,reply){
    if(socket?.readyState!==1 || connecting || repairReply) return reply(0);
    repairReply=reply;
    socket.send(JSON.stringify({repair:true,emergency}));
  }
  let lastSent=-Infinity;
  function receive(peer,state,now=performance.now()){
    const samples=peer.samples;
    if(!state || state[4]) { samples.length=0; return; }
    const [x,y,a,l,,stamp]=state;
    const t=stamp??now;
    const prev=samples.at(-1);
    if(prev && t<=prev.t && prev.t-t<45000000)return;
    if(!prev || t<prev.t || t-prev.t>550 || Math.hypot(x-prev.x,y-prev.y)>400){
      samples.length=0;
      peer.clockOffset=now-t;
      peer.jitter=0;
      peer.drawn=null;
    }else{
      // Mede o atraso extra de cada piloto, inclusive quando chegam pacotes em lote.
      const dt=now-peer.arrival;
      peer.clockOffset=Math.min(peer.clockOffset+dt*.001,now-t);
      const late=Math.max(now-t-peer.clockOffset,dt-55);
      peer.jitter=Math.max(peer.jitter*Math.exp(-dt/5000),Math.min(180,late));
    }
    peer.arrival=now;
    samples.push({x,y,a,l,t,roll:peer.roll||0,dock:peer.dock,engine:peer.engine||0});
    if(samples.length>24)samples.shift();
  }
  const shortAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
  function pose(now,peer){
    const {samples,clockOffset,drawn}=peer;
    const dt=now-peer.lastFrame;
    peer.lastFrame=now;
    // A margem aumenta com a instabilidade. Ajuste gradual evita saltos e recuos.
    const target=now-clockOffset-90-peer.jitter*.6;
    if(!drawn || dt>350)peer.playTime=target;
    else{
      const error=target-(peer.playTime+dt);
      peer.playTime+=dt*(1+Math.max(-.09,Math.min(.12,error/400)));
    }
    const t=peer.playTime=Math.min(peer.playTime,samples.at(-1).t+160);
    while(samples.length>2 && samples[1].t<=t) samples.shift();
    const [p,q]=samples;
    if(!q || t<=p.t)return peer.drawn={...p};
    // Na falta de uma amostra, mantém o rumo brevemente e desacelera até parar.
    const coast=Math.max(0,t-q.t-80);
    const u=(t-coast*coast/160-p.t)/(q.t-p.t);
    const a=p.a+shortAngle(q.a-p.a)*u;
    const view=drawn || {...p};
    const blend=drawn?1-Math.exp(-dt/26):1;
    view.x+=(p.x+(q.x-p.x)*u-view.x)*blend;
    view.y+=(p.y+(q.y-p.y)*u-view.y)*blend;
    view.a+=shortAngle(a-view.a)*blend;
    view.l=p.l+(q.l-p.l)*Math.min(1,u);
    view.roll=Math.max(0,(u>=1?q:p).roll-Math.max(0,peer.playTime-(u>=1?q:p).t)/2000);
    view.engine=u>=1?q.engine:p.engine;
    view.dock=u>=1?q.dock:p.dock;
    if(p.dock && q.dock && p.dock[0]===q.dock[0] && p.dock[1]===q.dock[1] && u<1){
      const [site,index,open,time]=p.dock;
      view.dock=[site,index,open+(q.dock[2]-open)*u,time<0?-1:time+(q.dock[3]-time)*u];
    }
    // A velocidade do motor acompanha o trecho exibido, não o instante de chegada do pacote.
    const velocity=1000*(1-coast/80)/(q.t-p.t);
    view.vx=(q.x-p.x)*velocity;
    view.vy=(q.y-p.y)*velocity;
    return peer.drawn=view;
  }
  function status(msg){
    badge.hidden=false;
    badge.textContent=msg;
  }
  function join(name){
    if (!epoch || slot) return true;
    if (!connecting) connect(name);
    return false;
  }
  function connect(name){
    connecting=true;
    if (!slot) {
      document.querySelector("#nick").disabled=true;
      document.querySelector("#next").disabled=true;
      document.querySelector("#next").textContent="Conectando…";
    }
    socket=publicGame?gameConnection():new WebSocket(new URL("voo",location.href).href.replace(/^http/,"ws"));
    const timer=setTimeout(()=>{if(socket.readyState===0)socket.close()},10000);
    socket.onopen=()=>{clearTimeout(timer);socket.send(JSON.stringify({name,resume:ticket}))};
    socket.onmessage=e=>{
      const data=JSON.parse(e.data);
      if(data.fit===false)salvage.fitFailed();
      if(data.stock)market.receive(data.stock,data.receipt);
      if(data.restored!=null)salvage.restoreHold(data.restored);
      if(data.loot)salvage.collected(data.loot);
      if(data.invite)return invitation(data);
      if(data.occupied)return rejectDock(...data.occupied);
      if("repairStarted" in data){
        if(data.fight) combat.receive(data.fight);
        repairReply?.(data.repairStarted);
        repairReply=null;
        return;
      }
      if(data.join){
        const first=!slot;
        ticket=data.ticket;
        slot=data.join;
        pad=data.pad;
        limit=data.capacity;
        connecting=false;
        if(first){
          next.disabled=false;
          next.click();
        }
      }
      if(data.peers){
        const now=performance.now();
        const present=new Set();
        const previousGroup=group;
        for(const update of data.peers){
          if(update.id===slot){
            if(group!==update.group){
              group=update.group||0;
              actions.hidden=invite.hidden=true;
              leave.hidden=!group;
            }
            const stamp=update.state?.[5];
            if(stamp!=null && stamp!==lastEcho){
              lastEcho=stamp;
              bestEcho=Math.min(bestEcho,(now-stamp+90000000)%90000000);
            }
            continue;
          }
          present.add(update.id);
          const peer=pilots.get(update.id)||{samples:[],clockOffset:0};
          Object.assign(peer,update);
          pilots.set(peer.id,peer);
          receive(peer,update.state,now);
        }
        for(const id of pilots.keys())if(!present.has(id))pilots.delete(id);
        if(group){
          const members=[...pilots.values()].filter(p=>p.group===group);
          const label="Grupo ("+(members.length+1)+") · Sair";
          if(leave.textContent!==label)leave.textContent=label;
          leave.title=members.map(p=>p.name).join(", ");
        }
        if((previousGroup || group) && mapDialog.open)drawMap();
        const msg=(pilots.size+1)+"/"+limit+" · Online";
        if(badge.textContent!==msg)status(msg);
      }
      if(data.fight)combat.receive(data.fight);
    };
    socket.onclose=e=>{
      salvage.cancelClaim();
      repairReply?.(0);
      repairReply=null;
      clearTimeout(timer);
      connecting=false;
      pilots.clear();
      group=0;
      actions.hidden=invite.hidden=leave.hidden=true;
      ping=null;bestEcho=Infinity;lastEcho=undefined;
      if(leaving)return;
      if(!slot){
        nick.disabled=false;
        next.disabled=false;
        next.textContent="Entrar na sala";
        speech.textContent=e.reason||"Não foi possível conectar. Tente novamente.";
        nick.focus();
      }else{

        status("Reconectando…");
        setTimeout(()=>connect(name),3000);
      }
    };
  }
  if(epoch){
    setInterval(measurePing,2000);
    document.querySelector("#speech").textContent="Teste multiplayer sem salvamento. Escolha um apelido público. Ao sair ou recarregar, seu progresso será reiniciado.";
    document.querySelector("#next").textContent="Entrar na sala · 16 pilotos";
    addEventListener("pagehide",()=>{leaving=true;socket?.close()});
    addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
  }
  function publish(now){
    if(!slot || connecting || now-lastSent<30 || socket.readyState!==1 || socket.bufferedAmount>1024) return;
    lastSent=now;
    const controls=combat.input(now),dock=dockState();
    const engine=enginePower();
    socket.send(JSON.stringify(dock || engine?{controls,dock,engine}:controls));
  }
  function prepare(){
    const now=performance.now();
    for(const peer of pilots.values())if(peer.samples.length)pose(now,peer);
  }
  function draw(scale,prepared=false){
    if(!prepared)prepare();
    for(const peer of pilots.values())if(peer.samples.length)drawPilot(peer,scale);
  }
  function ally(peer){return !!group && peer.group===group}
  function drawPilot(peer,scale){
    const {x:tx,y:ty,a,l,dock}=peer.drawn;
    const door=dock && hangars[dock[0]][dock[1]];
    const landing=door && dock[3]>=0;
    peer.screen=null;
    if(landing && dock[2]===0)return;
    const dx=(tx-x)*scale,dy=(ty-y)*scale;
    const model=fleet.model(peer?.model ?? Number(!!peer?.scraper));
    const size=148*scale*(model.scale||1)*(0.78+0.22*l);
    // Deixe o canvas recortar a nave até que o último canto do sprite saia da tela.
    const extent=size*.5*(Math.abs(Math.cos(a))+Math.abs(Math.sin(a)));
    const outside=Math.abs(dx)>width/2+extent || Math.abs(dy)>height/2+extent;
    if(outside && !ally(peer))return;
    const edge=outside?Math.max(Math.abs(dx)/Math.max(1,width/2-104),Math.abs(dy)/Math.max(1,height/2-110)):1;
    ctx.save();
    ctx.translate(dx/edge,dy/edge);
    const locked=combat.locked?.(peer.id);
    ctx.fillStyle=ally(peer)?"#80ffbe":locked?"#ff716d":"#74f8ff";
    if(!outside){
      if(!landing)peer.screen={dx,dy,r:Math.max(18,size*.55)};
      ctx.save();
      if(landing){
        drawLandingEffects(scale,model,door,dock[3]);
        ctx.translate(0,148*scale*.05*(1-l));
      }
      ctx.rotate(a);
      const sprite=model.image;
      let blueShip=sprites.get(sprite);
      if(!blueShip){
        blueShip=document.createElement("canvas");
        sprites.set(sprite,blueShip);
        blueShip.width=blueShip.height=384;
        const g=blueShip.getContext("2d");
        if(sprite===fleet.tug || sprite===fleet.loner)g.filter="hue-rotate(165deg)";
        g.drawImage(sprite,0,0,384,384);
      }
      if(peer.drawn.engine){
        ctx.save();
        ctx.scale(size,size);
        drawThruster(peer.drawn.engine,l);
        ctx.restore();
      }
      ctx.scale(size,size);
      if(!landing && peer.drawn.roll)drawRoll(blueShip,peer.drawn.roll);
      else ctx.drawImage(blueShip,-.5,-.5,1,1);
      if(peer.repairLeft>0)combat.drones(peer.repairLeft);
      ctx.restore();
      if(door && Math.hypot(tx-door.x,ty-door.y)<door.w){ctx.restore();return}
    }else{
      ctx.save();ctx.rotate(Math.atan2(dy,dx));
      ctx.beginPath();ctx.moveTo(11,0);ctx.lineTo(-6,-7);ctx.lineTo(-6,7);ctx.fill();ctx.restore();
    }
    ctx.font="bold 14px Arial";ctx.textAlign="center";ctx.lineWidth=4;ctx.strokeStyle="#061623";
    const bar=!outside && !landing && peer.hp!=null;
    if(bar)combat.drawHealth(peer.hp,scale,model,peer.maxHp);
    const label=peer.name+(outside?" · "+formatRange(Math.hypot(tx-x,ty-y)):"");
    const dyLabel=outside?24:bar?-(109+74*Math.max(0,(model.scale||1)-1))*scale-6:-size*0.6;
    ctx.strokeText(label,0,dyLabel);ctx.fillText(label,0,dyLabel);
    ctx.restore();
  }
  let seed=epoch>>>0;
  function random(){
    if(!epoch)return Math.random();
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function burst(data){
    if(socket?.readyState===1 && !connecting)socket.send(JSON.stringify(data));
  }
  return {ally,visible:id=>!!pilots.get(id)?.screen,join,prepare,draw,publish,burst,repair,random,ping:()=>ping,offset:()=>pad*135,pad:()=>pad,peers:()=>[...pilots.values()].filter(p=>p.state && !p.state[4]),online:!!epoch};
})();

// A sala de teste não grava o progresso do piloto no navegador nem no servidor.
const pilotStore=(()=>{
  if(!squad.online)return {
    getItem:key=>localStorage.getItem(key),
    setItem:(key,value)=>localStorage.setItem(key,value)
  };
  const session=new Map();
  return {getItem:key=>session.get(key)??null,setItem:(key,value)=>session.set(key,value)};
})();
