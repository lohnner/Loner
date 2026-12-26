const squad = (() => {
  const publicGame=location.origin==="https://lohnner.github.io" && location.pathname.startsWith("/Loner/");
  const epoch=publicGame?20261226:Number(document.documentElement.dataset.room);
  const badge=document.querySelector("#crew");
  const pilots=new Map(),sprites=new Map();
  let socket,slot=0,pad=0,limit=16,connecting=false,leaving=false;
  let repairReply;
  function repair(emergency,reply){
    if(socket?.readyState!==1 || connecting || repairReply) return reply(0);
    repairReply=reply;
    socket.send(JSON.stringify({repair:true,emergency}));
  }
  let lastSent=-Infinity;
  function receive(peer,state){
    const samples=peer.samples;
    if(!state || state[4]) { samples.length=0; return; }
    const now=performance.now();
    // Clientes antigos enviavam 0 ou 1 no último campo.
    const [x,y,a,l,,stamp]=state;
    const t=stamp>1 ? stamp : now;
    const prev=samples.at(-1);
    if(prev?.t===t)return;
    if(!prev || t<=prev.t || t-prev.t>450 || Math.hypot(x-prev.x,y-prev.y)>400){
      samples.length=0;
      peer.clockOffset=now-t;
    }else{
      // Usar a menor latência observada para não reproduzir atrasos de pacotes.
      peer.clockOffset=Math.min(peer.clockOffset+0.01,now-t);
    }
    samples.push({x,y,a,l,t});
    if(samples.length>16) samples.shift();
  }
  function pose(now,{samples,clockOffset}){
    // Dois intervalos de margem para interpolar entre posições reais.
    const t=now-clockOffset-70;
    while(samples.length>2 && samples[1].t<=t) samples.shift();
    const [p,q]=samples;
    if(!q || t<=p.t) return p;
    const u=(Math.min(t,q.t+35)-p.t)/(q.t-p.t);
    const angleDelta=Math.atan2(Math.sin(q.a-p.a),Math.cos(q.a-p.a));
    return {x:p.x+(q.x-p.x)*u,y:p.y+(q.y-p.y)*u,a:p.a+angleDelta*u,
      l:p.l+(q.l-p.l)*Math.min(1,u)};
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
    socket.onopen=()=>{clearTimeout(timer);socket.send(JSON.stringify({name}))};
    socket.onmessage=e=>{
      const data=JSON.parse(e.data);
      if("repairStarted" in data){
        if(data.fight) combat.receive(data.fight);
        repairReply?.(data.repairStarted);
        repairReply=null;
        return;
      }
      if(data.join){
        const first=!slot;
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
        const present=new Set();
        for(const update of data.peers){
          if(update.id===slot)continue;
          present.add(update.id);
          const peer=pilots.get(update.id)||{samples:[],clockOffset:0};
          Object.assign(peer,update);
          pilots.set(peer.id,peer);
          receive(peer,update.state);
        }
        for(const id of pilots.keys())if(!present.has(id))pilots.delete(id);
        const msg=(pilots.size+1)+"/"+limit+" · Online";
        if(badge.textContent!==msg)status(msg);
      }
      if(data.fight)combat.receive(data.fight);
    };
    socket.onclose=e=>{
      repairReply?.(0);
      repairReply=null;
      clearTimeout(timer);
      connecting=false;
      pilots.clear();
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
    document.querySelector("#speech").textContent="Teste multiplayer sem salvamento. Escolha um apelido público. Ao sair ou recarregar, seu progresso será reiniciado.";
    document.querySelector("#next").textContent="Entrar na sala · 16 pilotos";
    addEventListener("pagehide",()=>{leaving=true;socket?.close()});
    addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
  }
  function publish(now){
    if(!slot || connecting || now-lastSent<40 || socket.readyState!==1 || socket.bufferedAmount>1024) return;
    lastSent=now;
    socket.send(JSON.stringify(combat.input(now)));
  }
  function draw(scale){
    const now=performance.now();
    for(const peer of pilots.values())if(peer.samples.length)drawPilot(peer,scale,now);
  }
  function drawPilot(peer,scale,now){
    const {x:tx,y:ty,a,l}=pose(now,peer);
    const dx=(tx-x)*scale,dy=(ty-y)*scale;
    const model=fleet.model(peer?.model ?? Number(!!peer?.scraper));
    const size=148*scale*(model.scale || 1)*(0.78+0.22*l);
    const edge=Math.max(1,Math.abs(dx)/Math.max(1,width/2-104),Math.abs(dy)/Math.max(1,height/2-110));
    ctx.save();
    ctx.translate(dx/edge,dy/edge);
    ctx.fillStyle="#74f8ff";
    if(edge===1){
      ctx.save();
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
      ctx.drawImage(blueShip,-size/2,-size/2,size,size);
      ctx.scale(size,size);
      combat.drawRobots(ctx,peer?.repairTime);
      ctx.restore();
    }else{
      ctx.save();ctx.rotate(Math.atan2(dy,dx));
      ctx.beginPath();ctx.moveTo(11,0);ctx.lineTo(-6,-7);ctx.lineTo(-6,7);ctx.fill();ctx.restore();
    }
    ctx.font="bold 14px Arial";ctx.textAlign="center";ctx.lineWidth=4;ctx.strokeStyle="#061623";
    const label=peer.name+(edge>1?" · "+formatRange(Math.hypot(tx-x,ty-y)):"");
    const dyLabel=edge>1?24:-size*0.6;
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
  return {join,draw,publish,burst,repair,random,offset:()=>pad*135,pad:()=>pad,peers:()=>[...pilots.values()].filter(p=>p.state && !p.state[4]),online:!!epoch};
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
