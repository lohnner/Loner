"use strict";
const career=(()=>{
  const dialog=document.querySelector("#journey");
  let profile;
  const key=()=>"loner.empresa.v1."+nickname.toLowerCase().normalize("NFC");
  const scope=()=>profile?.run ? "."+profile.run : "";
  function save(){
    try{pilotStore.setItem(key(),JSON.stringify(profile))}catch{}
  }
  // Descobertas pertencem à carreira do piloto.
  const knows=place=>profile?.discoveries?.includes(place) || false;
  function discover(place){
    if(!profile || knows(place))return;
    (profile.discoveries??=[]).push(place);
    save();
  }
  function depart(){
    fleet.restore();
    salvage.restoreParts();
    gameStage="free";
    const berth=squad.pad()%6;
    bay=bays[[1,4,0,3,2,5][berth]];
    x=bay.x;y=bay.y;
    angle=berth%2===0?-Math.PI/2:Math.PI/2;
    launch();
  }
  function start(){
    profile={run:crypto.getRandomValues(new Uint32Array(4)).join("-")};
    save();
    levels.load(true);
    dialog.close();
    depart();
  }
  function begin(){
    radio.close();
    let saved;
    try{saved=JSON.parse(pilotStore.getItem(key()))}catch{}
    if(!saved?.run)return start();
    document.querySelector("#continueCareer").onclick=()=>{
      profile=saved;
      levels.load();
      dialog.close();
      depart();
    };
    dialog.showModal();
  }
  dialog.oncancel=e=>e.preventDefault();
  document.querySelector("#startCareer").onclick=start;
  return {begin,knows,discover,scope};
})();
