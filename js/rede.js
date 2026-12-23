const squad = (() => {
  const epoch=Number(document.documentElement.dataset.room);
  const badge=document.querySelector("#crew");
  let socket,peer,slot=0,connecting=false;
  let repairReply;
  function repair(emergency,reply){
    if(socket?.readyState!==1 || connecting || repairReply) return reply(0);
    repairReply=reply;
    socket.send(JSON.stringify({repair:true,emergency}));
  }
  const samples=[];
  let clockOffset=0,lastSent=-Infinity,blueShip;
  function receive(state){
    if(!state || state[4]) { samples.length=0; return; }
    const now=performance.now();
    // Clientes antigos enviavam 0 ou 1 no último campo.
    const [x,y,a,l,,stamp]=state;
    const t=stamp>1 ? stamp : now;
    const prev=samples.at(-1);
    if(!prev || t<=prev.t || t-prev.t>450 || Math.hypot(x-prev.x,y-prev.y)>400){
      samples.length=0;
      clockOffset=now-t;
    }else{
      // Usar a menor latência observada para não reproduzir atrasos de pacotes.
      clockOffset=Math.min(clockOffset+0.01,now-t);
    }
    samples.push({x,y,a,l,t});
    if(samples.length>16) samples.shift();
  }
  function pose(now){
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
    socket=new WebSocket(new URL("voo",location.href).href.replace(/^http/,"ws"));
    const timer=setTimeout(()=>{if(socket.readyState===0)socket.close()},10000);
    socket.onopen=()=>socket.send(JSON.stringify({name}));
    socket.onmessage=e=>{
      const data=JSON.parse(e.data);
      if("repairStarted" in data){
        if(data.fight) combat.receive(data.fight);
        repairReply?.(data.repairStarted);
        repairReply=null;
        return;
      }
      if(data.fight) return combat.receive(data.fight);
      if(data.join){
        const first=!slot;
        slot=data.join;
        connecting=false;
        status("1/2 · Aguardando piloto");
        if(first) {
          bay=bays[slot===1?4:3];
          x=bay.x;y=bay.y;
          next.disabled=false;
          next.click();
        }
      }else{
        peer=data.peer;
        receive(peer?.state);
        if(!peer || peer.name!==badge.dataset.peer){
          badge.dataset.peer=peer?.name||"";
          status(peer?"2/2 · "+peer.name:"1/2 · Aguardando piloto");
        }
      }
    };
    socket.onclose=e=>{
      repairReply?.(0);
      repairReply=null;
      clearTimeout(timer);
      connecting=false;
      peer=null;
      samples.length=0;
      if(!slot){
        nick.disabled=false;
        next.disabled=false;
        next.textContent="Entrar na sala";
        speech.textContent=e.reason||"Não foi possível conectar. Tente novamente.";
        nick.focus();
      }else{
        badge.dataset.peer="";
        status("Reconectando…");
        setTimeout(()=>connect(name),3000);
      }
    };
  }
  if(epoch){
    document.querySelector("#next").textContent="Entrar na sala · 2 pilotos";
    addEventListener("pagehide",()=>socket?.close());
  }
  function publish(now){
    if(!slot || now-lastSent<30 || socket.readyState!==1 || socket.bufferedAmount>1024) return;
    lastSent=now;
    socket.send(JSON.stringify(combat.input(now)));
  }
  function draw(scale){
    if(!samples.length) return;
    const {x:tx,y:ty,a,l}=pose(performance.now());
    const dx=(tx-x)*scale,dy=(ty-y)*scale;
    const size=148*scale*(0.78+0.22*l);
    const edge=Math.max(1,Math.abs(dx)/Math.max(1,width/2-104),Math.abs(dy)/Math.max(1,height/2-110));
    ctx.save();
    ctx.translate(dx/edge,dy/edge);
    ctx.fillStyle="#74f8ff";
    if(edge===1){
      ctx.save();
      ctx.rotate(a);
      if(!blueShip){
        blueShip=document.createElement("canvas");
        blueShip.width=blueShip.height=384;
        const g=blueShip.getContext("2d");
        g.filter="hue-rotate(165deg)";
        g.drawImage(ship,0,0,384,384);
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
  return {join,draw,publish,repair,random,offset:()=>slot===2?-240:0,peer:()=>peer,online:!!epoch};
})();
