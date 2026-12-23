const salvage = (() => {
  const el = id=>document.getElementById(id);
  const prompt = el("salvage"), panel = el("cachePanel"), slots = el("slots");
  const atlas = new Image();
  atlas.src = "imagens/itens/cargas.png";
  const names = ["Industrial","Criogênico","Tático","Quântico","Resgate"];
  const hour = 3600000;
  let expires = Date.now()+hour, current = null, soups = 0;
  const kit="Microrrobôs";
  let robots=2,repairing=false;
  const used = ()=>copper+soups+robots;
  function addKit(){
    if(used()>=capacity) return false;
    robots++;
    return true;
  }
  const roll = max=>1+Math.floor(squad.random()*max);
  function spawn(previous=[]) {
    const sector = 2*Math.PI/names.length;
    const rotation = previous.length ? previous[0].bearing + sector*(1+squad.random()*3) : squad.random()*2*Math.PI;
    return names.map((name,type)=>{
      // 12 a 16 UA da base, com margem para voltar usando um tanque.
      const bearing = rotation + sector*(type + (squad.random()-0.5)*0.4);
      const radius = (12+4*squad.random())*unitsPerAU;
      const cx = home.x + radius*Math.cos(bearing);
      const cy = home.y + radius*Math.sin(bearing);
      const kind = roll(3);
      const items = [...Array(kind===2 ? 0 : roll(6)).fill("Cobre"),
                     ...Array(kind===1 ? 0 : roll(3)).fill("Sopa")];
      if(type===4 || roll(3)===1){
        if(items.length===9) items.pop();
        items.push(kit);
      }
      return {x:cx,y:cy,bearing,type,name,items};
    });
  }
  let boxes = [];
  function init() { boxes = spawn(); }
  function checkHour() {
    const now = Date.now();
    if (now<expires) return;
    expires += hour*(1+Math.floor((now-expires)/hour));
    boxes = spawn(boxes);
    if (current?.storage) return;
    if (current && cargo.open) cargo.close();
    current = null;
    prompt.hidden = true;
    redraw = true;
  }
  function icon(g,type,cx,cy,size) {
    if (!atlas.naturalWidth) return;
    g.drawImage(atlas,type%3*512,Math.floor(type/3)*512,512,512,cx-size/2,cy-size/2,size,size);
  }
  function nearby() {
    return flight==="free" && boxes.find(b=>Math.hypot(b.x-x,b.y-y)<=270);
  }
  function openNearby() {
    checkHour();
    const box = nearby();
    if (!box || paused || cargo.open) return false;
    toggleCargo(box);
    return true;
  }
  prompt.onclick = openNearby;
  function draw(scale) {
    const close = nearby();
    prompt.hidden = !close;
    if (close) {
      const text = "F · Contêiner "+close.name+(close.items.length ? "" : " · Vazio");
      if (prompt.textContent!==text) prompt.textContent = text;
    }
    ctx.save();
    for (const box of boxes) {
      const cx=(box.x-x)*scale,cy=(box.y-y)*scale;
      if (Math.abs(cx)>width/2+90 || Math.abs(cy)>height/2+90) continue;
      ctx.globalAlpha = box.items.length ? 1 : 0.5;
      icon(ctx,box.type,cx,cy,116*scale);
    }
    ctx.restore();
  }

  const layout = [];
  const grid = el("cacheSlots");
  const foods = new Set(["Sopa"]);
  let saved = true;
  function storage(key,name,size,foodOnly) {
    if (testePiratas) key+=".testePiratas";
    if (squad.online) key+="."+nickname.toLowerCase().normalize("NFC");
    const items = Array(size).fill(null);
    try {
      const data = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(data)) items.forEach((_,i)=>{
        if (foods.has(data[i]) || (!foodOnly && ["Cobre",kit].includes(data[i]))) items[i]=data[i];
      });
    } catch { saved=false; }
    return {storage:key,name,items,foodOnly};
  }
  let chest,fridge;
  function saveStorage() {
    try {
      localStorage.setItem(current.storage,JSON.stringify(current.items));
      saved=true;
    } catch { saved=false; }
  }
  function inventory(box) {
    chest ??= storage("loner.chest.v1","Baú",25,false);
    fridge ??= storage("loner.fridge.v1","Geladeira",10,true);
    current = box==="chest" ? chest : box==="fridge" ? fridge : boxes.includes(box) ? box : null;
    el("cargo").classList.toggle("storing",!!current?.storage);
    el("cargo").classList.toggle("looting",!!current);
    panel.hidden = !current;
    // Conservar os espaços escolhidos mesmo após vendas, mineração e entrega.
    const left = {Cobre:copper,Sopa:soups,[kit]:robots};
    for (let i=0;i<capacity;i++) {
      const item = layout[i];
      if (left[item]) left[item]--;
      else layout[i] = null;
    }
    for (const item of Object.keys(left)) {
      for (let i=0;i<left[item];i++) layout[layout.indexOf(null)] = item;
    }
    render();
  }
  function itemIcon(item) {
    if (item==="Cobre" || item===kit) {
      const img = new Image();
      img.src=item===kit?"imagens/itens/microrrobos.svg":"imagens/itens/cobre.png";
      img.alt="";
      img.draggable=false;
      return img;
    }
    const bowl = document.createElement("i");
    bowl.className="soup";
    return bowl;
  }
  function transfer(fromShip,index,slot) {
    checkHour();
    if (repairing || !cargo.open || !current || (fromShip && !current.storage)) return;
    const source=fromShip ? layout : current.items;
    const dest=fromShip ? current.items : layout;
    const item=source[index];
    if (!item) return;
    if (fromShip && current.foodOnly && !foods.has(item)) {
      el("lootHint").textContent="A geladeira aceita somente alimentos.";
      return;
    }
    if (slot==null || dest[slot]!==null) slot=dest.indexOf(null);
    if (slot<0) {
      el("lootHint").textContent=fromShip ? "Sem espaço para guardar." : "Porão cheio.";
      return;
    }
    if (current.storage) source[index]=null;
    else source.splice(index,1);
    dest[slot]=item;
    const change=fromShip ? -1 : 1;
    if (item==="Cobre") copper+=change;
    else if(item===kit) robots+=change;
    else soups+=change;
    if (current.storage) saveStorage();
    if (mission==="active") updateObjective();
    redraw=true;
    render();
  }
  let drag=null;
  function clearDrag() {
    drag=null;
    slots.classList.remove("receiving");
    grid.classList.remove("receiving");
    slots.querySelector(".dropTarget")?.classList.remove("dropTarget");
  }
  function draggable(cell,fromShip,index) {
    cell.draggable=true;
    cell.ondragstart=e=>{
      e.dataTransfer.setData(fromShip ? "application/x-ship" : "application/x-cache",String(index));
      e.dataTransfer.effectAllowed="move";
      drag={fromShip,index};
      if (!fromShip) slots.classList.add("receiving");
      else if (current?.storage) grid.classList.add("receiving");
    };
    cell.ondragend=clearDrag;
    if (!fromShip || current?.storage) cell.onclick=()=>transfer(fromShip,index);
  }
  function repair(){
    if(repairing || combat.repairTime()!=null || !robots || !combat.hp() || combat.hp()>=22) return;
    repairing=true;
    combat.repair(false,started=>{
      repairing=false;
      if(started){
        robots--;
        const i=layout.indexOf(kit);
        if(i>=0) layout[i]=null;
      }
      if(cargo.open) render();
    });
  }
  el("repairHull").onclick=repair;
  function updateRepair(){
    const elapsed=combat.repairTime(),hp=combat.hp();
    const busy=elapsed!=null;
    const button=el("repairHull"),readout=el("hullReadout");
    const disabled=!robots || hp>=22 || busy || repairing;
    if(button.disabled!==disabled) button.disabled=disabled;
    const text="Casco "+hp+"/22 · "+(busy?"Reparo "+Math.floor(elapsed)+"/8 s":hp===22?"Casco intacto":!robots?"Compre na Forja":"+1 por segundo por 8 s");
    if(readout.textContent!==text) readout.textContent=text;
  }
  function render() {
    clearDrag();
    slots.replaceChildren();
    layout.forEach((item,index)=>{
      const cell = document.createElement("div");
      cell.dataset.slot=index;
      const number=document.createElement("small");
      number.textContent=String(index+1).padStart(2,"0");
      cell.append(number);
      if (item) {
        cell.className="loaded";
        cell.append(itemIcon(item),item);
        draggable(cell,true,index);
      }
      slots.append(cell);
    });
    el("count").textContent=used()+" / "+capacity+" espaços";
    el("cargoFill").style.width=used()/capacity*100+"%";
    el("balance").textContent=station.stats()+" · "+(mission==="complete" ? "Trabalho concluído" : "Cobre para a Forja · "+Math.min(copper,jobTarget)+" / "+jobTarget);
    el("eatSoup").hidden=!soups;
    el("eatSoup").textContent="Tomar sopa × "+soups;
    el("repairHull").textContent="R · Microrrobôs × "+robots;
    updateRepair();
    if (!current) return;
    const storing=!!current.storage;
    const size=storing ? current.items.length : 9;
    const count=current.items.filter(Boolean).length;
    el("cacheName").textContent=storing ? current.name : "Contêiner "+current.name;
    el("remaining").textContent=count+" / "+size;
    el("lootHint").textContent=storing
      ? (!saved ? "Armazenamento local indisponível. Os itens duram só nesta sessão." :
         (current.foodOnly ? "Somente alimentos. " : "")+"Clique ou arraste para guardar e retirar.")
      : !count ? "Contêiner vazio" : used()>=capacity ? "Porão cheio" : "Arraste para o porão ou clique para recolher.";
    grid.replaceChildren();
    for (let i=0;i<size;i++) {
      const item=current.items[i];
      const cell=document.createElement(item ? "button" : "div");
      cell.dataset.slot=i;
      if (item) {
        cell.append(itemIcon(item),item);
        cell.disabled=used()>=capacity;
        if (!cell.disabled) draggable(cell,false,i);
      }
      grid.append(cell);
    }
  }
  function receive(receiver) {
    function accepts() {
      return drag && cargo.open && (receiver===slots || (drag.fromShip && current?.storage));
    }
    receiver.ondragover=e=>{
      if (!accepts()) return;
      const dest=e.target.closest("[data-slot]");
      if (receiver===slots && drag.fromShip) {
        if (!dest) return;
        dest.classList.add("dropTarget");
      }
      e.preventDefault();
    };
    receiver.ondragleave=e=>e.target.closest("[data-slot]")?.classList.remove("dropTarget");
    receiver.ondrop=e=>{
      e.preventDefault();
      if (!accepts()) return;
      const {fromShip,index}=drag;
      clearDrag();
      const dest=e.target.closest("[data-slot]");
      const slot=dest ? Number(dest.dataset.slot) : null;
      if (receiver===slots && fromShip) {
        if (slot===null || slot===index) return;
        [layout[index],layout[slot]]=[layout[slot],layout[index]];
        render();
      } else transfer(fromShip,index,slot);
    };
  }
  receive(slots);
  receive(grid);
  el("eatSoup").onclick=()=>{
    if (!soups) return;
    if (!station.eatSoup()) {
      el("eatSoup").textContent="Saciedade cheia";
      return;
    }
    soups--;
    layout[layout.indexOf("Sopa")]=null;
    render();
  };
  el("cargo").addEventListener("close",()=>{
    if (!el("cargo").open) current=null;
    clearDrag();
  });
  return {init,used,inventory,openNearby,draw,checkHour,addKit,repair,updateRepair,kits:()=>robots};
})();
