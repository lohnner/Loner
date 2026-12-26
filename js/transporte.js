"use strict";
function createFreight(home) {
  const x=home.x+4050,y=home.y+3650,size=2180,scale=size/1254;
  const hull=new Image();
  hull.src="imagens/naves/transporte.png";
  const bays=[371,883].map((u,i)=>({
    id:i+1,freight:true,x:x+(u-627)*scale,y:y+122*scale,w:105*scale,h:54*scale
  }));
  const pin=document.querySelector("#freightPin");
  const hint=document.querySelector("#freightHint");
  const receipt=document.querySelector("#freightReceipt");
  const near=(px,py)=>Math.hypot(x-px,y-py)<=1650;
  function draw(px,py,zoom,dt) {
    const dx=x-px,dy=y-py;
    const divisor=Math.max(30,Math.abs(dx)/68,Math.abs(dy)/68);
    pin.setAttribute("transform","translate("+dx/divisor+" "+dy/divisor+")");
    if ((Math.abs(dx)-size/2)*zoom>width/2 || (Math.abs(dy)-size/2)*zoom>height/2) return;
    ctx.save();
    ctx.translate(dx*zoom,dy*zoom);
    ctx.scale(zoom,zoom);
    ctx.drawImage(hull,-size/2,-size/2,size,size);
    drawHangars(hull,size,x,y,bays,dt);
    ctx.restore();
  }
  const pay=60;
  const key=()=>"loner.rotasul.v1."+nickname.toLowerCase()+career.scope();
  let job=null;
  const loaded=()=>job?.state==="active";
  function restore() {
    if (testMode) return;
    try {
      const saved=JSON.parse(pilotStore.getItem(key()));
      if (saved?.state==="active" || saved?.state==="done") job=saved;
    } catch {}
  }
  function setState(state) {
    job={state,day:new Date().toDateString()};
    if (!testMode) {
      try { pilotStore.setItem(key(),JSON.stringify(job)); } catch {}
    }
  }
  function track() {
    if (hint.hidden===loaded()) hint.hidden=!loaded();
  }
  hint.textContent="Rota Sul · Entregue a encomenda na nave-mãe · "+pay+" CR";
  function contract(action,show) {
    restore();
    if (loaded()) return "Encomenda a bordo. A entrega é automática ao atracar na nave-mãe dos Oris.";
    if (job?.state==="done" && job.day===new Date().toDateString())
      return "Frete concluído · "+pay+" CR recebidos. Próxima carga à meia-noite.";
    const full=salvage.used()>=capacity;
    action("Aceitar frete · "+pay+" CR",()=>{
      if (salvage.used()>=capacity || loaded()) return show();
      setState("active");
      show();
    },full);
    return "Frete diário · Leve uma encomenda até a nave-mãe dos Oris. "+
      (full?"Libere um espaço no porão para aceitar.":"A carga ocupa um espaço. Você recebe "+pay+" CR ao atracar.");
  }
  function deliver() {
    if (!loaded()) return;
    restore();
    if (!loaded()) return;
    setState("done");
    station.reward(pay);
    levels.gain(3,60);
    receipt.textContent="Rota Sul · Encomenda entregue · +"+pay+" CR";
    receipt.hidden=false;
    setTimeout(()=>receipt.hidden=true,4000);
  }
  return {name:"Rota Sul",x,y,hull,pin,bays,near,draw,track,contract,loaded,restore,deliver};
}
