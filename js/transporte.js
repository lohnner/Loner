"use strict";
function createFreight({x,y}) {
  const size=2180,scale=size/1254;
  const hull=new Image();
  hull.src="imagens/naves/transporte.png";
  const bays=[371,883].map((u,i)=>({
    id:i+1,freight:true,x:x+(u-627)*scale,y:y+122*scale,w:105*scale,h:54*scale
  }));
  const receipt=document.querySelector("#freightReceipt");
  const near=(px,py)=>Math.hypot(x-px,y-py)<=1650;
  function draw(px,py,zoom,dt) {
    const dx=x-px,dy=y-py;
    if ((Math.abs(dx)-size/2)*zoom>width/2 || (Math.abs(dy)-size/2)*zoom>height/2) return;
    ctx.save();
    ctx.translate(dx*zoom,dy*zoom);
    ctx.scale(zoom,zoom);
    ctx.drawImage(hull,-size/2,-size/2,size,size);
    drawHangars(hull,size,x,y,bays,dt);
    ctx.restore();
  }
  return {name:"Rota Sul",x,y,hull,bays,near,draw};
}
