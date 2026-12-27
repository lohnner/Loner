const salvage = (() => {
  const el = id=>document.getElementById(id);
  const prompt = el("salvage"), panel = el("cachePanel"), slots = el("slots");
  const atlas = new Image();
  atlas.src = "imagens/itens/cargas.png";
  const names = ["Industrial","Criogênico","Tático","Quântico","Resgate"];
  const hour = 3600000;
  let expires = Date.now()+hour, current = null, soups = 0;
  const kit="Microrrobôs";
  const ingot="Barra de cobre";
  const plate="Chapa de metal";
  const parcel="Encomenda";
  let robots=2,repairing=false;
  const stackable=item=>item==="Cobre" || item==="Metal";
  const typeOf=entry=>entry?.kind || entry;
  const amount=entry=>entry?.qty || 1;
  const stacks=n=>Math.ceil(n/200);
  const used = ()=>stacks(copper)+stacks(metal)+soups+robots+bars+plates+Number(freight.loaded());
  function room(item) {
    const free=capacity-used();
    if (!stackable(item)) return free;
    const n=item==="Metal"?metal:copper;
    return (free+stacks(n))*200-n;
  }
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
    if (current?.storage || current?.wreck) return;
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
    if (testMode) key+=testePiratas?".testePiratas":"."+testMode;
    if (squad.online) key+="."+nickname.toLowerCase().normalize("NFC");
    key+=career.scope();
    const items = Array(size).fill(null);
    try {
      const data = JSON.parse(pilotStore.getItem(key));
      if (Array.isArray(data)) items.forEach((_,i)=>{
        if (foods.has(data[i]) || (!foodOnly && ["Cobre",kit,ingot,plate].includes(data[i]))) items[i]=data[i];
        const entry=data[i];
        if(!foodOnly && stackable(entry?.kind) && Number.isInteger(entry.qty) && entry.qty>0 && entry.qty<=200) items[i]=entry;
      });
    } catch { saved=false; }
    return {storage:key,name,items,foodOnly};
  }
  let chest,fridge;
  function saveStorage() {
    try {
      pilotStore.setItem(current.storage,JSON.stringify(current.items));
      saved=true;
    } catch { saved=false; }
  }
  function inventory(box) {
    chest ??= storage("loner.chest.v1","Baú",25,false);
    fridge ??= storage("loner.fridge.v1","Geladeira",10,true);
    current = box==="chest" ? chest : box==="fridge" ? fridge : boxes.includes(box) || box?.wreck ? box : null;
    el("cargo").classList.toggle("storing",!!current?.storage);
    el("cargo").classList.toggle("looting",!!current);
    panel.hidden = !current;
    syncLayout();
    render();
  }
  function syncLayout() {
    if(layout.length>capacity)layout.length=capacity;
    const left = {Cobre:copper,Metal:metal,Sopa:soups,[kit]:robots,[ingot]:bars,[plate]:plates,[parcel]:Number(freight.loaded())};
    function take(kind){
      if(!left[kind]) return null;
      if(stackable(kind)){
        const qty=Math.min(200,left[kind]);
        left[kind]-=qty;
        return {kind,qty};
      }
      left[kind]--;
      return kind;
    }
    for (let i=0;i<capacity;i++) {
      const kind=typeOf(layout[i]);
      if(stackable(kind)) continue;
      layout[i]=take(kind);
    }
    // Preserva a posição de cada pilha, inclusive após uma troca manual.
    for(const kind of ["Cobre","Metal"]){
      const indices=layout.map((e,i)=>typeOf(e)===kind?i:-1).filter(i=>i>=0);
      if(indices.length===stacks(left[kind]) && indices.reduce((n,i)=>n+amount(layout[i]),0)===left[kind]) {
        left[kind]=0;
      } else for(const i of indices) layout[i]=take(kind);
    }
    for (const item of Object.keys(left)) {
      while(left[item]>0 && layout.includes(null)) layout[layout.indexOf(null)] = take(item);
    }
  }
  function itemIcon(item) {
    if(item==="CR" || item==="Tanque" || item==="Carga"){
      const img=new Image();
      img.src=item==="CR"?"imagens/itens/creditos.svg":item==="Carga"?"imagens/itens/carga-perdida.svg":"imagens/itens/bomba.png";
      img.alt="";
      return img;
    }
    if (item==="Metal" || item===plate) {
      const img=new Image();
      img.src=item===plate?"imagens/itens/chapa.svg":"imagens/itens/metal.svg";
      img.alt=""; img.draggable=false;
      return img;
    }
    if (item==="Cobre" || item===kit || item===ingot || item===parcel) {
      const img = new Image();
      img.src=item===parcel?"imagens/itens/encomenda.svg":item===ingot?"imagens/itens/barra.svg":item===kit?"imagens/itens/microrrobos.svg":"imagens/itens/cobre.png";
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
    const entry=source[index], item=typeOf(entry);
    if (!item) return;
    if (item===parcel) {
      el("lootHint").textContent="A encomenda deve permanecer no porão até a entrega.";
      return;
    }
    if (fromShip && current.foodOnly && !foods.has(item)) {
      el("lootHint").textContent="A geladeira aceita somente alimentos.";
      return;
    }
    if (stackable(item)) {
      let left=amount(entry);
      for (let i=0;i<dest.length && left;i++) {
        if(typeOf(dest[i])!==item) continue;
        const n=Math.min(left,200-amount(dest[i]));
        dest[i]={kind:item,qty:amount(dest[i])+n};
        left-=n;
      }
      if(left){
        const pos=slot!=null && dest[slot]===null ? slot : dest.indexOf(null);
        if(pos>=0){ dest[pos]={kind:item,qty:left};left=0; }
      }
      const moved=amount(entry)-left;
      if(!moved){el("lootHint").textContent="Sem espaço disponível.";return}
      if(left) source[index]={kind:item,qty:left};
      else if(current.storage) source[index]=null;
      else source.splice(index,1);
      const delta=fromShip?-moved:moved;
      if(item==="Cobre") copper+=delta;
      else metal+=delta;
      afterTransfer();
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
    if(item===ingot) bars+=change;
    else if(item===plate) plates+=change;
    else if(item===kit) robots+=change;
    else soups+=change;
    afterTransfer();
  }
  function afterTransfer(){
    if (current.storage) saveStorage();
    if (current.wreck && !current.items.length) current.looted=true;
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
    if(repairing || combat.repairTime()!=null || !robots || !combat.hp() || combat.hp()>=fleet.maxHp()) return;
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
    const disabled=!robots || hp>=fleet.maxHp() || busy || repairing;
    if(button.disabled!==disabled) button.disabled=disabled;
    const text="Casco "+hp+"/"+fleet.maxHp()+" · "+(busy?"Reparo "+Math.floor(elapsed)+"/8 s":hp===fleet.maxHp()?"Casco intacto":!robots?"Compre na Forja":"+1 por segundo por 8 s");
    if(readout.textContent!==text) readout.textContent=text;
  }
  function appendItem(cell,entry){
    const kind=typeOf(entry);
    cell.append(itemIcon(kind),kind);
    if(stackable(kind)){
      const badge=document.createElement("b");
      badge.className="stackCount";
      badge.textContent="×"+amount(entry);
      cell.append(badge);
      cell.title=kind+" · "+amount(entry)+" / 200";
    }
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
        appendItem(cell,item);
        draggable(cell,true,index);
      }
      slots.append(cell);
    });
    el("count").textContent=used()+" / "+capacity+" espaços";
    el("cargoFill").style.width=used()/capacity*100+"%";
    el("balance").textContent=station.stats()+" · "+(career.active()?career.label():mission==="complete" ? "Trabalho concluído" : "Cobre para a Forja · "+Math.min(copper,jobTarget)+" / "+jobTarget);
    el("eatSoup").hidden=!soups;
    el("eatSoup").textContent="Tomar sopa × "+soups;
    el("repairHull").textContent="R · Microrrobôs × "+robots;
    updateRepair();
    if (!current) return;
    const storing=!!current.storage;
    const size=storing ? current.items.length : 9;
    const count=current.items.filter(Boolean).length;
    el("cacheName").textContent=current.wreck ? "Destroços · Pirata Nv. 1" : storing ? current.name : "Contêiner "+current.name;
    el("remaining").textContent=count+" / "+size;
    el("lootHint").textContent=storing
      ? (!saved ? "Armazenamento local indisponível. Os itens duram só nesta sessão." :
         (current.foodOnly ? "Somente alimentos. " : "")+"Clique ou arraste para guardar e retirar.")
      : !count ? (current.wreck ? "Saque concluído. Pressione I para fechar." : "Contêiner vazio") :
        current.items.some(e=>room(typeOf(e))>0) ? "Arraste para o porão ou clique para recolher." : "Porão cheio";
    grid.replaceChildren();
    for (let i=0;i<size;i++) {
      const item=current.items[i];
      const cell=document.createElement(item ? "button" : "div");
      cell.dataset.slot=i;
      if (item) {
        appendItem(cell,item);
        cell.disabled=room(typeOf(item))<=0;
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
  function receiveLoot(items){
    const qty=kind=>items.find(i=>i.kind===kind)?.qty||0;
    const raw=qty("Cobre"),scrap=qty("Metal");
    const needed=stacks(copper+raw)-stacks(copper)+stacks(metal+scrap)-stacks(metal)
      +qty("Sopa")+qty(kit)+qty(ingot)+qty(plate);
    if(used()+needed>capacity)return false;
    copper+=raw;metal+=scrap;soups+=qty("Sopa");robots+=qty(kit);bars+=qty(ingot);plates+=qty(plate);
    if(mission==="active")updateObjective();
    return true;
  }
  let lastQuick="",moving=null;
  function quickInventory(){
    if(cargo.open || moving!==null)return;
    const signature=[capacity,copper,metal,soups,robots,bars,plates,freight.loaded()].join("/");
    if(lastQuick===signature)return;
    lastQuick=signature;
    syncLayout();
    const grid=el("quickSlots");
    grid.replaceChildren();
    layout.forEach((entry,index)=>{
      const cell=document.createElement("button");
      const kind=typeOf(entry);
      cell.title=kind?kind+" · "+amount(entry):"Espaço "+(index+1);
      cell.setAttribute("aria-label",cell.title);
      cell.onclick=()=>toggleCargo();
      if(kind){
        cell.append(itemIcon(kind));
        if(stackable(kind)){
          const n=document.createElement("b");
          n.textContent=amount(entry);
          cell.append(n);
        }
        cell.draggable=true;
        cell.ondragstart=e=>{moving=index;e.dataTransfer.setData("text/plain",kind)};
        cell.ondragend=()=>{moving=null};
      }
      cell.ondragover=e=>{if(moving!==null)e.preventDefault()};
      cell.ondrop=e=>{
        if(moving===null)return;
        e.preventDefault();
        [layout[index],layout[moving]]=[layout[moving],layout[index]];
        moving=null;
        lastQuick="";
        quickInventory();
      };
      grid.append(cell);
    });
  }
  el("cargo").addEventListener("close",()=>{lastQuick=""});
  function expireLoot(w){
    if(current!==w)return;
    current=null;
    if(el("cargo").open)el("cargo").close();
  }
  return {expireLoot,init,used,room,itemIcon,inventory,quickInventory,openNearby,draw,checkHour,addKit,repair,updateRepair,receiveLoot,kits:()=>robots};
})();
