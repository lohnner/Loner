"use strict";
const levels=(()=>{
  // Após o nível geral, as raças seguem a ordem dos modelos de frota.js.
  const names=["Nível","Orix","Garra","Vesta","Transporte","Patrulha"];
  const colors=["#ffcc72","#66e6ff","#83e2a4","#ffa778","#fb91a3","#72d7ff"];
  const panel=document.querySelector("#levels"),notice=document.querySelector("#xpNotice");
  const rows=names.map((name,id)=>{
    const row=document.createElement("div");
    row.style.setProperty("--xp",colors[id]);
    row.innerHTML='<strong></strong><b></b><span></span><progress></progress>';
    row.firstChild.textContent=name;
    row.lastChild.setAttribute("aria-label",name);
    panel.append(row);
    return row;
  });
  let totals,key,timer;
  function rank(xp){
    // 100, 150, 200... de XP por nível. O excedente passa para o próximo.
    const n=Math.floor((Math.sqrt(9+4*xp/25)-3)/2);
    return {level:n+1,current:xp-25*n*(n+3),next:100+50*n};
  }
  function render(){
    totals[0]=totals.slice(1).reduce((sum,xp)=>sum+xp,0);
    rows.forEach((row,i)=>{
      const {level,current,next}=rank(totals[i]);
      const [,badge,label,bar]=row.children;
      badge.textContent=(i?"Nv. ":"")+level;
      label.textContent=current+" / "+next+" XP";
      bar.max=next;
      bar.value=current;
    });
    document.querySelector("#xpRows").replaceChildren(...rows.map(row=>row.cloneNode(true)));
  }
  function load(reset=false){
    key=testMode?null:"loner.niveis.v1."+nickname.trim().toLowerCase().normalize("NFC");
    let saved;
    if(key && !reset)try{saved=JSON.parse(pilotStore.getItem(key))}catch{}
    // Partidas anteriores não tinham a linha de Orix.
    if(Array.isArray(saved) && saved.length===5)saved.splice(1,0,0);
    totals=names.map((_,i)=>Number.isSafeInteger(saved?.[i]) && saved[i]>0?saved[i]:0);
    if(key && reset)try{pilotStore.setItem(key,JSON.stringify(totals))}catch{}
    render();
  }
  function gain(amount){
    const id=fleet.id()+1;
    if(!totals || !names[id] || !id || amount<=0)return;
    const before=[0,id].map(i=>rank(totals[i]).level);
    totals[id]+=amount;
    render();
    let saved=true;
    if(key)try{pilotStore.setItem(key,JSON.stringify(totals))}catch{saved=false}
    const up=[];
    [0,id].forEach((i,j)=>{
      const level=rank(totals[i]).level;
      if(level>before[j])up.push(i?names[i]+" · Nv. "+level:"Nível "+level);
    });
    notice.classList.toggle("levelUp",up.length>0);
    notice.textContent="+"+amount+" XP · "+names[id]+" e nível do piloto";
    if(up.length)notice.textContent+="\nNível alcançado!  "+up.join("   /   ");
    if(!saved)notice.textContent+="\nNão foi possível salvar o XP neste navegador.";
    document.dispatchEvent(new CustomEvent("xpGain",{detail:{amount,message:notice.textContent}}));
    if(!notice.matches(":popover-open"))notice.showPopover();
    clearTimeout(timer);
    timer=setTimeout(()=>notice.hidePopover(),up.length?4200:2300);
  }
  return {load,gain};
})();
