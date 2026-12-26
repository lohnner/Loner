"use strict";
function createPolice(home) {
  const x=home.x+3350,y=home.y-3050,size=2180,scale=size/1254;
  const hull=new Image();
  hull.src="imagens/naves/policia.png";
  const bays=[306,948].map((u,i)=>({
    id:i+1,police:true,x:x+(u-627)*scale,y:y+73*scale,w:117*scale,h:69*scale
  }));
  const pin=document.querySelector("#policePin");
  const hint=document.querySelector("#patrolHint");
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

  const routes=[
    {name:"Setor Leste",pay:40},
    {name:"Setor Norte",pay:70}
  ];
  function newRoute(route=Math.floor(Math.random()*2)){
    const angle=(route? -2.65 : -.65)+Math.random()*.3;
    const points=[0,1,2].map(i=>{
      const a=angle+i*.63,r=2300+Math.random()*800;
      return {x:Math.round(x+r*Math.cos(a)),y:Math.round(y+r*Math.sin(a))};
    });
    const first=Math.floor(Math.random()*4);
    points[0].shape=first;
    points[1].shape=(first+1+Math.floor(Math.random()*3))%4;
    return {points,index:0};
  }
  const daily=()=>patrol?.state==="active"?patrol.round:null;
  function report(){
    patrol.state="ready";
    save();
  }
  let patrol, nextCheck=0;
  const key=()=>"loner.sentinela.v1."+nickname.toLowerCase()+career.scope();
  function save() {
    if (!testePolicia) {
      try { pilotStore.setItem(key(),JSON.stringify(patrol)); } catch {}
    }
    nextCheck=0;
  }
  function today() {
    const day=new Date().toDateString();
    if (!testePolicia) {
      try {
        const saved=JSON.parse(pilotStore.getItem(key()));
        if (saved?.day===day && routes[saved.route]) patrol=saved;
      } catch {}
    }
    if (patrol?.day!==day) {
      patrol={day,route:Math.floor(Math.random()*routes.length),state:"offer"};
      save();
    }
    return patrol;
  }
  function contract(action,show) {
    const {day,state,route}=today(), {name,pay}=routes[route];
    if (state==="done") return "Patrulha concluída · "+pay+" CR recebidos. Próxima ronda à meia-noite.";
    if (state==="active") return name+" · Baliza "+(patrol.round.index+1)+"/3. Complete uma volta nas duas primeiras em viagem ou batalha. Derrote o pirata na última e retorne à Sentinela.";
    const ready=state==="ready";
    action(ready?"Entregar relatório · "+pay+" CR":"Aceitar patrulha",()=>{
      const current=today();
      if (current.day!==day || current.state!==state) return show();
      current.state=ready?"done":"active";
      if(!ready)current.round=newRoute(route);
      save();
      if (ready){
        station.reward(pay);
        levels.gain(4,60);
      }
      show();
    });
    return ready ? "Ronda concluída no "+name+". Entregue o relatório para receber o pagamento." :
      name+" · Dê uma volta em cada uma das duas primeiras pistas sem sair da faixa. Derrote o pirata na terceira baliza e volte antes da meia-noite para receber "+pay+" CR.";
  }
  function track() {
    if (!nickname || flight!=="free") return;
    const now=Date.now();
    if (now>=nextCheck) {
      today();
      nextCheck=now+3000;
    }
    const text=patrol.state==="ready" ? "Patrulha · Entregue o relatório na Sentinela" : "";
    if (hint.textContent!==text) hint.textContent=text;
    if (hint.hidden!==!text) hint.hidden=!text;
  }
  return {name:"Sentinela",x,y,hull,pin,bays,near,draw,contract,track,newRoute,daily,report,save};
}
