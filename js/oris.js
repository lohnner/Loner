// Coordenadas do piso na imagem original de 1536 × 1024.
const station = (() => {
  const byId = id => document.getElementById(id);
  const deck = byId("deck"), hall = byId("hall"), walker = byId("walker");
  const counter = byId("counter"), actions = byId("serviceActions");
  const vitals = byId("vitals"), walkHint = byId("walkHint");
  let px, py, target, nearby;
  const shop = {x:300,y:410,title:"Mercado de Jogadores",button:byId("shop")};
  const diner = {x:1260,y:410,title:"Loja de Suprimentos",button:byId("diner")};
  const hangar = {x:768,y:754,title:"Hangar",button:byId("hangar")};
  const cabin = {x:1290,y:705,doorX:1421,title:"Cabine do Piloto",button:byId("cabin")};
  const chest = {x:430,y:425,title:"Baú",button:byId("chest")};
  const table={x:768,y:665,title:"Abrir mesa de cargas",button:byId("crateTable")};
  const corners=[{x:602,y:474},{x:934,y:474},{x:934,y:660},{x:602,y:660}];
  const blocked=(x,y)=>x>602 && x<934 && y>474 && y<660;
  // Rota por até dois cantos quando a linha de caminhada atravessa a mesa.
  function crosses(a,b){
    let start=0,end=1;
    for(const k of ["x","y"]){
      const d=b[k]-a[k],lo=corners[0][k],hi=corners[2][k];
      if(!d){
        if(a[k]<=lo || a[k]>=hi)return false;
        continue;
      }
      const u=(lo-a[k])/d,v=(hi-a[k])/d;
      start=Math.max(start,Math.min(u,v));
      end=Math.min(end,Math.max(u,v));
    }
    return start<end;
  }
  function route(dest){
    const origin={x:px,y:py};
    if(!crosses(origin,dest))return dest;
    const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    let best=Infinity,path;
    for(const a of corners)for(const b of corners){
      if(crosses(origin,a) || crosses(a,b) || crosses(b,dest))continue;
      const length=dist(origin,a)+dist(a,b)+dist(b,dest);
      if(length<best){
        best=length;
        path={...a,next:a===b?dest:{...b,next:dest}};
      }
    }
    return path;
  }
  const exit = {x:768,y:820,title:"Voltar ao convés",button:byId("exitCabin")};
  const concourse=[shop,diner,hangar,cabin],quarters=[chest,exit,table];
  const miningShips = {x:276,y:410,title:"Naves Vesta",button:byId("miningShips")};
  const board = {x:768,y:410,title:"Quadro de missões",button:byId("dispatch")};
  const miningUpgrades = {x:1260,y:410,title:"Oficina Vesta",button:byId("miningUpgrades")};
  const factory = [miningShips,board,miningUpgrades,hangar];
  const fighters = {x:276,y:410,title:"Naves de combate",button:byId("fighters")};
  const armory = {x:1260,y:410,title:"Munição e melhorias",button:byId("armory")};
  const precinct = [fighters,board,armory,hangar];
  const scrapShips = {x:276,y:410,title:"Naves Garra",button:byId("scrapShips")};
  const scrapUpgrades = {x:1260,y:410,title:"Oficina Garra",button:byId("scrapUpgrades")};
  const yard = [scrapShips,board,scrapUpgrades,hangar];
  const freighters = {x:276,y:410,title:"Naves de carga e transporte",button:byId("freighters")};
  const freightParts = {x:1260,y:410,title:"Peças para naves de carga e transporte",button:byId("freightParts")};
  const toSorting={x:1290,y:705,title:"Entrar na sala de cargas",button:byId("toSorting"),doorX:1436};
  const fromSorting={x:200,y:705,title:"Voltar ao convés",button:byId("fromSorting"),doorX:46};
  const clerk={x:768,y:425,title:"Bento · Logística",button:byId("cargoClerk")};
  const terminal = [freighters,board,freightParts,hangar,toSorting];
  const sorting=[clerk,fromSorting];
  let crossing=false;
  async function slideDoor(open){
    if(open)playSound("porta");
    hall.classList.toggle("doorOpen",open);
    const panels=byId("cargoDoor").querySelectorAll("i");
    await Promise.all([...panels].flatMap(p=>p.getAnimations().map(a=>a.finished)));
  }
  async function walkTo(x,y){
    const distance=Math.hypot(x-px,y-py);
    if(!distance)return;
    drawPilot(true);
    await walker.animate([
      {left:px/15.36+"%",top:py/10.24+"%"},
      {left:x/15.36+"%",top:y/10.24+"%"}
    ],{duration:distance/320*1000}).finished;
    px=x;py=y;
    drawPilot(false);
  }
  async function crossDoor(){
    const home=sites===concourse || sites===quarters;
    const entering=sites===terminal || sites===concourse;
    const outer=home?cabin:toSorting,inner=home?exit:fromSorting;
    const origin=entering?outer:inner,destination=entering?inner:outer;
    crossing=true;
    walkHint.hidden=true;
    hall.classList.add("crossing");
    walker.style.setProperty("--face",entering?1:-1);
    // Contorna a moldura por baixo e só entra depois que as folhas se afastam.
    if(origin===exit){
      await walkTo(exit.x,exit.y);
      await walkTo(exit.x,1080);
    }else{
      await walkTo(px,778);
      await Promise.all([slideDoor(true),walkTo(origin.doorX,778)]);
      await walkTo(origin.doorX,home?592:620);
      await slideDoor(false);
    }
    await new Promise(resolve=>setTimeout(resolve,250));
    sites=home?(entering?quarters:concourse):(entering?sorting:terminal);
    hall.classList.toggle(home?"inCabin":"sorting",entering);
    if(destination===exit){
      updateTable();
      px=exit.x;py=1080;
      drawPilot(false);
      await walkTo(px,750);
    }else{
      px=destination.doorX;py=home?592:620;
      drawPilot(false);
      await slideDoor(true);
      await walkTo(px,778);
      await Promise.all([slideDoor(false),walkTo(destination.x,778)]);
    }
    hall.classList.remove("crossing");
    crossing=false;
    drawPilot(false);
  }
  let sites = concourse;
  function floorPoint(x,y) {
    const room = sites===quarters;
    const edge = room ? 165 : sites===terminal || sites===concourse ? 200 : sites===factory || sites===sorting ? 150 : 100;
    return {x:Math.max(edge,Math.min(1536-edge,x)),y:Math.max(room ? 390 : 365,Math.min(room ? 860 : 780,y))};
  }
  let fuel = 100;
  function burn(distance,serviceSeconds=0) {
    fuel = Math.max(0,Math.min(100,fuel+serviceSeconds-distance/1600));
    const gauge = byId("fuel");
    const label = fuel ? "Combustível "+Math.ceil(fuel)+"%" : "0% · Emergência";
    if (gauge.textContent!==label) {
      gauge.textContent = label;
      byId("fuelFill").style.width = Math.ceil(fuel)+"%";
    }
    gauge.classList.toggle("low",fuel<=20);
  }
  const inside = () => !deck.hidden;
  const busy = () => crossing || byId("withdraw").open || counter.open || fleet.busy();
  const stats=()=>salvage.account()+" CR";

  function refresh() {
    burn(0);
    vitals.hidden = false;
    vitals.querySelector("b").textContent=stats();
  }

  function enter({rescue=false}={}) {
    keys.clear();
    stopShip();
    px = 768;
    py = 694;
    target = null;
    sites = bay.freight ? terminal : bay.scrap ? yard : bay.police ? precinct : bay.forge ? factory : concourse;
    if(!rescue)fleet.arrive();
    hall.classList.toggle("inOris",sites===concourse);
    hall.classList.toggle("inFreight",sites===terminal);
    hall.classList.toggle("inScrap",sites===yard);
    hall.classList.toggle("inPolice",sites===precinct);
    hall.classList.toggle("inForge",!!bay.forge);
    hall.classList.remove("inCabin","sorting");
    deck.hidden = false;
    document.body.classList.add("aboard");
    hangar.title = "Hangar "+bay.id;
    hangar.button.textContent = hangar.title;
    refresh();
    drawPilot(false);
  }

  function drawPilot(moving) {
    walker.style.zIndex=sites===quarters && py<590?"0":"";
    walker.style.left = px/1536*100+"%";
    walker.style.top = py/1024*100+"%";
    walker.classList.toggle("walking",moving);
    nearby=null;
    let closest=152;
    for(const site of sites){
      const d=site===table?Math.hypot(Math.max(0,Math.abs(px-768)-138),Math.max(0,Math.abs(py-565)-72))+55:Math.hypot(site.x-px,site.y-py);
      if(d<closest){nearby=site;closest=d}
    }
    for (const site of sites) site.button.classList.toggle("near",site===nearby);
    walkHint.hidden=nearby!==table || crossing;
    if(!walkHint.hidden)walkHint.textContent="E · Abrir mesa";
  }

  function tick(dt) {
    if (gameStage==="welcome") return;
    if(vitals.hidden)refresh();
    if (!inside()) return;
    let dx = keys.has("D")-keys.has("A"), dy = keys.has("S")-keys.has("W");
    if (dx || dy) target = null;
    if (target) {
      dx = target.x-px;
      dy = target.y-py;
    }
    const distance = Math.hypot(dx,dy);
    const step=dt*320;
    if (distance) {
      const ratio = (target ? Math.min(step,distance) : step)/distance;
      const point = floorPoint(px+dx*ratio,py+dy*ratio);
      if(sites===quarters && !target){
        if(blocked(point.x,py))point.x=px<=602?602:934;
        if(blocked(point.x,point.y))point.y=py<=474?474:660;
      }
      px = point.x;
      py = point.y;
      if (dx) walker.style.setProperty("--face",dx<0 ? -1 : 1);
    }
    drawPilot(distance>0);
    if (target && distance<=step) {
      const arrived = target;
      target = arrived.next || null;
      if (arrived===nearby) interact();
    }
  }

  function key(e) {
    if (e.code==="KeyP") return togglePause();
    if (paused) return;
    if (/^Key[WASD]$/.test(e.code)) keys.add(e.code[3]);
    if (e.code==="KeyE" || (e.code==="KeyH" && nearby===hangar)) interact();
  }

  hall.onclick = e => {
    if (paused || crossing) return;
    const rect = hall.getBoundingClientRect();
    let dest = sites.find(site=>site.button.contains(e.target));
    const cx = (e.clientX-rect.left)*1536/rect.width;
    const cy = (e.clientY-rect.top)*1024/rect.height;
    if (!dest && (sites===terminal || sites===concourse) && cx>1340 && cy>=410 && cy<710)dest=sites===terminal?toSorting:cabin;
    if (!dest && sites===sorting) {
      if(cx<150 && cy>395 && cy<760)dest=fromSorting;
      if(cy<355 && cx>495 && cx<1040)dest=clerk;
    } else if (!dest && sites===quarters) {
      if(blocked(cx,cy))dest=table;
      if (cy<355 && cx>340 && cx<525) dest = chest;
      if (cy>880 && Math.abs(cx-768)<180) dest = exit;
    } else if (!dest && sites.includes(board)) {
      if (cy<330) dest = cx<512 ? sites[0] : cx<1024 ? board : sites[2];
      if (cy>800 && Math.abs(cx-768)<370) dest=hangar;
    } else if (!dest) {
      if (cy<330 && cx<500) dest = shop;
      if (cy<330 && cx>1036) dest = diner;
      if (cy>800 && Math.abs(cx-768)<370) dest = hangar;
    }
    if (dest && dest===nearby) return interact();
    target = dest || floorPoint(cx,cy);
    if(sites===quarters)target=route(target);
  };

  function action(label,run,disabled=false) {
    const button = document.createElement("button");
    button.textContent = label;
    button.disabled = disabled;
    button.onclick = () => {
      run();
      refresh();
      drawPilot(false);
    };
    actions.append(button);
    return button;
  }

  function interact() {
    if (!nearby || busy() || !inside()) return;
    keys.clear();
    target = null;
    drawPilot(false);
    if([toSorting,fromSorting,cabin,exit].includes(nearby))return crossDoor();
    if(nearby===table){
      byId("tradingPost").hidden=true;
      market.header("crateTable","oris");
      counter.querySelector("small").textContent="CABINE DO PILOTO";
      counter.querySelector("h2").textContent="Mesa de cargas";
      counter.showModal();
      updateTable();
      return;
    }
    if(nearby===chest)return toggleCargo("chest");
    if (nearby===scrapShips) return fleet.open(1);
    if (nearby===miningShips) return fleet.open(2);
    if (nearby===freighters) return fleet.open(3);
    if (nearby===fighters) return fleet.open(4);
    showCounter();
    counter.showModal();
  }

  function updateTable(receipt){
    const left=Math.max(0,Math.ceil((market.opening()-Date.now())/1000));
    const ready=market.opening() && !left;
    hall.classList.toggle("unsealing",left>0);
    hall.classList.toggle("crateReady",!!ready);
    const count=market.crates();
    const time=[Math.floor(left/60),left%60].map(n=>String(n).padStart(2,"0")).join(":");
    const timer=byId("tableTimer");
    timer.hidden=!market.opening();
    timer.textContent=ready?"Carga pronta":time;
    if(!counter.open || nearby!==table)return;
    if(ready && market.contents()?.items){
      counter.close();
      toggleCargo({id:"container",items:market.contents().items});
      return;
    }
    counter.querySelector("strong").textContent=count+(count===1?" carga":" cargas")+" no porão";
    counter.querySelector("p").textContent=receipt || (left?"A mesa continua trabalhando mesmo se você sair da cabine.":
      ready?"A carga está aberta. Recolha o conteúdo para liberar a mesa.":
      count?"A mesa abre uma carga por vez. Você pode sair e voltar depois.":"Procure contêineres em Oris ou após destruir inimigos. Aproxime-se e use 5.");
    actions.replaceChildren();
    if(ready && !receipt){
      market.submit({action:"collect"});
      return;
    }
    const button=action(left?"Abrindo · "+time:ready?"Ver contêiner":"Colocar carga · 30 min",()=>{
      button.disabled=true;
      market.submit({action:ready?"collect":"unseal"});
    },!!left || (!ready && !count));
    const icon=new Image();
    icon.src="imagens/itens/conteiner.png";icon.alt="";
    button.prepend(icon);
  }
  setInterval(()=>{
    if(sites===quarters && hall.classList.contains("unsealing"))updateTable();
  },1000);

  function showCounter(message,selected=0) {
    actions.replaceChildren();
    const scene=sites===terminal?"rota-sul-portas":sites===sorting?"rota-sul-cargas":
      sites===yard?"raspagem":sites===precinct?"policia":sites===factory?"vesta-conves":"oris";
    market.header(nearby.button.id,scene);
    counter.querySelector("h2").textContent = nearby.title;
    counter.querySelector("strong").textContent=stats();
    counter.querySelector("small").textContent = sites===terminal || sites===sorting ? "ROTA SUL  /  CARGA E TRANSPORTE" :
      sites===yard ? "GARRA  /  ESTALEIRO" :
      sites===precinct ? "SENTINELA  /  POLÍCIA ESPACIAL" :
        sites===factory ? "VESTA  /  FORJA ORBITAL" : "ORIX  /  NAVE-MÃE";
    let info;
    const trading=nearby===shop || nearby===diner;
    byId("tradingPost").hidden=!trading;
    if(trading){
      market.open(nearby===shop);
      info="Deposite créditos com o botão direito no inventário para pagar pela conta.";
    }else if(nearby===board){
      info="Nenhuma missão disponível no momento.";
    }else if(nearby!==hangar){
      info="Nenhum serviço disponível no momento.";
    } else {
      info="A "+fleet.name()+" está pronta para voltar ao espaço.";
      action("Decolar para o universo",()=>{
        counter.close();
        deck.hidden = true;
        document.body.classList.remove("aboard");
        launch();
      }).prepend(ship.cloneNode());
      fleet.alternatives(action,showCounter);
    }
    counter.querySelector("p").textContent=message||info;
  }
  byId("backDeck").onclick = () => counter.close();
  function reward(amount){const ok=salvage.reward(amount);refresh();return ok}
  return {updateTable,inside,busy,stats,enter,key,tick,burn,refresh,reward,credits:()=>salvage.credits(),empty:()=>fuel===0};
})();
