"use strict";
const recovery=(()=>{
  const image=new Image(), debris=new Map(), prompt=document.querySelector("#wreckAction");
  image.src="imagens/naves/destroco.png";
  function remember(list=[]){
    for(const w of list){
      const existing=debris.get(w.id);
      const expiresAt=Date.now()+Math.min(45,w.remaining??45)*1000;
      if(existing){
        existing.expiresAt=Math.min(existing.expiresAt,expiresAt);
        if(squad.online && w.items && (w.credits!==existing.credits || w.kits!==existing.kits || w.crates!==existing.crates || w.partCount!==existing.partCount)){
          existing.credits=w.credits;
          existing.kits=w.kits;
          existing.crates=w.crates;
          existing.partCount=w.partCount;
          existing.items=w.items.slice();
          salvage.updateLoot(existing);
        }
      }
      else {
        // Salas antigas não enviam créditos. Sorteie só ao criar o destroço.
        const amount=Number.isInteger(w.credits) && w.credits>=1 && w.credits<=10
          ? w.credits : 1+Math.floor(Math.random()*10);
        debris.set(w.id,{...w,expiresAt,items:w.items?.slice()||[amount]});
      }
    }
  }
  function expire(){
    for(const w of debris.values())if(Date.now()>=w.expiresAt){
      debris.delete(w.id);
      salvage.expireLoot(w);
    }
  }
  function nearest(){
    if(flight!=="free" || paused || assigned)return;
    let best,range=310;
    for(const w of debris.values()){
      const d=Math.hypot(x-w.x,y-w.y);
      if(w.items.some(Boolean) && d<=range){range=d;best=w}
    }
    return best;
  }
  function interact(){
    const w=nearest();
    if(!w)return;
    stopShip();releaseControls();combat.stop();
    toggleCargo(w);
  }
  prompt.onclick=interact;
  function draw(scale){
    const near=nearest();
    prompt.hidden=!near;
    for(const w of debris.values()){
      const dx=(w.x-x)*scale,dy=(w.y-y)*scale,size=122*scale;
      if(Math.abs(dx)>width/2+100 || Math.abs(dy)>height/2+100)continue;
      ctx.save();ctx.translate(dx,dy);ctx.rotate(w.a);
      ctx.drawImage(image,-size/2,-size/2,size,size);
      ctx.restore();
      if(w.items.some(Boolean) && w!==near){
        const label="Aproxime-se para saquear";
        ctx.save();
        ctx.textAlign="center";ctx.font="bold 12px Arial";ctx.lineWidth=4;
        ctx.strokeStyle="#08111d";ctx.fillStyle="#ffd169";
        ctx.strokeText(label,dx,dy-size*.62);ctx.fillText(label,dx,dy-size*.62);
        ctx.restore();
      }
      if(w===near){
        ctx.save();ctx.translate(dx,dy-size*.69);
        ctx.fillStyle="#ffd169";ctx.beginPath();ctx.moveTo(-6,-6);ctx.lineTo(6,-6);ctx.lineTo(0,1);ctx.fill();ctx.restore();
      }
    }
  }
  return {image,remember,expire,draw,interact};
})();