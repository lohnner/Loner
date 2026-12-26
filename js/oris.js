// Coordenadas do piso na imagem original de 1536 × 1024.
const station = (() => {
  const byId = id => document.getElementById(id);
  const deck = byId("deck"), hall = byId("hall"), walker = byId("walker");
  const counter = byId("counter"), actions = byId("serviceActions");
  const vitals = byId("vitals"), walkHint = byId("walkHint");
  const copperPrice = 25, mealPrice = 10;
  let credits = 1000, fullness = 65, voucher = false;
  let px, py, target, nearby;
  const shop = {x:300,y:410,title:"Forja",button:byId("shop")};
  const diner = {x:1260,y:410,title:"Restaurante dos Oris",button:byId("diner")};
  const hangar = {x:768,y:754,title:"Hangar",button:byId("hangar")};
  const pump = {x:1180,y:749,title:"Bomba de combustível",button:byId("pump")};
  const cabin = {x:327,y:750,title:"Cabine do Piloto",button:byId("cabin")};
  const chest = {x:430,y:425,title:"Baú",button:byId("chest")};
  const fridge = {x:1340,y:425,title:"Geladeira",button:byId("fridge")};
  const exit = {x:768,y:820,title:"Voltar ao convés",button:byId("exitCabin")};
  const concourse = [shop,diner,hangar,pump,cabin], quarters = [chest,fridge,exit];
  const miningShips = {x:276,y:410,title:"Naves de mineração",button:byId("miningShips")};
  const board = {x:768,y:410,title:"Quadro de missões",button:byId("dispatch")};
  const miningUpgrades = {x:1260,y:410,title:"Refinaria e comércio",button:byId("miningUpgrades")};
  const factory = [miningShips,board,miningUpgrades,hangar];
  const fighters = {x:276,y:410,title:"Naves de combate",button:byId("fighters")};
  const armory = {x:1260,y:410,title:"Munição e melhorias",button:byId("armory")};
  const precinct = [fighters,board,armory,hangar];
  const scrapShips = {x:276,y:410,title:"Naves de raspagem",button:byId("scrapShips")};
  const scrapUpgrades = {x:1260,y:410,title:"Oficina de raspagem",button:byId("scrapUpgrades")};
  const yard = [scrapShips,board,scrapUpgrades,hangar];
  const freighters = {x:276,y:410,title:"Naves de carga e transporte",button:byId("freighters")};
  const freightParts = {x:1260,y:410,title:"Peças para naves de carga e transporte",button:byId("freightParts")};
  const toSorting={x:1290,y:705,title:"Entrar na sala de cargas",button:byId("toSorting"),doorX:1436};
  const fromSorting={x:200,y:705,title:"Voltar ao convés",button:byId("fromSorting"),doorX:46};
  const clerk={x:768,y:425,title:"Bento · Abrir cargas",button:byId("cargoClerk")};
  const terminal = [freighters,board,freightParts,hangar,toSorting];
  const sorting=[clerk,fromSorting];
  let crossing=false;
  async function slideDoor(open){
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
    const entering=sites===terminal;
    const origin=entering?toSorting:fromSorting;
    const destination=entering?fromSorting:toSorting;
    crossing=true;
    walkHint.hidden=true;
    hall.classList.add("crossing");
    walker.style.setProperty("--face",entering?1:-1);
    // Contorna a moldura por baixo e só entra depois que as folhas se afastam.
    await walkTo(px,778);
    await Promise.all([slideDoor(true),walkTo(origin.doorX,778)]);
    await walkTo(origin.doorX,620);
    await slideDoor(false);
    await new Promise(resolve=>setTimeout(resolve,250));
    sites=entering?sorting:terminal;
    hall.classList.toggle("sorting",entering);
    px=destination.doorX;
    drawPilot(false);
    await slideDoor(true);
    await walkTo(px,778);
    await Promise.all([slideDoor(false),walkTo(destination.x,778)]);
    hall.classList.remove("crossing");
    crossing=false;
    walkHint.hidden=false;
    drawPilot(false);
  }
  let sites = concourse;
  function changeRoom(toCabin) {
    sites = toCabin ? quarters : concourse;
    hall.classList.toggle("inCabin",toCabin);
    px = toCabin ? exit.x : cabin.x;
    py = toCabin ? 750 : 692;
    refresh();
    drawPilot(false);
  }
  function floorPoint(x,y) {
    const room = sites===quarters;
    const edge = room ? 165 : sites===terminal ? 200 : sites===factory || sites===sorting ? 150 : 100;
    return {x:Math.max(edge,Math.min(1536-edge,x)),y:Math.max(room ? 390 : 365,Math.min(room ? 860 : 780,y))};
  }
  let fuel = 100;
  function burn(distance) {
    fuel = Math.max(0,fuel-distance/1600);
    const gauge = byId("fuel");
    const label = fuel ? "Combustível "+Math.ceil(fuel)+"%" : "0% · Emergência";
    if (gauge.textContent!==label) {
      gauge.textContent = label;
      byId("fuelFill").style.width = Math.ceil(fuel)+"%";
    }
    gauge.classList.toggle("low",fuel<=20);
  }
  function eatSoup() {
    if (fullness>=100) return false;
    fullness = 100;
    refresh();
    return true;
  }
  const inside = () => !deck.hidden;
  const busy = () => crossing || counter.open || fleet.busy();
  const stats = () => credits+" CR · Saciedade "+Math.ceil(fullness)+"%";

  function refresh() {
    burn(0);
    vitals.hidden = false;
    vitals.querySelector("b").textContent = credits+" CR";
    vitals.querySelector("span").textContent = "Saciedade "+Math.ceil(fullness)+"%";
    byId("satietyFill").style.width = fullness+"%";
    vitals.classList.toggle("hungry",fullness<=20);
    shop.button.textContent = needsDelivery() ? "◆ Forja" : "Forja";
    diner.button.textContent = voucher ? "Sopa grátis" : "Restaurante";
  }

  function enter({rescue=false}={}) {
    keys.clear();
    stopShip();
    px = 768;
    py = 694;
    target = null;
    sites = bay.freight ? terminal : bay.scrap ? yard : bay.police ? precinct : bay.forge ? factory : concourse;
    if(!rescue)fleet.arrive();
    hall.classList.toggle("inFreight",sites===terminal);
    if (sites===concourse) freight.deliver();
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
    walker.style.left = px/1536*100+"%";
    walker.style.top = py/1024*100+"%";
    walker.classList.toggle("walking",moving);
    nearby = sites.find(site => Math.hypot(site.x-px,site.y-py)<152);
    for (const site of sites) site.button.classList.toggle("near",site===nearby);
    const hintText = nearby ? "E · "+nearby.title : "Clique no piso ou use WASD";
    const status = hintText+"   /   Cobre × "+copper+(fullness<=20 ? "   /   Fome · Procure o restaurante" : "");
    if (walkHint.textContent!==status) walkHint.textContent = status;
  }

  function tick(dt) {
    if (mission==="welcome") return;
    const before = Math.ceil(fullness);
    fullness = Math.max(0,fullness-dt/15);
    if (before!==Math.ceil(fullness) || vitals.hidden) refresh();
    if (!inside()) return;
    let dx = keys.has("D")-keys.has("A"), dy = keys.has("S")-keys.has("W");
    if (dx || dy) target = null;
    if (target) {
      dx = target.x-px;
      dy = target.y-py;
    }
    const distance = Math.hypot(dx,dy);
    const step = dt*(fullness<=20 ? 230 : 320);
    if (distance) {
      const ratio = (target ? Math.min(step,distance) : step)/distance;
      const point = floorPoint(px+dx*ratio,py+dy*ratio);
      px = point.x;
      py = point.y;
      if (dx) walker.style.setProperty("--face",dx<0 ? -1 : 1);
    }
    drawPilot(distance>0);
    if (target && distance<=step) {
      const arrived = target;
      target = null;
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
    if (!dest && sites===terminal && cx>1340 && cy>=410 && cy<710)dest=toSorting;
    if (!dest && sites===sorting) {
      if(cx<150 && cy>395 && cy<760)dest=fromSorting;
      if(cy<355 && cx>495 && cx<1040)dest=clerk;
    } else if (!dest && sites===quarters) {
      if (cy<355 && cx>340 && cx<525) dest = chest;
      if (cy<365 && cx>1320) dest = fridge;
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
    if(nearby===toSorting || nearby===fromSorting)return crossDoor();
    if (nearby===cabin || nearby===exit) return changeRoom(nearby===cabin);
    if (nearby===chest || nearby===fridge) return toggleCargo(nearby.button.id);
    if (nearby===scrapShips) return fleet.open(1);
    if (nearby===miningShips) return fleet.open(2);
    if (nearby===freighters) return fleet.open(3);
    if (nearby===fighters) return fleet.open(4);
    showCounter();
    counter.showModal();
  }

  function showCounter(message,selected=0) {
    actions.replaceChildren();
    const scene=sites===terminal?"rota-sul-portas":sites===sorting?"rota-sul-cargas":
      sites===yard?"raspagem":sites===precinct?"policia":sites===factory?"vesta-conves":"oris";
    market.header(nearby.button.id,scene);
    counter.querySelector("h2").textContent = nearby.title;
    counter.querySelector("strong").textContent = stats()+" · "+copper+" cobre";
    counter.querySelector("small").textContent = sites===terminal || sites===sorting ? "ROTA SUL  /  CARGA E TRANSPORTE" :
      sites===yard ? "GARRA  /  RASPAGEM ORBITAL" :
      sites===precinct ? "SENTINELA  /  POLÍCIA ESPACIAL" :
        sites===factory ? "VESTA  /  FORJA ORBITAL" : "ORIS  /  NAVE-MÃE";
    const sales=[],sale=(input,price,stock,remove)=>({
      title:input==="Cobre"?"Vender minério":"Vender barra",icon:input,verb:"Vender",input,output:"CR",cost:1,amount:price,
      limit:stock,hint:"Preço por unidade · "+price+" CR",unavailable:"Nenhuma unidade no porão.",
      run(n){remove(n);credits+=price*n;return "Venda concluída · +"+price*n+" CR"}
    });
    const sellCopper=sale("Cobre",copperPrice,()=>copper,n=>{copper-=n});
    function refine(input,output,stock,convert){
      return {title:input==="Metal"?"Prensar chapa":"Refinar cobre",verb:input==="Metal"?"Prensar":"Refinar",
        input,output,cost:200,limit:()=>Math.floor(stock()/200),hint:"Processamento gratuito · "+stock()+" disponíveis",
        unavailable:"Faltam "+(200-stock())+" para completar o lote de 200.",
        run(n){convert(n);return "No porão · +"+n+" × "+output}};
    }
    let info;
    if(nearby===clerk){
      info=lostCargo.desk(action,showCounter);
    } else if (sites===terminal && nearby!==hangar) {
      info=nearby===board ? freight.contract(action,showCounter) :
        "Nenhuma peça para naves de carga ou transporte disponível no momento.";
    } else if (sites===yard && nearby!==hangar) {
      if(nearby===board){
        counter.querySelector("strong").textContent+=" · Barras × "+bars;
        info=scrap.contract(action,showCounter);
      }else{
        counter.querySelector("strong").textContent=credits+" CR · Metal × "+metal+" · Chapas × "+plates;
        sales.push(refine("Metal","Chapa de metal",()=>metal,n=>{metal-=200*n;plates+=n}));
      }
    } else if (sites===precinct && nearby!==hangar) {
      info=nearby===board ? police.contract(action,showCounter) :
        "Sem munição ou melhorias disponíveis no momento.";
    } else if (sites===factory && nearby!==hangar) {
      counter.querySelector("strong").textContent=credits+" CR · Cobre × "+copper+" · Barras × "+bars;
      if (nearby===board) info=forge.contract(action,showCounter);
      else sales.push(refine("Cobre","Barra de cobre",()=>copper,n=>{copper-=200*n;bars+=n}),
        sellCopper,sale("Barra de cobre",65,()=>bars,n=>{bars-=n}));
    } else if (nearby===shop) {
      if (mission==="active") {
        info = "Entregue o primeiro cobre para pagar o aluguel e ganhar uma refeição.";
        action("Entregar 1 cobre à Luma",()=>{
          counter.close();
          completeJob();
          voucher = true;
        },!needsDelivery());
      } else sales.push(sellCopper);
      sales.push({title:"Microrrobôs",verb:"Comprar",input:"CR",output:"Microrrobôs",cost:10,
        limit:()=>Math.min(Math.floor(credits/10),capacity-salvage.used()),
        hint:"R · Recupera até 8 pontos de casco em 8 segundos.",
        unavailable:credits<10?"Créditos insuficientes.":"Porão cheio.",
        run(n){for(let i=0;i<n;i++)salvage.addKit();credits-=10*n;return "Microrrobôs no porão · +"+n}});
    } else if (nearby===diner) {
      sales.push({title:"Sopa da casa",verb:"Comer",input:"CR",output:"Sopa",cost:voucher?0:mealPrice,single:true,
        limit:()=>Number(fullness<100 && (voucher || credits>=mealPrice)),
        hint:voucher?"Refeição grátis da Luma.":"Restaura toda a saciedade. Consumo no local.",
        unavailable:fullness>=100?"Saciedade completa.":"Créditos insuficientes.",
        run(){if(voucher)voucher=false;else credits-=mealPrice;fullness=100;return "Bom apetite! Saciedade restaurada."}});
    } else if (nearby===pump) {
      const cost = Math.ceil((100-fuel)/5);
      info = "Tanque em "+Math.ceil(fuel)+"%. Cada 5% custam 1 CR. Sem combustível, a nave usa propulsão de emergência a 0,100 UA/s.";
      action(cost ? "Completar tanque · "+cost+" CR" : "Tanque cheio",()=>{
        credits -= cost;
        fuel = 100;
        showCounter("Abastecimento concluído. Tanque em 100%.");
      },!cost || credits<cost);
      if (credits<cost && credits>0) action("Abastecer "+credits*5+"% · "+credits+" CR",()=>{
        fuel += credits*5;
        credits = 0;
        showCounter("Tanque em "+Math.ceil(fuel)+"%.");
      });
    } else {
      info = sites===concourse && needsDelivery() ? "A Luma espera seu cobre na Forja à esquerda. Quer decolar mesmo assim?" : "A "+fleet.name()+" está pronta para voltar ao espaço.";
      action("Decolar para o universo",()=>{
        counter.close();
        deck.hidden = true;
        document.body.classList.remove("aboard");
        if (mission==="active") updateObjective();
        launch();
      }).prepend(ship.cloneNode());
      fleet.alternatives(action,showCounter);
    }
    const symbol=nearby===clerk?"Carga":nearby===pump?"Tanque":nearby===shop?"Cobre":
      nearby!==board?null:sites===yard?"Barra de cobre":sites===factory?"Cobre":sites===terminal?"Encomenda":null;
    if(symbol)for(const button of actions.children)button.prepend(salvage.itemIcon(symbol));
    counter.querySelector("p").textContent = sales.length ? info || "" : message || info;
    if(sales.length)market.show(sales,(receipt,index)=>{
      refresh();
      drawPilot(false);
      showCounter(receipt,index);
    },selected,message);
  }
  byId("backDeck").onclick = () => counter.close();
  setInterval(()=>{
    if(counter.open && nearby===clerk)lostCargo.updateTimers(actions,showCounter);
  },1000);
  function reward(amount) { credits+=amount; refresh(); }
  return {inside,busy,stats,enter,key,tick,burn,eatSoup,reward,credits:()=>credits,empty:()=>fuel===0};
})();
