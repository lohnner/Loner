"use strict";
const bridgeUI=(()=>{
  const el=id=>document.getElementById(id);
  const wide=matchMedia("(min-width: 980px) and (min-height: 610px)");
  const radar=el("radar");
  const mounts=[
    [miniMap,"radarMount"],[task,"ordersMount"],[el("vitals"),"meters"],
    [document.querySelector(".speed"),"speedMount"],[el("pullPanel"),"pullMount"],[el("skills"),"skillMount"]
  ].map(([node,id])=>{
    const anchor=document.createComment(id);
    node.before(anchor);
    return {node,anchor,parent:el(id)};
  });
  let expanded=true,active=false,zoom=0;
  function layout(){
    const show=wide.matches && expanded;
    if(active===show)return;
    active=show;
    document.body.classList.toggle("cockpit",show);
    for(const {node,anchor,parent} of mounts){
      if(show)parent.append(node);
      else anchor.after(node);
    }
    setZoom(show?zoom:0);
    resize();
  }
  function setZoom(value){
    zoom=Math.max(-1,Math.min(3,value));
    const r=[95,80,60,44,30][zoom+1];
    radar.dataset.radius=[32000,16000,12000,7500,3000][zoom+1];
    el("deckRadar").firstElementChild.style.scale=80/r;
    el("zoomIn").disabled=zoom===3;
    el("zoomOut").disabled=zoom===-1;
    el("sector").textContent=(80/r).toFixed(1).replace(".",",")+"×";
  }
  el("zoomIn").onclick=()=>setZoom(zoom+1);
  el("zoomOut").onclick=()=>setZoom(zoom-1);
  el("worldMap").onclick=()=>miniMap.click();
  el("deckRadar").onclick=toggleMap;
  el("openHold").onclick=()=>toggleCargo();
  el("panels").onclick=()=>{
    expanded=!expanded;
    el("panels").setAttribute("aria-pressed",String(expanded));
    layout();
  };
  wide.addEventListener("change",layout);
  const history=[],tabs=[...document.querySelectorAll(".logTabs button")];
  let filter=0;
  function renderLog(){
    const list=el("events");
    list.replaceChildren(...history.filter(row=>!filter || row.category===filter).map(row=>row.node));
    if(!list.childElementCount)list.textContent="Nenhum evento nesta sessão.";
    list.scrollTop=list.scrollHeight;
  }
  function log(message,category=0){
    const node=document.createElement("div"),stamp=document.createElement("time");
    stamp.textContent=new Date().toLocaleTimeString("pt-BR");
    node.className="event"+category;
    node.append(stamp,message);
    history.push({category,node});
    if(history.length>80)history.shift();
    if(!filter || category===filter)renderLog();
  }
  tabs.forEach((tab,i)=>tab.onclick=()=>{
    filter=i;
    tabs.forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));
    renderLog();
  });
  let sessionStart,initialCredits,earned=0;
  document.addEventListener("xpGain",e=>{
    log(e.detail.message,1);
    earned+=e.detail.amount;
    text("earnedXP","+"+earned+" XP");
  });
  const meters=el("meters").firstElementChild;
  let hp=28,model=-1,lastMode,lastTask,credits,frames=0,last=performance.now();
  const text=(id,value)=>{if(el(id).textContent!==value)el(id).textContent=value};
  const hall=el("hall"),walker=el("walker"),plan=el("deckRadar").firstElementChild;
  let lastRoom="";
  function updateRoom(){
    if(!station.inside()){
      lastRoom="";
      text("actionTitle","Habilidades");
      return;
    }
    const port=outposts.find(site=>site.bays.includes(bay));
    const room=hall.classList.contains("inCabin")?"Cabine de "+nickname:
      hall.classList.contains("sorting")?"Sala de cargas":"Convés";
    const label=(port?.name || "Nave-mãe")+" · "+room;
    if(lastRoom!==label && !hall.classList.contains("crossing")){
      lastRoom=label;
      log(label);
      text("locationName",label);
      text("actionTitle","Locais");
      plan.style.backgroundImage=getComputedStyle(hall).backgroundImage;
      const sites=[...hall.querySelectorAll(".site")].filter(b=>getComputedStyle(b).display!=="none");
      el("deckActions").replaceChildren(...sites.map(site=>{
        const button=document.createElement("button");
        button.textContent=site.textContent;
        button.onclick=()=>{if(!station.busy() && !paused)site.click()};
        return button;
      }));
    }
    const dot=plan.firstElementChild;
    dot.style.left=walker.style.left;
    dot.style.top=walker.style.top;
    plan.style.transformOrigin=walker.style.left+" "+walker.style.top;
    text("deckOrders","Clique em um local ou use WASD para caminhar e E para interagir.");
  }
  function refresh(){
    if(!nickname || gameStage==="welcome")return;
    const health=combat.hp(),balance=salvage.account();
    if(sessionStart===undefined){
      sessionStart=performance.now();
      initialCredits=balance;
    }
    if(model!==fleet.id()){
      model=fleet.id();
      el("shipArt").src=ship.src;
      text("modelName",fleet.name());
      text("callsign",nickname);
      log(nickname+" · "+fleet.name()+" em serviço.");
      hp=health;
    }
    if(mode!==lastMode){
      lastMode=mode;
      const name=modeButtons[mode-1].lastChild.textContent.trim();
      text("shipMode",name);
      log("Modo "+name+" ativado.");
    }
    if(credits!==undefined && credits!==balance)log((balance>credits?"+":"")+(balance-credits)+" CR · Conta "+balance+" CR.");
    credits=balance;
    if(hp!==health){
      log(health<hp?"Casco atingido · −"+(hp-health)+" PV":"Casco recuperado · +"+(health-hp)+" PV",2);
      hp=health;
    }
    const order=task.querySelector("b").textContent;
    if(frames && !task.hidden && lastTask!==order && !order.includes("%")){
      lastTask=order;
      log(order);
    }
    if(!active)return;
    updateRoom();
    text("shipMode",station.inside()?"Atracada":modeButtons[mode-1].lastChild.textContent.trim());
    const seconds=Math.floor((performance.now()-sessionStart)/1000);
    const clock=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60];
    text("elapsedFlight",clock.map(n=>String(n).padStart(2,"0")).join(":"));
    text("netCredits",(balance>initialCredits?"+":"")+(balance-initialCredits)+" CR");
    const ratio=health/fleet.maxHp()*100+"%";
    if(meters.lastElementChild.textContent!==health+" / "+fleet.maxHp()){
      meters.firstElementChild.style.width=ratio;
      meters.lastElementChild.textContent=health+" / "+fleet.maxHp();
    }
    text("occupied",salvage.used()+" / "+capacity);
    text("coords","X "+Math.round(x)+"   Y "+Math.round(y));
    salvage.quickInventory();
    const rail=el("starboard"),summary=el("sessionPanel");
    const available=rail.clientHeight-el("quickSlots").parentElement.offsetHeight
      -el("meters").parentElement.offsetHeight-el("shipArt").closest(".module").offsetHeight
      -el("skillMount").parentElement.offsetHeight-el("pullMount").offsetHeight;
    summary.hidden=available<122;
  }
  const brasilia=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  function updateClock(){
    const now=Date.now();
    text("brasilia",brasilia.format(now)+" BRT");
    const next=(Math.floor(now/3600000)+1)*3600000;
    el("brasilia").title="Horário de Brasília · Novos contêineres em Oris às "+brasilia.format(next);
  }
  updateClock();
  setInterval(updateClock,1000);
  function frame(now){
    if(!frames)last=now;
    frames++;
    if(now-last<900)return;
    text("frameRate",Math.round((frames-1)*1000/(now-last))+" FPS");
    if(squad.online){
      const ping=squad.ping();
      el("ping").hidden=false;
      text("ping","Ping "+(ping??"–")+" ms");
      el("ping").style.color=ping==null?"#9eb8ce":ping<90?"#87eeb6":ping<170?"#ffcc78":"#ff9087";
    }
    frames=0;last=now;
  }
  layout();
  refresh();
  setInterval(refresh,180);
  return {frame,log};
})();
