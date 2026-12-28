"use strict";
const salvage=(()=>{
  const el=id=>document.getElementById(id);
  const shipSlots=[],stack=100,kit="repair",crate="crate";
  const specs={
    hull30:[orixParts.hull30.name,"Casco","30 PV"],
    pulse10:[orixParts.pulse10.name,"Laser automático","3–10 de dano a cada 3 s"],
    hullE:["Bastião E28","Casco","28 PV"],
    pulseE:["Pulso L6","Laser automático","2–6 de dano a cada 3 s"],
    burstE:["Tríade L3","Laser de rajada","E · 3 tiros de 1–2 · Recarga 20 s"],
    driveE:["Íon B100","Booster","Shift · +100 por 3 s · Recarga 10 s"]
  };
  const isPart=n=>Object.hasOwn(specs,n);
  const item=n=>n===kit || n===crate || isPart(n);
  let parts=factoryParts.slice(),spares=[],swap=null;
  const equipped=id=>fleet.id()!==0 || parts.includes(id);
  const laser=()=>laserStats(parts,fleet.id());
  const maxHp=()=>hullLimit(parts[0]);
  const loadout=()=>({parts:parts.slice(),spares:spares.slice()});
  const gearKey=()=>"loner.modules."+nickname.toLowerCase()+career.scope();
  function saveParts(){
    if(!squad.online && !testMode)try{pilotStore.setItem(gearKey(),JSON.stringify({parts,spares}))}catch{}
  }
  function restoreParts(){
    if(squad.online || testMode)return;
    try{
      const data=JSON.parse(pilotStore.getItem(gearKey()));
      if(data?.parts.length===4 && data.parts.every((p,i)=>!p || fitsSocket(i,p)) && data.spares.every(isPart)){
        parts=data.parts;spares=data.spares;
      }
    }catch{}
  }
  function syncParts(data){
    if(!swap && parts.join()===data.parts.join() && spares.join()===data.spares.join())return;
    if(swap && parts[swap.index]!==data.parts[swap.index])shipSlots[swap.slot]=parts[swap.index]||0;
    swap=null;
    parts=data.parts.slice();spares=data.spares.slice();
    saveParts();refresh();
  }
  function fitFailed(){
    swap=null;
    el("moduleHint").textContent="Troca indisponível. Confira o espaço livre e a integridade do casco.";
  }
  function exchange(index,slot){
    if(swap || fleet.id()!==0 || !cargo.classList.contains("fitting"))return;
    const part=shipSlots[slot]||null;
    if(part===parts[index])return;
    if(index===4 || (part && (!isPart(part) || !fitsSocket(index,part)))){
      el("moduleHint").textContent="Peça incompatível com este encaixe.";
      return;
    }
    if(!part && !parts[index])return;
    swap={index,slot};
    combat.fit(index,part);
  }
  function icon(id){
    const img=document.createElement("span");
    img.className="moduleIcon "+id;
    return img;
  }
  function renderModules(){
    const panel=el("modules"),loner=fleet.id()===0;
    panel.querySelector("h3").textContent=fleet.name();
    panel.querySelector("img").src=ship.src;
    panel.querySelector("strong").textContent=combat.hp()+" / "+fleet.maxHp()+" PV";
    el("moduleHint").textContent=loner?"Arraste entre o porão e os encaixes. O laser automático mais forte tem prioridade.":"Esta nave ainda não aceita troca de peças.";
    const list=el("sockets");
    list.replaceChildren();
    if(!loner)return;
    ["Casco","Laser 1","Laser 2","Booster","Escudo"].forEach((label,index)=>{
      const id=parts[index],spec=specs[id],row=document.createElement("div");
      row.className="socket"+(id?"":" vacant");
      row.dataset.socket=index;
      row.innerHTML="<span></span><div><small></small><strong></strong><p></p></div><b></b>";
      row.querySelector("small").textContent=spec?spec[1]:label;
      row.querySelector("strong").textContent=spec?spec[0]:label;
      row.querySelector("p").textContent=spec?spec[2]:index===4?"Reservado para escudo recarregável":"Encaixe vazio";
      row.lastChild.textContent=id?"Tier E":"Vazio";
      if(id){
        row.firstChild.replaceWith(icon(id));
        row.draggable=true;
        row.ondragstart=e=>{drag={socket:index};e.dataTransfer.setData("text/plain",spec[0])};
        row.ondragend=()=>{drag=null};
      }
      row.ondragover=e=>{
        if(drag?.items!==shipSlots)return;
        e.preventDefault();
        row.classList.toggle("accept",fitsSocket(index,shipSlots[drag.i]));
      };
      row.ondragleave=()=>row.classList.remove("accept");
      row.ondrop=e=>{
        e.preventDefault();row.classList.remove("accept");
        if(drag?.items===shipSlots)exchange(index,drag.i);
      };
      list.append(row);
    });
  }
  let selectedKit=-1;
  let current=null,chest=null,drag=null,lastQuick="";
  const total=items=>items.reduce((sum,n)=>item(n)?sum:sum+n,0);
  const credits=()=>total(shipSlots);
  const kitSlots=()=>Math.ceil(market.kits()/10);
  const used=()=>shipSlots.filter(n=>n>0).length+kitSlots()+market.crates()+spares.length;
  const kitRoom=()=>Math.max(0,(capacity-used()+kitSlots())*10-market.kits());
  const room=()=>Math.max(0,(capacity-kitSlots()-market.crates()-spares.length)*stack-credits());
  function emptyCredits(){
    for(let i=0;i<shipSlots.length;i++)if(!item(shipSlots[i]))shipSlots[i]=0;
  }
  const menu=el("sendCredits"),useMenu=el("useKit");
  let bankKey="",balance=0,pending=null;
  function account(){
    const key="loner.account."+nickname.toLowerCase().normalize("NFC")+career.scope();
    if(key!==bankKey){
      bankKey=key;balance=0;
      try{
        const saved=Number(pilotStore.getItem(key));
        if(Number.isSafeInteger(saved) && saved>=0)balance=saved;
      }catch{}
    }
    return balance;
  }
  function saveAccount(value){
    if(!Number.isSafeInteger(value) || value<0)return false;
    try{pilotStore.setItem(bankKey,String(value))}
    catch{bridgeUI.log("Não foi possível salvar a conta.");return false}
    balance=value;
    return true;
  }
  function report(amount,chest=false,cost=null){
    if(squad.online && (amount||cost)){
      squad.burst(combat.input(performance.now()));
      squad.burst({store:{amount,chest,cost}});
    }
  }
  function refresh(){
    drag=null;lastQuick="";
    if(cargo.open)render();
    station.refresh();
    quickInventory();
  }
  function showMenu(button,e){
    button.hidePopover();
    (cargo.open?cargo:document.body).append(button);
    button.showPopover();
    button.style.left=Math.max(4,Math.min(e.clientX,innerWidth-button.offsetWidth-8))+"px";
    button.style.top=Math.max(4,Math.min(e.clientY,innerHeight-button.offsetHeight-8))+"px";
  }
  function offerRepair(e,index){
    e.preventDefault();
    const reason=combat.repairBlock();
    useMenu.disabled=!!reason;
    useMenu.querySelector("small").textContent=reason || "Reparar 9 a 16 PV em 8 s";
    useMenu.onclick=()=>{
      useMenu.hidePopover();
      if(shipSlots[index]!==kit || combat.repairBlock())return;
      selectedKit=index;
      if(cargo.open)cargo.close();
      combat.activateRepair();
    };
    showMenu(useMenu,e);
  }
  function offer(e,index){
    e.preventDefault();
    if(!station.inside() || flight!=="docked" || !shipSlots[index])return;
    const n=shipSlots[index];
    menu.querySelector("small").textContent=n+" CR · Pilha inteira";
    menu.onclick=()=>{
      menu.hidePopover();
      if(!station.inside() || flight!=="docked" || shipSlots[index]!==n)return;
      if(!saveAccount(account()+n))return;
      shipSlots[index]=0;
      report(n);
      refresh();
    };
    showMenu(menu,e);
  }
  const withdrawal=el("withdraw"),value=el("withdrawValue");
  el("accountBalance").onclick=()=>{
    if(!station.inside() || flight!=="docked" || station.busy() || paused)return;
    const amount=Math.min(account(),room());
    el("withdrawInfo").textContent="Conta · "+account()+" CR   /   Espaço livre · "+room()+" CR";
    value.max=amount;value.value=amount||"";
    el("withdrawConfirm").disabled=!amount;
    value.disabled=!amount;
    keys.clear();withdrawal.showModal();
    if(amount)value.select();
  };
  el("accountBalance").onkeydown=e=>{
    if(e.key==="Enter" || e.key===" "){e.preventDefault();el("accountBalance").click()}
  };
  el("withdrawCancel").onclick=()=>withdrawal.close();
  el("withdrawForm").onsubmit=e=>{
    e.preventDefault();
    const n=value.valueAsNumber;
    if(!station.inside() || flight!=="docked" || !Number.isSafeInteger(n) || n<1 || n>room() || n>account())return;
    if(!saveAccount(balance-n))return;
    resize();deposit(shipSlots,n);
    report(-n);
    withdrawal.close();refresh();
  };
  function loseHold(){
    const hadItems=shipSlots.some(Boolean) || market.kits();
    market.setKits(0);
    market.setCrates(0);
    spares=[];swap=null;
    if(fleet.id()===0)parts=factoryParts.slice();
    saveParts();
    shipSlots.fill(0);
    selectedKit=-1;
    pending=null;
    if(cargo.open)cargo.close();
    refresh();
    if(hadItems)bridgeUI.log("Os itens do porão ficaram nos destroços da sua nave.",2);
  }
  function collected({wreck,index,slot,taken}){
    if(!pending || pending.id!==wreck)return;
    pending=null;
    if(!taken || item(taken))return;
    resize();
    if(Number.isInteger(slot) && !item(shipSlots[slot]) && shipSlots[slot]+taken<=stack)shipSlots[slot]+=taken;
    else deposit(shipSlots,taken);
    refresh();
  }
  function resize(){
    if(shipSlots.length>capacity){
      const occupied=shipSlots.filter(Boolean);
      shipSlots.splice(0,shipSlots.length,...occupied);
    }
    while(shipSlots.length<capacity)shipSlots.push(0);
    // Preserva as posições escolhidas ao sincronizar compras, anúncios e consumo.
    const missing=kitSlots();
    if(shipSlots[selectedKit]===kit && shipSlots.filter(n=>n===kit).length>missing){
      shipSlots[selectedKit]=0;
      selectedKit=-1;
    }
    const needed={[kit]:missing,[crate]:market.crates()};
    for(const part of spares)needed[part]=(needed[part]||0)+1;
    for(let i=0;i<shipSlots.length;i++){
      const type=shipSlots[i];
      if(!item(type))continue;
      if(needed[type]>0)needed[type]--;
      else shipSlots[i]=0;
    }
    const destination=pending?.kitSlot;
    if(needed[kit]>0 && Number.isInteger(destination) && shipSlots[destination]===0){
      shipSlots[destination]=kit;
      selectedKit=destination;
      needed[kit]--;
    }
    for(const type of Object.keys(needed)){
      for(let i=0;i<capacity && needed[type]>0;i++){
        if(!shipSlots[i]){shipSlots[i]=type;needed[type]--}
      }
    }
  }
  function deposit(items,n){
    for(const partial of [true,false]){
      for(let i=0;i<items.length && n;i++){
        if(item(items[i]) || !!items[i]!==partial)continue;
        const take=Math.min(n,stack-items[i]);
        items[i]+=take;n-=take;
      }
    }
    return n;
  }
  const key=()=>"loner.creditChest."+nickname.toLowerCase()+career.scope();
  function getChest(){
    if(!chest){
      let saved;
      try{saved=JSON.parse(pilotStore.getItem(key()))}catch{}
      chest={storage:true,items:Array.from({length:25},(_,i)=>{
        const n=saved?.[i];
        return Number.isInteger(n)&&n>0&&n<=stack?n:0;
      })};
    }
    return chest;
  }
  function saveChest(){
    try{pilotStore.setItem(key(),JSON.stringify(chest.items))}catch{}
  }
  function reward(n){
    resize();
    if(!Number.isSafeInteger(n) || n< -credits())return false;
    if(n>0){
      const overflow=Math.max(0,n-room());
      if(overflow && overflow>2500-total(getChest().items))return false;
      const extra=deposit(shipSlots,n);
      if(extra){
        deposit(chest.items,extra);saveChest();
        bridgeUI.log(extra+" CR enviados ao baú da cabine.");
      }
    }else{
      for(let i=shipSlots.length-1;i>=0 && n<0;i--){
        if(item(shipSlots[i]))continue;
        const spend=Math.min(shipSlots[i],-n);
        shipSlots[i]-=spend;n+=spend;
      }
    }
    if(cargo.open)render();
    return true;
  }
  function transfer(from,i,to,j){
    if(!from[i] || !to || (to!==shipSlots && !current?.storage))return;
    const loot=current && !current.storage && from===current.items && to===shipSlots;
    const stacking=loot && from[i]===kit && to[j]===kit;
    if(from!==to && !stacking && (item(to[j]) || (item(from[i]) && !loot)))return;
    if(loot && from[i]===crate && fleet.id()===0 && market.crates()){
      el("lootHint").textContent="A Loner E90 comporta apenas 1 contêiner.";
      return;
    }
    if(loot && from[i]===kit && (!kitRoom() || (to[j] && !stacking)))return;
    if(loot && (from[i]===crate || isPart(from[i])) && (used()>=capacity || to[j]))return;
    if(loot && (squad.online || current.id==="container")){
      const amount=item(from[i])?1:Math.min(from[i],j==null?room():stack-to[j]);
      if(pending || !amount)return;
      pending={id:current.id,kitSlot:from[i]===kit?j:null};
      const claim={wreck:current.id,index:i,amount,slot:j};
      if(squad.online)squad.burst({claim});
      else combat.claimContainer(claim);
      return;
    }
    if(loot && item(from[i])){
      const type=from[i];
      from[i]=0;
      if(j!=null && (type!==kit || market.kits()%10===0))to[j]=type;
      if(isPart(type)){spares.push(type);saveParts()}
      else if(type===crate)market.setCrates(market.crates()+1);
      else market.setKits(market.kits()+1);
      refresh();
      return;
    }
    const before=credits();
    if(from===to){
      if(i===j)return;
      if(from===shipSlots){
        const partial=partialSlot();
        selectedKit=i===partial?j:j===partial?i:partial;
      }
      [to[j],from[i]]=[from[i],to[j]];
    }else if(j==null){
      from[i]=deposit(to,from[i]);
    }else{
      const take=Math.min(from[i],stack-to[j]);
      from[i]-=take;to[j]+=take;
    }
    if(current?.storage){
      saveChest();
      report(before-credits(),true);
    }
    refresh();
  }
  function partialSlot(){
    return shipSlots[selectedKit]===kit?selectedKit:shipSlots.lastIndexOf(kit);
  }
  function fill(grid,items,quick=false){
    const partial=partialSlot();
    grid.replaceChildren();
    items.forEach((n,i)=>{
      const own=items===shipSlots;
      const cell=document.createElement(quick||(!own&&n)?"button":"div");
      cell.dataset.slot=i;
      cell.title=isPart(n)?specs[n].join(" · ")+" · Tier E":n===crate?"Carga lacrada · Abra na mesa da cabine":n===kit?"Kit de microrrobôs · Botão direito para usar":n?"Créditos · "+n+" / "+stack:"Espaço "+(i+1);
      cell.setAttribute("aria-label",cell.title);
      if(own && !quick){
        const index=document.createElement("small");
        index.textContent=String(i+1).padStart(2,"0");
        cell.append(index);
      }
      if(n){
        const img=new Image(),badge=document.createElement("b");
        img.src=n===crate?"imagens/itens/conteiner.png":n===kit?"imagens/itens/microrrobos.png":"imagens/itens/creditos.svg";img.alt=n===crate?"Carga lacrada":n===kit?"Microrrobôs":"Créditos";img.draggable=false;
        const quantity=n===kit?(own?(i===partial?market.kits()%10||10:10):1):n;
        badge.textContent=n===crate?"":quick?quantity:"×"+quantity;
        if(!quick)badge.className="stackCount";
        cell.className=n===kit?"loaded repairKit":"loaded";
        if(isPart(n)){
          cell.className="loaded spare";
          badge.textContent="E";
          cell.append(icon(n),badge);
        }else cell.append(img,badge);
        if(own && n===kit)cell.oncontextmenu=e=>offerRepair(e,i);
        else if(own && !item(n))cell.oncontextmenu=e=>offer(e,i);
        cell.draggable=true;
        cell.ondragstart=e=>{
          drag={items,i};
          e.dataTransfer.setData("text/plain",isPart(n)?specs[n][0]:n===crate?"Carga":n===kit?"Kit":"CR");
        };
        cell.ondragend=()=>{drag=null};
        if(!quick && !(own && n===kit))cell.onclick=()=>transfer(items,i,own?current?.items:shipSlots);
      }
      if(quick)cell.onclick=()=>toggleCargo();
      cell.ondragover=e=>{if(drag)e.preventDefault()};
      cell.ondrop=e=>{
        if(!drag)return;
        e.preventDefault();
        if(drag.socket!=null){
          if(own)exchange(drag.socket,i);
          return;
        }
        transfer(drag.items,drag.i,items,i);
      };
      grid.append(cell);
    });
  }
  function syncContainer(contents){
    if(current?.id!=="container" || !cargo.open)return;
    current.items=contents?.items || Array(8).fill(0);
    render();
  }
  function inventory(box){
    const fitting=box==="modules";
    cargo.classList.toggle("fitting",fitting);
    el("modules").hidden=!fitting;
    el("closeKey").textContent=(fitting?"N":"I")+" · Fechar";
    cargo.querySelector("h2").textContent=fitting?"Melhorias da nave":"Inventário";
    current=box==="chest"?getChest():box?.items?box:null;
    cargo.classList.toggle("storing",!!current?.storage);
    cargo.classList.toggle("looting",!!current);
    el("cachePanel").hidden=!current;
    render();
  }
  function render(){
    resize();
    if(!el("modules").hidden)renderModules();
    el("damageMin").textContent=laser()?.min??"—";
    el("damageMax").textContent=laser()?.max??"—";
    fill(el("slots"),shipSlots);
    el("count").textContent=used()+" / "+capacity+" espaços";
    el("cargoFill").style.width=used()/capacity*100+"%";
    el("balance").textContent=station.inside()?"Botão direito nos créditos para depositar":"Se a nave explodir, você perde toda a carga.";
    if(!current)return;
    fill(el("cacheSlots"),current.items);
    const amount=total(current.items);
    const container=current.id==="container";
    el("cacheName").textContent=container?"Contêiner":current.storage?"Baú":current.player?"Destroços de jogador":"Destroços piratas";
    const kits=current.items.filter(n=>n===kit).length;
    const crates=current.items.filter(n=>n===crate).length;
    const pieces=current.items.filter(isPart).length;
    el("remaining").textContent=amount+" CR"+(pieces?" · "+pieces+" peça(s)":"")+(crates?" · "+crates+(crates===1?" carga":" cargas"):"")+(kits?" · "+kits+(kits===1?" kit":" kits"):"");
    if(container){
      el("lootHint").textContent=!amount && !kits?"Contêiner vazio. Mesa liberada.":
        (amount && room()) || (kits && kitRoom())?"Arraste ou clique para levar ao porão. O restante fica na mesa.":
        "Porão cheio. Libere espaço e volte à mesa.";
      return;
    }
    el("lootHint").textContent=current.storage?"Clique ou arraste para transferir créditos.":
      !amount && !kits && !crates && !pieces?"Saque concluído.":(amount && room()) || (kits && kitRoom()) || used()<capacity?"Clique ou arraste para o porão.":"Porão cheio.";
  }
  function quickInventory(){
    if(cargo.open || drag)return;
    resize();
    const key=shipSlots.join(",")+"|"+market.kits();
    if(key===lastQuick)return;
    lastQuick=key;
    fill(el("quickSlots"),shipSlots,true);
  }
  el("cargo").addEventListener("close",()=>{menu.hidePopover();useMenu.hidePopover();if(!cargo.open)current=drag=null;lastQuick=""});
  function expireLoot(w){
    if(current===w && cargo.open)cargo.close();
  }
  function restoreHold(n){
    if(credits()===n)return;
    resize();emptyCredits();deposit(shipSlots,n);refresh();
  }
  function syncAccount(value){
    if(value!==account() && saveAccount(value))station.refresh();
  }
  return {syncContainer,equipped,laser,maxHp,loadout,restoreParts,syncParts,fitFailed,refresh,account,syncAccount,restoreHold,loseHold,collected,cancelClaim:()=>{pending=null},updateLoot:w=>{if(current===w && cargo.open)render()},inventory,used,room,kitRoom,credits,reward,quickInventory,expireLoot};
})();