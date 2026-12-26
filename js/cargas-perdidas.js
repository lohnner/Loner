"use strict";
const lostCargo=(()=>{
  const sprite=new Image();
  sprite.src="imagens/itens/carga-perdida.svg";
  const rack=document.querySelector("#smallCargo");
  const hour=3600000, reach=600;
  const drops=[], seen=new Set();
  let data={count:0,jobs:[],field:[],expires:0}, pull=null, message="", until=0;
  const key=()=>"loner.c1.v1."+nickname.toLowerCase().normalize("NFC")+career.scope();
  function save(){
    if(!testMode)try{pilotStore.setItem(key(),JSON.stringify(data))}catch{}
  }
  function restore(){
    if(testMode)return;
    try{
      const saved=JSON.parse(pilotStore.getItem(key()));
      if(saved && Array.isArray(saved.jobs) && Array.isArray(saved.field))data=saved;
    }catch{}
    renew();
  }
  function renew(){
    if(testMode || pull || Date.now()<data.expires)return;
    data.field=Array.from({length:6},(_,i)=>{
      const angle=(i+Math.random())*Math.PI/3;
      const r=(8+Math.random()*7)*unitsPerAU;
      return {x:home.x+r*Math.cos(angle),y:home.y+r*Math.sin(angle)};
    });
    data.expires=Date.now()+hour;
    save();
  }
  function seed(px,py){
    data.field=[{x:px-480,y:py+220},{x:px-515,y:py-230}];
  }
  function drop(w){
    if(!w.cargo || seen.has(w.id))return;
    seen.add(w.id);
    drops.push(w.starter?w:{x:w.x+155,y:w.y-60});
  }
  function inventory(){
    rack.hidden=ship!==fleet.hauler;
    if(rack.hidden)return;
    rack.querySelector("b").textContent=data.count+" / 2";
    rack.querySelectorAll("span").forEach((el,i)=>{
      el.classList.toggle("filled",i<data.count);
      el.textContent=i<data.count?"Carga perdida":"Livre";
    });
  }
  function nearest(){
    let target=null, best=reach;
    for(const list of [data.field,drops])for(const box of list){
      const d=Math.hypot(box.x-x,box.y-y);
      if(d<=best){target=box;best=d}
    }
    return target;
  }
  function notify(text){
    message=text;until=performance.now()+2400;
  }
  function collect(){
    if(pull || flight!=="free" || paused || ship!==fleet.hauler || assigned)return;
    if(data.count>=2)return notify("Suportes cheios · Leve as caixas à Rota Sul");
    const box=nearest();
    if(!box)return notify("Nenhuma carga ao alcance");
    pull={box,elapsed:0};
  }
  function status(){
    if(pull)return "Raio trator · Recolhendo carga";
    if(performance.now()<until)return message;
    if(data.count>=2)return "Suportes cheios · Sala de cargas da Rota Sul";
    if(nearest())return "3 · Recolher carga perdida";
    if(data.count)return "Leve a carga à porta direita da Rota Sul";
    if(freight.loaded())return "Entrega · Nave-mãe · "+formatRange(Math.hypot(x-home.x,y-home.y));
    return "3 · Coletar carga perdida";
  }
  function draw(scale,dt){
    if(nickname)renew();
    if(flight!=="free" || assigned || mode!==3 || ship!==fleet.hauler)pull=null;
    ctx.save();
    for(const list of [data.field,drops])for(const box of list){
      let dx=(box.x-x)*scale,dy=(box.y-y)*scale;
      if(box===pull?.box){
        pull.elapsed+=dt;
        const t=Math.min(1,pull.elapsed/1.35);
        const k=1-t*t*(3-2*t);
        dx*=k;dy*=k;
        ctx.save();
        ctx.lineCap="round";
        ctx.shadowBlur=14;ctx.shadowColor="#21cfff";
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(dx,dy);
        ctx.strokeStyle="#3fc7ff66";ctx.lineWidth=12;ctx.stroke();
        ctx.strokeStyle="#a8f6ff";ctx.lineWidth=3;ctx.stroke();
        ctx.setLineDash([6,22]);ctx.lineDashOffset=pull.elapsed*110;
        ctx.strokeStyle="white";ctx.lineWidth=5;ctx.stroke();
        ctx.restore();
      }
      if(Math.abs(dx)>width/2+60 || Math.abs(dy)>height/2+60)continue;
      const side=100*scale;
      ctx.save();
      ctx.translate(dx,dy);
      ctx.rotate(.13*Math.sin(time*1.5+box.x));
      ctx.shadowColor="#74eaff";ctx.shadowBlur=6+3*Math.sin(time*4);
      if(sprite.naturalWidth)ctx.drawImage(sprite,-side/2,-side/2,side,side);
      ctx.restore();
    }
    ctx.restore();
    if(pull && pull.elapsed>=1.35){
      const list=drops.includes(pull.box)?drops:data.field;
      list.splice(list.indexOf(pull.box),1);
      if(pull.box.starter)career.finish(3);
      else levels.gain(3,40);
      pull=null;
      data.count++;
      save();
      notify("Carga recolhida · "+data.count+"/2");
    }
  }
  const roll=n=>1+Math.floor(Math.random()*n);
  function contents(){
    const pool=[["Cobre",40],["Metal",35],["Sopa",3],["Microrrobôs",2],["Barra de cobre",2]];
    return Array.from({length:roll(3)},()=>{
      const [kind,max]=pool.splice(roll(pool.length)-1,1)[0];
      return {kind,qty:roll(max)};
    });
  }
  function countdown(ready){
    const seconds=Math.max(0,Math.ceil((ready-Date.now())/1000));
    return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,"0")).join(":");
  }
  function updateTimers(actions,show){
    for(const clock of actions.querySelectorAll("time[data-timer]")){
      const ready=Number(clock.dataset.timer);
      if(Date.now()>=ready)return show();
      clock.textContent=countdown(ready);
    }
  }
  function desk(action,show){
    const delay=testeCargas?10000:1800000;
    const label=testeCargas?"10 segundos":"30 minutos";
    if(data.count && data.jobs.length<2){
      action("Entregar uma caixa · "+label,()=>{
        if(!data.count || data.jobs.length>=2)return;
        data.count--;
        data.jobs.push({ready:Date.now()+delay,loot:contents()});
        save();show("Caixa entregue. Pode voltar quando o tempo acabar.");
      });
    }
    data.jobs.forEach((job,i)=>{
      const title="Caixa "+(i+1);
      if(job.ready>Date.now()){
        const clock=document.createElement("time");
        clock.dataset.timer=job.ready;
        clock.textContent=countdown(job.ready);
        action(title+" · Abrindo · ",()=>{},true).append(clock);
        return;
      }
      const list=job.loot.map(item=>item.kind+" × "+item.qty).join(", ");
      action("Retirar · "+list,()=>{
        if(!data.jobs.includes(job))return;
        if(!salvage.receiveLoot(job.loot))return show("Libere espaço no porão. Os itens ficam guardados aqui.");
        data.jobs.splice(data.jobs.indexOf(job),1);
        save();show("Recebido · "+list);
      }).classList.add("lootButton");
    });
    return "Eu sou o Bento. Abro até duas caixas ao mesmo tempo. Cada uma leva "+label+". Cargas na C1 · "+data.count+"/2.";
  }
  return {restore,seed,drop,collect,inventory,draw,status,desk,updateTimers,count:()=>data.count};
})();
