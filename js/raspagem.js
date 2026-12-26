"use strict";
function createScrap(home) {
  const x=home.x-4050,y=home.y-3650,size=2180,scale=size/1254;
  const hull=new Image();
  hull.src="imagens/naves/raspagem.png";
  const bays=[293,962].map((u,i)=>({
    id:i+1,scrap:true,x:x+(u-627)*scale,y:y+101*scale,w:115*scale,h:62*scale
  }));
  const pin=document.querySelector("#scrapPin");
  const near=(px,py)=>Math.hypot(x-px,y-py)<=1650;
  function draw(px,py,zoom,dt) {
    const dx=x-px,dy=y-py;
    const divisor=Math.max(30,Math.abs(dx)/68,Math.abs(dy)/68);
    pin.setAttribute("transform","translate("+dx/divisor+" "+dy/divisor+")");
    if ((Math.abs(dx)-size/2)*zoom>width/2 || (Math.abs(dy)-size/2)*zoom>height/2) return;
    ctx.save();
    ctx.translate(dx*zoom,dy*zoom);
    ctx.scale(zoom,zoom);
    ctx.drawImage(hull,-size/2,-size/2,size,size);
    drawHangars(hull,size,x,y,bays,dt);
    ctx.restore();
  }
  const delivery=createDelivery({
    company:"Garra",hint:document.querySelector("#scrapHint"),testing:testeRaspagem,
    counts:[1],price:90,stock:()=>bars,remove:n=>{bars-=n},item:"Barra de cobre",
    request:()=>"Para a manutenção das garras, refine 200 minérios de cobre na Forja Vesta e entregue 1 barra aqui"
  });
  return {name:"Garra",x,y,hull,pin,bays,near,draw,...delivery};
}
