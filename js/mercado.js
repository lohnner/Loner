"use strict";
const market=(()=>{
  const get=id=>document.getElementById(id);
  const frame=get("market"),list=get("goods"),confirm=get("confirmTrade");
  const quantity=get("quantity"),[minus,plus,max]=quantity.querySelectorAll("button");
  // O retrato é o mesmo atendente desenhado no convés.
  function portrait(dialog,scene,role){
    const avatar=dialog.querySelector(".merchant");
    const x=role==="seller"?(scene==="oris"?15:17):role==="parts"?(scene==="oris"?87:89):46;
    const art={oris:"imagens/cenarios/oris.png",policia:"imagens/cenarios/policia.png",
      raspagem:"imagens/cenarios/raspagem.png","vesta-conves":"imagens/cenarios/vesta-conves.png",
      "rota-sul-portas":"imagens/cenarios/rota-sul-portas.png","rota-sul-cargas":"imagens/cenarios/rota-sul-cargas.png"};
    avatar.style.backgroundImage='url("'+art[scene]+'")';
    avatar.style.backgroundSize=role==="board"?"330% auto":"800% auto";
    avatar.style.backgroundPosition=role==="board"?"50% 3%":x+"% "+(scene==="oris"?15:13)+"%";
    dialog.dataset.scene=scene;
  }
  function header(site,scene){
    const dialog=get("counter"),avatar=dialog.querySelector(".merchant");
    frame.hidden=true;
    dialog.classList.remove("trading");
    list.replaceChildren();
    const role=site==="dispatch"?"board":site==="shop"?"seller":site==="cargoClerk"?"clerk":"parts";
    portrait(dialog,scene,role);
    if(site==="pump" || site==="hangar"){
      avatar.style.backgroundImage='url("'+(site==="pump"?"imagens/itens/bomba.png":ship.src)+'")';
      avatar.style.backgroundPosition="center";
      avatar.style.backgroundSize="contain";
    }
  }
  function figure(id,kind,count){
    const box=get(id),caption=document.createElement("figcaption"),number=document.createElement("b");
    number.textContent=count;
    caption.textContent=kind==="Cobre"?"Minério de cobre":kind==="Metal"?"Pedaços de metal":kind==="CR"?"Créditos":kind;
    box.replaceChildren(salvage.itemIcon(kind),number,caption);
  }
  function show(entries,refresh,selected=0,receipt=""){
    get("counter").classList.add("trading");
    frame.hidden=false;
    list.replaceChildren();
    let count=1;
    function update(){
      const item=entries[selected],limit=item.limit();
      const cost=item.cost*count,amount=(item.amount??1)*count;
      [...list.children].forEach((button,i)=>button.setAttribute("aria-pressed",String(i===selected)));
      get("tradeTitle").textContent=item.title;
      figure("tradeIn",item.input,cost);
      figure("tradeOut",item.output,amount);
      quantity.hidden=item.single===true;
      quantity.querySelector("output").textContent=count;
      minus.disabled=count<=1;
      plus.disabled=max.disabled=count>=limit;
      get("tradeHint").textContent=limit?item.hint:item.unavailable;
      confirm.disabled=!limit;
      confirm.textContent=item.verb+" · "+amount+(item.output==="CR"?" CR":" × "+item.output);
    }
    entries.forEach((entry,index)=>{
      const b=document.createElement("button");
      b.append(salvage.itemIcon(entry.icon||entry.output),entry.title);
      b.onclick=()=>{
        count=1;
        selected=index;
        get("tradeReceipt").textContent="";
        update();
      };
      list.append(b);
    });
    minus.onclick=()=>{count=Math.max(1,count-1);update()};
    plus.onclick=()=>{count=Math.min(entries[selected].limit(),count+1);update()};
    max.onclick=()=>{count=entries[selected].limit();update()};
    confirm.onclick=()=>{
      const item=entries[selected];
      if(count<1 || count>item.limit())return;
      const message=item.run(count);
      if(get("counter").open)refresh(message,selected);
    };
    get("tradeReceipt").textContent=receipt;
    update();
  }
  return {header,portrait,show};
})();
