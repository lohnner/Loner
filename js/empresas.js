"use strict";
const career=(()=>{
  const dialog=document.querySelector("#companies");
  const list=document.querySelector("#companyList");
  const start=document.querySelector("#startCareer");
  const resume=document.querySelector("#continueCareer");
  const companies=()=>[
    {id:2,port:forge,role:"Mineração",color:"#875121",label:"Veio de cobre",job:"Extraia cobre do veio marcado",help:"3 · Mineração, H · Varredura e F · Extrair"},
    {id:4,port:police,role:"Patrulha",color:"#244e93",job:"Complete uma volta em cada um dos dois primeiros circuitos e derrote o pirata na terceira baliza"},
    {id:1,port:scrap,role:"Raspagem",color:"#215941",label:"Destroço",job:"Recupere o metal da nave marcada",help:"F · Saquear e H · Raspar o casco"},
    {id:3,port:freight,role:"Transporte",color:"#792838",label:"Carga perdida",job:"Recolha a caixa marcada",help:"3 · Puxar com o raio trator"}
  ];
  let company,job,choice;
  const key=()=>"loner.empresa.v1."+nickname.toLowerCase().normalize("NFC");
  const scope=()=>job?.run ? "."+job.run : "";
  function save(){
    try{pilotStore.setItem(key(),JSON.stringify(job))}catch{}
  }
  // Descobertas pertencem à carreira iniciada pela escolha da empresa.
  const knows=place=>job?.discoveries?.includes(place) || false;
  function discover(place){
    if(!job || knows(place))return;
    (job.discoveries??=[]).push(place);
    save();
  }
  function place(){
    const point=job.point;
    if(company.port===forge){
      const stone={...point,units:40+Math.floor(Math.random()*71),oreSprite:0,heat:300,
        detected:false,sprite:4,rotation:0,size:175,starter:true};
      field.push(stone);deposits.push(stone);
    }else if(company.port===scrap){
      recovery.remember([{...point,id:1000000001,a:.6,metal:40+Math.floor(Math.random()*71),starter:true}]);
    }else if(company.port===freight){
      lostCargo.drop({...point,id:"inicio",cargo:true,starter:true});
    }
  }
  function depart(){
    fleet.restore();
    lostCargo.restore();
    freight.restore();
    mission=job.stage==="done"?"complete":"company";
    revealPort(company.port,false);
    for(const port of outposts)if(knows(port.pin.id))revealPort(port,false);
    if(job.stage!=="pickup"){
      fleet.resume(job.id);
      if(job.stage==="job")place();
    }
    explainedModes=true;
    // Na primeira saída, escolha o hangar do lado da empresa.
    const west=company.port.x<home.x;
    bay=bays[(west?0:3)+[1,0,2][squad.pad()%3]];
    x=bay.x;y=bay.y;
    angle=west?-Math.PI/2:Math.PI/2;
    launch();
  }
  function begin(){
    radio.close();
    let saved;
    try{saved=JSON.parse(pilotStore.getItem(key()))}catch{}
    const previous=saved?.run && companies().find(c=>c.id===saved.id);
    if(previous){
      resume.hidden=false;
      resume.textContent="Continuar · "+previous.port.name;
      resume.onclick=()=>{
        company=previous;
        job=saved;
        dialog.close();
        depart();
      };
    }
    list.replaceChildren();
    for(const c of companies()){
      const b=document.createElement("button");
      b.style.setProperty("--tint",c.color);
      b.setAttribute("aria-pressed","false");
      b.innerHTML='<img alt=""><b></b><span></span><strong></strong>';
      b.querySelector("img").src=c.port.hull.src;
      b.querySelector("b").textContent=c.port.name;
      b.querySelector("span").textContent=c.role;
      b.querySelector("strong").textContent=fleet.model(c.id).title;
      b.onclick=()=>{
        choice=c;
        for(const btn of list.children)btn.setAttribute("aria-pressed",String(btn===b));
        start.disabled=false;
        start.textContent=(previous?"Nova partida · ":"Partir para ")+c.port.name;
      };
      list.append(b);
    }
    dialog.showModal();
  }
  dialog.oncancel=e=>e.preventDefault();
  start.onclick=()=>{
    if(!choice)return;
    company=choice;
    job={id:company.id,stage:"pickup",run:crypto.getRandomValues(new Uint32Array(4)).join("-")};
    save();dialog.close();depart();
  };
  const offered=id=>job?.stage==="pickup" && id===job.id;
  function claim(){
    const port=company.port;
    const a=Math.atan2(port.y-home.y,port.x-home.x)+(Math.random()-.5)*2.4;
    const r=2500+Math.random()*1800;
    if(port===police)job.round=police.newRoute();
    else job.point={x:port.x+r*Math.cos(a),y:port.y+r*Math.sin(a)};
    job.stage="job";
    place();save();
  }
  function finish(id){
    if(job?.stage!=="job" || job.id!==id)return;
    job.stage="done";save();
    mission="complete";
    station.reward(75);
    // Inclui o bônus de 60 XP. Os dois circuitos já renderam 20 XP na patrulha.
    levels.gain(id,id===4?80:100);
    const note=document.querySelector("#careerReceipt");
    note.textContent=company.port.name+" · Missão concluída · +75 CR";
    note.hidden=false;
    setTimeout(()=>note.hidden=true,4500);
    redraw=true;
  }
  const round=()=>job?.stage==="job" && job.id===4?job.round:police.daily();
  const ambush=()=>{
    const route=round();
    return route?.index===2?route.points[2]:null;
  };
  function saveRound(route){
    if(route===job?.round)save();
    else police.save();
  }
  function cleared(center){
    const point=ambush();
    if(!point || point.x!==center.x || point.y!==center.y)return;
    const route=round();
    if(route===job?.round)finish(4);
    else {
      police.report();
      levels.gain(4,20);
    }
  }
  function goal(){
    if(assigned)return null;
    const route=round();
    if(route)return route.points[route.index];
    return !job || job.stage==="done"?null:job.stage==="pickup"?company.port:job.point;
  }
  const label=()=>round()?"Baliza "+(round().index+1)+"/3":job.stage==="pickup"?company.port.name:company.label;
  const margin=90,tau=2*Math.PI;
  let lap=null,retryUntil=0;
  function trace(){
    const route=round();
    if(!route || route.index>=2 || assigned || mode>2 || (route===job?.round && fleet.id()!==4)){
      lap=null;
      return;
    }
    const point=route.points[route.index],dx=x-point.x,dy=y-point.y;
    const radius=trackRadius(point,Math.atan2(dy,dx));
    if(Math.abs(Math.hypot(dx,dy)-radius)>margin){
      if(lap && lap.max-lap.min>.1)retryUntil=time+2;
      lap=null;
      return;
    }
    const a=Math.atan2(dy,dx);
    if(!lap || lap.x!==point.x || lap.y!==point.y){
      lap={x:point.x,y:point.y,last:a,pos:a,min:a,max:a};
      retryUntil=0;
      return;
    }
    // Ângulo contínuo mesmo ao cruzar ±π. Repassar um trecho não soma distância.
    const delta=a-lap.last;
    lap.pos+=Math.atan2(Math.sin(delta),Math.cos(delta));
    lap.last=a;
    lap.min=Math.min(lap.min,lap.pos);
    lap.max=Math.max(lap.max,lap.pos);
    if(lap.max-lap.min>=tau-1e-8){
      lap=null;
      route.index++;
      saveRound(route);
      levels.gain(4,10);
      redraw=true;
    }
  }
  // A faixa desenhada e a leitura da posição usam o mesmo raio em cada direção.
  function trackRadius(point,a){
    switch(point.shape){
      case 1:return 460+96*Math.cos(2*a);
      case 2:return 465+57*Math.sin(3*a);
      case 3:return 480-38*Math.cos(4*a);
      default:return 430;
    }
  }
  function drawRing(point,scale,d){
    const warning=lap && Math.abs(d-trackRadius(point,lap.last))>margin*.74;
    const color=warning?"#ffbd5a":"#79d9ff";
    function line(a,offset){
      const r=(trackRadius(point,a)+offset)*scale;
      ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);
    }
    function arc(from,to,offset,reverse=false){
      const n=Math.ceil((to-from)*32);
      for(let i=0;i<n;i++)line(reverse?to-i/32:from+i/32,offset);
      line(reverse?from:to,offset);
    }
    function band(from,to,tint){
      ctx.beginPath();
      arc(from,to,margin);
      arc(from,to,-margin,true);
      ctx.closePath();ctx.fillStyle=tint;ctx.fill();
    }
    function stroke(offset,width,tint,from=0,to=tau){
      ctx.beginPath();arc(from,to,offset);
      ctx.strokeStyle=tint;ctx.lineWidth=width;ctx.stroke();
    }
    band(0,tau,warning?"#ffad351e":"#43bfff19");
    for(const side of [-margin,margin])stroke(side,1.5,color+"99");
    ctx.setLineDash([8,8]);stroke(0,2,color);ctx.setLineDash([]);
    if(!lap)return;
    band(lap.min,lap.max,"#24ffc21c");
    ctx.shadowColor="#32ffcd";ctx.shadowBlur=7;
    stroke(0,4,"#52ffd1",lap.min,lap.max);
    const end=lap.min===lap.pos?lap.max:lap.min;
    ctx.rotate(end);
    ctx.fillStyle="#fff6b0";
    ctx.fillRect((trackRadius(point,end)-margin)*scale,-2,2*margin*scale,4);
  }
  function guide(scale){
    const target=goal();
    if(!target || flight!=="free"){lap=null;return}
    const dx=target.x-x,dy=target.y-y,d=Math.hypot(dx,dy);
    const route=round(),daily=route && route!==job?.round;
    const pickup=!route && job.stage==="pickup";
    const ring=route && route.index<2;
    let title,info;
    if(ring){
      title=lap?"Volta · "+Math.floor(100*(lap.max-lap.min)/tau)+"%":"Complete uma volta na faixa";
      info=mode>2?"Use viagem ou batalha":lap?"Siga a faixa até fechar a volta":time<retryUntil?"Saiu da faixa · Volte para recomeçar":"Entre na faixa azul em qualquer sentido";
      if(d*scale<Math.hypot(width,height)/2+660*scale){
        ctx.save();
        ctx.translate(dx*scale,dy*scale);
        drawRing(target,scale,d);
        ctx.restore();
      }
    }else if(route){
      title="Derrote o pirata";
      info=mode===2?"Tab · Selecionar pirata":"2 · Batalha";
    }else{
      title=pickup?"Retire a "+fleet.model(job.id).title+" grátis":company.job;
      info=pickup?"H · Solicitar atracagem":company.help;
    }
    task.querySelector("b").textContent=title;
    if(!pickup && !daily && fleet.id()!==job.id)info="Equipe a "+fleet.model(job.id).title+" no hangar";
    if(!route && !pickup && company.port===forge && d<320 && mode===3 && !scanning)info=canMine()?"F · Extrair cobre":"H · Fazer varredura";
    if(!route && !pickup && company.port===freight && lostCargo.count()===2)info="Entregue uma caixa ao Bento na Rota Sul";
    hint.textContent=label()+" · "+formatRange(d)+(d<(pickup?1650:850)?" · "+info:" · Siga a rota amarela");
    if(d>(ring?trackRadius(target,Math.atan2(-dy,-dx))+margin:route?850:260)){
      ctx.save();
      const a=Math.atan2(dy,dx);
      const r=Math.min(d*scale,Math.min(width,height)*.28);
      ctx.rotate(a);ctx.translate(r,0);
      ctx.fillStyle="#ffd45f";ctx.strokeStyle="#382401";ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(11,0);ctx.lineTo(-7,-8);ctx.lineTo(-3,0);ctx.lineTo(-7,8);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.restore();
    }
  }
  return {begin,claim,offered,finish,goal,label,guide,trackRadius,trace,knows,discover,scope,ambush,cleared,active:()=>!!job && job.stage!=="done",
    description:()=>job.stage==="pickup"?"Retire sua nave grátis na loja da "+company.port.name+".":company.job+". Local marcado no mapa (M). Recompensa de 75 CR."};
})();
