// Coordenadas do piso na imagem original de 1536 × 1024.
const station = (() => {
  const byId = id => document.getElementById(id);
  const deck = byId("deck"), hall = byId("hall"), walker = byId("walker");
  const counter = byId("counter"), actions = counter.querySelector("div");
  const vitals = byId("vitals"), walkHint = byId("walkHint");
  const copperPrice = 25, mealPrice = 10;
  let credits = 100, fullness = 65, voucher = false;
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
    const edge = room ? 165 : 100;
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
  const busy = () => counter.open;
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

  function enter() {
    keys.clear();
    stopShip();
    px = 768;
    py = 694;
    target = null;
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
    if (mission!=="active" && mission!=="complete") return;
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
    if (paused) return;
    const rect = hall.getBoundingClientRect();
    let dest = sites.find(site=>site.button.contains(e.target));
    const cx = (e.clientX-rect.left)*1536/rect.width;
    const cy = (e.clientY-rect.top)*1024/rect.height;
    if (!dest && sites===quarters) {
      if (cy<355 && cx>340 && cx<525) dest = chest;
      if (cy<365 && cx>1320) dest = fridge;
      if (cy>880 && Math.abs(cx-768)<180) dest = exit;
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
  }

  function interact() {
    if (!nearby || busy() || !inside()) return;
    keys.clear();
    target = null;
    drawPilot(false);
    if (nearby===cabin || nearby===exit) return changeRoom(nearby===cabin);
    if (nearby===chest || nearby===fridge) return toggleCargo(nearby.button.id);
    showCounter();
    counter.showModal();
  }

  function showCounter(message) {
    actions.replaceChildren();
    counter.querySelector("h2").textContent = nearby.title;
    counter.querySelector("strong").textContent = stats()+" · "+copper+" cobre";
    let info;
    if (nearby===shop) {
      info = "Compro cada unidade de cobre por "+copperPrice+" créditos.";
      if (mission==="active") {
        info = "O primeiro cobre paga o aluguel e uma sopa no restaurante. Depois você pode vender o restante.";
        action("Entregar 1 cobre à Luma",()=>{
          counter.close();
          completeJob();
          voucher = true;
        },!needsDelivery());
      } else {
        function sell(amount) {
          if (amount<1 || copper<amount) return;
          credits += amount*copperPrice;
          copper -= amount;
          showCounter("Venda concluída. Você recebeu "+amount*copperPrice+" créditos.");
        }
        action("Vender 1 · "+copperPrice+" CR",()=>sell(1),!copper);
        if (copper>1) action("Vender tudo · "+copper*copperPrice+" CR",()=>sell(copper));
      }
      action("Microrrobôs · +8 de casco · 10 CR",()=>{
        if(credits<10 || !salvage.addKit()) return;
        credits-=10;
        showCounter("Kit no porão. Pressione R em voo para reparar até 8 pontos de casco.");
      },credits<10 || salvage.used()>=capacity);
    } else if (nearby===diner) {
      info = "Sopa da casa com bebida. Recupera toda a saciedade. Com 20% ou menos, você anda mais devagar.";
      if (!voucher && credits<mealPrice) info += " Venda cobre ou entregue a missão na Forja.";
      action(voucher ? "Usar jantar da Luma · Grátis" : "Comer · "+mealPrice+" CR",()=>{
        if (voucher) voucher = false;
        else credits -= mealPrice;
        fullness = 100;
        showCounter("Bom apetite! Saciedade restaurada.");
      },fullness>=100 || (!voucher && credits<mealPrice));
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
      info = needsDelivery() ? "A Luma espera seu cobre na Forja à esquerda. Quer decolar mesmo assim?" : "A Loner E90 está pronta para voltar ao espaço.";
      action("Decolar para o universo",()=>{
        counter.close();
        deck.hidden = true;
        document.body.classList.remove("aboard");
        launch();
      });
    }
    counter.querySelector("p").textContent = message || info;
  }
  byId("backDeck").onclick = () => counter.close();
  function reward(amount) { credits+=amount; refresh(); }
  return {inside,busy,stats,enter,key,tick,burn,eatSoup,reward,empty:()=>fuel===0};
})();
