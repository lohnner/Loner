"use strict";
const market=(()=>{
  const get=id=>document.getElementById(id);
  // O retrato é o mesmo atendente desenhado no convés.
  function portrait(dialog,scene,role){
    const avatar=dialog.querySelector(".merchant");
    const x=role==="seller"?(scene==="oris"?13.5:17):role==="parts"?(scene==="oris"?87:89):46;
    const art={oris:"imagens/cenarios/oris-mercado.png",policia:"imagens/cenarios/policia.png",
      raspagem:"imagens/cenarios/raspagem.png","vesta-conves":"imagens/cenarios/vesta-conves.png",
      "rota-sul-portas":"imagens/cenarios/rota-sul-portas.png","rota-sul-cargas":"imagens/cenarios/rota-sul-cargas.png"};
    avatar.style.backgroundImage='url("'+art[scene]+'")';
    avatar.style.backgroundSize=role==="board"?"330% auto":"800% auto";
    avatar.style.backgroundPosition=role==="board"?"50% 3%":x+"% "+(scene==="oris"?14:13)+"%";
    dialog.dataset.scene=scene;
  }
  function header(site,scene){
    const dialog=get("counter"),avatar=dialog.querySelector(".merchant");
    const role=site==="dispatch"?"board":site==="shop"?"seller":site==="cargoClerk"?"clerk":"parts";
    portrait(dialog,scene,role);
    if(site==="hangar" || site==="crateTable"){
      avatar.style.backgroundImage='url("'+(site==="crateTable"?"imagens/itens/mesa-caixas.png":ship.src)+'")';
      avatar.style.backgroundPosition="center";
      avatar.style.backgroundSize="contain";
    }
  }
  let stock={offers:[],kits:0,crates:0,opening:0},trading=false,profile="";
  function kits(){
    if(!squad.online){
      const key="loner.kits."+nickname.toLowerCase()+career.scope();
      if(profile!==key){
        profile=key;
        try{stock.contents=JSON.parse(pilotStore.getItem(key+".contents"))}catch{stock.contents=null}
        stock.crates=Number(pilotStore.getItem(key+".crates"))||0;
        stock.opening=Number(pilotStore.getItem(key+".opening"))||0;
        try{stock.kits=Number(pilotStore.getItem(key))||0}catch{}
      }
    }
    return stock.kits;
  }
  function setKits(count){
    kits();
    stock.kits=count;
    if(!squad.online){
      // Os anúncios da sala solo retornam ao inventário ao encerrar a sessão.
      try{pilotStore.setItem(profile,String(count+stock.offers.length))}catch{}
    }
  }
  function crates(){kits();return stock.crates||0}
  function opening(){kits();return stock.opening||0}
  function setCrates(count,deadline=opening()){
    stock.crates=count;
    stock.opening=deadline;
    if(!squad.online){
      pilotStore.setItem(profile+".crates",String(count));
      pilotStore.setItem(profile+".opening",String(deadline));
      pilotStore.setItem(profile+".contents",JSON.stringify(stock.contents||null));
    }
  }
  function receive(data,receipt){
    const changed=kits()!==data.kits || crates()!==data.crates;
    stock=data;
    if(data.parts)salvage.syncParts(data);
    salvage.syncAccount(data.balance);
    setKits(data.kits);
    setCrates(data.crates||0,data.opening||0);
    salvage.syncContainer(data.contents);
    station.updateTable(receipt);
    if(changed)salvage.refresh();
    if(get("counter").open && !get("tradingPost").hidden)render(receipt);
  }
  function render(receipt){
    const balance=salvage.account(),n=kits(),full=!salvage.kitRoom();
    get("counter").querySelector("strong").textContent=balance+" CR";
    get("kitStock").textContent="No inventário · "+n+(full?" · Porão cheio":" · Até 10 por espaço");
    const goods=get("shipGoods");
    goods.hidden=trading;
    if(!trading){
      if(!goods.children.length){
        for(const [part,product] of Object.entries(orixParts)){
          const row=document.createElement("div");
          const stats=product.hp?product.hp+" PV totais":product.min+"–"+product.max+" de dano a cada 3 s";
          row.innerHTML='<i class="moduleIcon '+part+'"></i><div><strong>'+product.name+
            '</strong><br>'+stats+'</div><button data-part="'+part+'">Comprar · '+product.price+' CR</button>';
          row.lastChild.onclick=()=>submit({action:"module",part});
          goods.append(row);
        }
      }
      for(const button of goods.querySelectorAll("button")){
        button.disabled=salvage.room()<100 || balance<orixParts[button.dataset.part].price;
      }
    }
    get("buyKit").hidden=trading;
    get("buyKit").disabled=full || balance<5;
    get("exchangeDesk").hidden=!trading;
    get("listKit").querySelector("button").disabled=!n;
    if(receipt!==undefined)get("tradeReceipt").textContent=receipt;
    const list=get("offers");
    list.replaceChildren();
    for(const item of stock.offers.slice().sort((a,b)=>a.price-b.price)){
      const own=stock.id===item.owner;
      const row=document.createElement("div"),label=document.createElement("span"),buy=document.createElement("button");
      label.textContent=(own?"Seu anúncio":item.name)+" · "+item.price+" CR";
      buy.textContent=own?"Cancelar":"Comprar";
      buy.disabled=full || (!own && balance<item.price);
      buy.onclick=()=>submit({action:own?"cancel":"buy",offer:item.id});
      row.append(label,buy);list.append(row);
    }
    if(!list.children.length)list.textContent=squad.online?"Nenhum kit anunciado na sala.":"Entre na sala multiplayer para negociar com outros pilotos.";
  }
  function submit(request){
    if(!station.inside() || flight!=="docked" || !get("counter").open)return;
    if(!["list","unseal","collect"].includes(request.action) && !salvage.kitRoom())return;
    if(squad.online){
      squad.burst(combat.input(performance.now()));
      squad.burst({trade:request});
    }else combat.trade(request);
  }
  function open(exchange){
    trading=exchange;
    render("");
  }
  get("listKit").onsubmit=e=>{
    e.preventDefault();
    submit({action:"list",price:get("offerPrice").valueAsNumber});
  };
  get("buyKit").onclick=()=>submit({action:"supply"});
  return {header,portrait,open,receive,kits,setKits,crates,setCrates,opening,contents:()=>stock.contents,submit};
})();
