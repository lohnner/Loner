"use strict";
function createForge({x,y}) {
  const size=2180;
  const hull=new Image();
  hull.src="imagens/naves/forja.png";
  const bays=[297,956].map((u,i)=>({
    id:i+1, forge:true, w:190, h:133, x:x+(u/1254-0.5)*size, y:y+(730/1254-0.5)*size
  }));
  const near=(px,py)=>Math.hypot(x-px,y-py)<=1650;
  // Cinturão decorativo da estação.
  const rocks=Array.from({length:94},(_,i)=>{
    const a=i*2.39996, r=1200+(i*379%1350);
    return {x:r*Math.cos(a),y:r*Math.sin(a),rotation:a,sprite:3+i%6,size:50+i*47%215};
  });
  function draw(px,py,scale,dt) {
    const dx=x-px,dy=y-py;
    if (Math.abs(dx)*scale>width/2+2750*scale || Math.abs(dy)*scale>height/2+2750*scale) return;
    ctx.save();
    ctx.translate(dx*scale,dy*scale);
    ctx.scale(scale,scale);
    const glow=ctx.createRadialGradient(0,0,550,0,0,2350);
    glow.addColorStop(0,"#f6893b52");
    glow.addColorStop(1,"#8c432500");
    ctx.fillStyle=glow;
    ctx.fillRect(-2350,-2350,4700,4700);
    for(const stone of rocks) {
      if (Math.abs(dx+stone.x)*scale<width/2+stone.size*scale && Math.abs(dy+stone.y)*scale<height/2+stone.size*scale)
        drawStone(ctx,stone,stone.x,stone.y,stone.size);
    }
    ctx.drawImage(hull,-size/2,-size/2,size,size);
    drawHangars(hull,size,x,y,bays,dt);
    ctx.restore();
  }
  return {name:"Forja Vesta",x,y,hull,bays,near,draw};
}
