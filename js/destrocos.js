"use strict";
// Máscara de colisão 96 × 96 da área opaca de destroco.png, inclusive no modo file://.
const wreckMask=atob("AAAAAAAAAAAAAAAAAAAAAADAAwAAAAAAAAAAAADgBwAAAAAAAAAAAADwBwAAAAAAAAAAAADwDwAAAAAAAAAAAAD4DwAAAAAAAAAAAAD4DwAAAAAAAAAAAAD8DwAAAAAAAAAAAAD8fwAAAAAAAAAAAAD+fwAAAAAAAAAAAAD+/wAAAAAAAAAAAAD//wAAAAAAAAAAAID//wAAAAAAAAAAAID//wAAAAAAAAAAAID//wAAAAAAAAAAAMD//wIAAAAAAAAAAMD//wMAAAAAAAAAAOD//wcAAAAAAAAAAOD//wcAAAAAAAAAAOD//w8AAAAAAAAAAPD//w8AAAAAAAAAAPD//wcAAAAAAAAAAPj//w8AAAAAAAAAAPj//x8AAAAAAAAAAPj//x8AAAAAAAAAAPz//x8AAAAAAAAAAPz//z8AAAAAAAAAAP7//z8AAAAAAAAAAP7//38AAAAAAAAAAP///38AAAAAAAAAgP////8AAAAAAAAAAP////8AAAAAAAAAAP////8AAAAAAAAAAP///38AAAAAAAAAAP7//3/gAAAAAAAABv7//3/gAAAAAAAABv7//3/gAAAAAAAAD//////gAAAAAAAADv/////wAAAAAAAADv/////wAAAAAAAAjv////9wAAAAAAAAnv/////xAAAAAAAA3v/////7AAAAAACA////////AQAAAADA////////AwAAAADA////////AwAAAADA////////AwAAAADA////////BwAAAADA////////AwAAAADg////////AwAAAADw////////BwAAAADw////////BwAAAAD4////////DwAAAAD8////////fwAAAAD8////////fwAAAAD8/////////wAAAAD8/////////wAAAAD+/////////wMAAAD+/////////w8AAAD//////////x8AAID//////////z8AAMD/////////DzwAAOD/////////D3YAAPD/////////H6IAAPj/////////HwEAAPz//////////wEAAP7//////////wAAAP7//////////2cAAP////////////8BgP////////////8BwP//////////v/8D4P//////////n/IH4P//////////R+IP4P//////////P+AP4P//////////HwAO4P//////////PwAM8P//////////fwAI8P////////8D/AEI8P//wP////8BwAEA4P8HwP///38AgAEAwD8AgP///38AAAAAgAEAAP///z8AAAAAAAAAAP///x8AAAAAAAAAAP///x8AAAAAAAAAAP7//w8AAAAAAAAAAPz//wcAAAAAAAAAAPz//wcAAAAAAAAAAPD//wcAAAAAAAAAAPD//wMAAAAAAAAAAOD//wEAAAAAAAAAAMD/fwAAAAAAAAAAAMD/fwAAAAAAAAAAAAD/PwAAAAAAAAAAAAD+HwAAAAAAAAAAAAAcAAAAAAAAAAAAAAAAAAAAAAAA");
const recovery=(()=>{
  const image=new Image();
  image.src="imagens/naves/destroco.png";
  const debris=new Map();
  function expire(){
    const now=Date.now();
    for(const w of debris.values()){
      if(now<w.expiresAt)continue;
      debris.delete(w.id);
      if(active===w && dialog.open)dialog.close();
      salvage.expireLoot(w);
    }
  }
  const dialog=document.querySelector("#strip"), canvas=document.querySelector("#stripCanvas");
  const prompt=document.querySelector("#wreckAction"), g=canvas.getContext("2d");
  const value=dialog.querySelector("strong"), note=dialog.querySelector("span"), progress=dialog.querySelector("progress");
  const grid=96, step=canvas.width/grid, radius=34;
  const surface=Uint8Array.from({length:grid*grid},(_,i)=>(wreckMask.charCodeAt(i>>3)>>(i%8))&1);
  const total=surface.reduce((a,b)=>a+b,0);
  let active=null, cursor=null, previous=null, pointer=null;
  function remember(list=[]){
    for(const w of list){
      const expiresAt=w.starter?Infinity:Date.now()+Math.min(45,w.remaining??45)*1000;
      const existing=debris.get(w.id);
      if(existing){existing.expiresAt=Math.min(existing.expiresAt,expiresAt);continue}
      lostCargo.drop(w);
      const loot=Math.random()<1/3 ? {kind:"Cobre",qty:5+Math.floor(Math.random()*41)}
        : Math.random()<.5 ? "Microrrobôs" : "Sopa";
      debris.set(w.id,{...w,expiresAt,wreck:true,items:[loot],looted:false,removed:0,earned:0});
    }
  }
  function seed(px,py){
    remember([[-210,-105],[0,-187],[228,-122]].map(([dx,dy],i)=>({
      id:100+i,x:px+dx,y:py+dy,a:[-.8,2.7,1.3][i],metal:40+Math.floor(Math.random()*71)
    })));
  }
  function nearest(){
    let best=null,d=310;
    for(const w of debris.values()){
      if(w.done)continue;
      const dist=Math.hypot(x-w.x,y-w.y);
      if(dist<=d){d=dist;best=w}
    }
    return best;
  }
  function draw(scale){
    const near=flight==="free" && !assigned && !paused ? nearest() : null;
    prompt.hidden=!near;
    if(near){
      const text=!near.looted?"F · Saquear destroços":!fleet.scraper()?"Raspagem requer a Garra R1":
        !salvage.room("Metal")?"Porão cheio":"H · Raspar destroços";
      if(prompt.textContent!==text)prompt.textContent=text;
    }
    for(const w of debris.values()){
      const dx=(w.x-x)*scale,dy=(w.y-y)*scale;
      if(Math.abs(dx)>width/2+100 || Math.abs(dy)>height/2+100) continue;
      const size=122*scale;
      ctx.save();ctx.translate(dx,dy);ctx.rotate(w.a);
      if(w.done || w.layer)ctx.drawImage(skeleton,-size/2,-size/2,size,size);
      if(!w.done)ctx.drawImage(w.layer||image,-size/2,-size/2,size,size);
      ctx.restore();
      if(w===near){
        ctx.save();ctx.translate(dx,dy-size*.69);
        ctx.fillStyle="#ffd169";ctx.beginPath();ctx.moveTo(-6,-6);ctx.lineTo(6,-6);ctx.lineTo(0,1);ctx.fill();ctx.restore();
      }
    }
  }
  function interact(code){
    const w=nearest();
    if(!w || assigned || flight!=="free" || paused || dialog.open) return false;
    if(!w.looted){
      if(code==="KeyF"){stopShip();toggleCargo(w)}
      return true;
    }
    if(!fleet.scraper())return true;
    if(code!=="KeyH" || !salvage.room("Metal"))return true;
    selectMode(3);
    stopShip();releaseControls();combat.stop();
    active=w;
    collect(w);
    if(!w.layer){
      w.layer=document.createElement("canvas");
      w.layer.width=w.layer.height=canvas.width;
      w.layer.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
      w.mask=surface.slice();
    }
    g.globalCompositeOperation="copy";
    if(!w.done)g.drawImage(w.layer,0,0);
    g.globalCompositeOperation="destination-out";
    g.lineCap="round";
    g.lineWidth=radius*2;
    dialog.showModal();
    measureTool();
    tick(performance.now());
    return true;
  }
  prompt.onclick=()=>interact(!nearest()?.looted?"KeyF":"KeyH");

  const laserAudio=document.querySelector("#stripAudio");
  const meter=document.querySelector("#stripHeat");
  const output=dialog.querySelector("output");
  const skeleton=document.querySelector("#frameHull");
  // Recorte único em canvas para funcionar também quando aberto via file://.
  const frameImage=new Image();
  frameImage.src="imagens/naves/esqueleto.png";
  Promise.all([image.decode(),frameImage.decode()]).then(()=>{
    const base=skeleton.getContext("2d");
    base.drawImage(frameImage,0,0,skeleton.width,skeleton.height);
    base.globalCompositeOperation="destination-in";
    base.drawImage(image,0,0,skeleton.width,skeleton.height);
  });
  const heatTime=3800, coolTime=2600, restartAt=.25;
  let heat=0,locked=false,running=false,lastTime=performance.now(),bounds;
  // Após o primeiro corte, preserve a posição da mira até sair da área.
  const aimSpeed=.6, cuttingSpeed=.3;
  let toolRadius=0, cursors, currentCursor, mouseX, mouseY;
  function makeCursor(color,on){
    const icon=document.createElement("canvas"), mid=toolRadius+9;
    icon.className="stripAim";
    icon.width=icon.height=2*mid;
    const pen=icon.getContext("2d");
    pen.translate(mid,mid);
    pen.lineWidth=2;
    pen.strokeStyle=color;
    pen.shadowColor=on?color:"#00141a";
    pen.shadowBlur=on?5:3;
    pen.beginPath();
    pen.arc(0,0,toolRadius,0,2*Math.PI);
    pen.stroke();
    if(on){
      pen.setLineDash([5,4]);
      pen.lineWidth=1.5;
      pen.strokeStyle="#fff6ad";
      pen.beginPath();
      pen.arc(0,0,toolRadius+4,0,2*Math.PI);
      pen.stroke();
    }
    pen.fillStyle=on?"white":color;
    pen.beginPath();
    pen.arc(0,0,on?3:1.5,0,2*Math.PI);
    pen.fill();
    return {icon,css:'url("'+icon.toDataURL()+'") '+mid+' '+mid+', crosshair'};
  }
  function measureTool(){
    bounds=canvas.getBoundingClientRect();
    const r=Math.max(1,Math.round(radius*bounds.width/canvas.width));
    if(r===toolRadius)return;
    toolRadius=r;
    cursors={idle:makeCursor("#ffdb71",false),on:makeCursor("#86ffe1",true),hot:makeCursor("#ff936e",false)};
    currentCursor?.icon.remove();
    currentCursor=null;
    updateCursor();
  }
  function updateCursor(){
    const virtual=cursor!==null && !active.done;
    const next=active.done?null:locked?cursors.hot:running?cursors.on:cursors.idle;
    if(currentCursor!==next || Boolean(next?.icon.isConnected)!==virtual){
      currentCursor?.icon.remove();
      currentCursor=next;
      canvas.style.cursor=virtual?"none":next?.css || "default";
      if(virtual){
        canvas.parentElement.append(next.icon);
        positionTool();
      }
    }
  }
  function positionTool(){
    const x=cursor[0]*bounds.width/canvas.width, y=cursor[1]*bounds.height/canvas.height;
    currentCursor.icon.style.transform="translate3d("+x+"px,"+y+"px,0) translate(-50%,-50%)";
  }
  laserAudio.volume=.28;
  const fx=document.querySelector("#stripFx").getContext("2d");
  const sparks=[];
  let lastSpark=-Infinity, lit=false;
  function spark(x,y){
    const now=performance.now();
    if(now-lastSpark<10 || sparks.length>=48)return;
    lastSpark=now;
    for(let i=0;i<4;i++){
      const angle=Math.random()*Math.PI*2, speed=.13+Math.random()*.33;
      sparks.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
        start:now,life:105+Math.random()*155});
    }
  }
  function drawLaser(now){
    if(!lit && !running && !sparks.length)return;
    const {width,height}=fx.canvas;
    fx.clearRect(0,0,width,height);
    lit=running || sparks.length>0;
    fx.globalCompositeOperation="lighter";
    fx.lineCap="round";
    if(running && cursor){
      const [x,y]=cursor, pulse=Math.sin(now*.032);
      fx.beginPath();
      fx.moveTo(width/2,height+5);
      fx.lineTo(x,y);
      fx.lineWidth=13+2*pulse;
      fx.strokeStyle="#23edff30";
      fx.stroke();
      fx.lineWidth=5;
      fx.strokeStyle="#32ffdfa0";
      fx.stroke();
      fx.lineWidth=1.8;
      fx.strokeStyle="#edffff";
      fx.stroke();
      fx.setLineDash([12,58]);
      fx.lineDashOffset=-now*.55;
      fx.lineWidth=4;
      fx.strokeStyle="#d7ffffbb";
      fx.stroke();
      fx.setLineDash([]);
      const glow=fx.createRadialGradient(x,y,0,x,y,21+3*pulse);
      glow.addColorStop(0,"#ffffff");
      glow.addColorStop(.24,"#bcfff3eb");
      glow.addColorStop(1,"#19f3df00");
      fx.fillStyle=glow;
      fx.fillRect(x-24,y-24,48,48);
    }
    for(let i=sparks.length-1;i>=0;i--){
      const s=sparks[i], age=now-s.start;
      if(age>=s.life){sparks.splice(i,1);continue}
      const fade=1-age/s.life, x=s.x+s.vx*age, y=s.y+s.vy*age;
      fx.globalAlpha=fade;
      fx.beginPath();
      fx.moveTo(x,y);
      fx.lineTo(x-s.vx*28*fade,y-s.vy*28*fade);
      fx.strokeStyle="#ff771c99";
      fx.lineWidth=4;
      fx.stroke();
      fx.strokeStyle="#fff3ad";
      fx.lineWidth=1.6;
      fx.stroke();
    }
    fx.globalAlpha=1;
  }
  function power(on){
    if(running===on)return;
    running=on;
    updateCursor();
    if(on){
      laserAudio.currentTime=0;
      laserAudio.play().catch(()=>{});
    }else{
      laserAudio.pause();
      previous=null;
    }
  }
  function thermal(now){
    const dt=Math.max(0,now-lastTime);
    lastTime=now;
    heat=Math.max(0,Math.min(1,heat+dt*(running?1/heatTime:-1/coolTime)));
    if(heat>=1)locked=true;
    if(heat<=restartAt)locked=false;
    const wasRunning=running;
    power(Boolean(pointer!==null && cursor && !locked && !active.done && salvage.room("Metal")));
    if(running && !wasRunning)stripTo(cursor);
  }
  function tick(now){
    if(!active || !dialog.open)return;
    thermal(now);
    const w=active;
    if(w.done || !salvage.room("Metal"))power(false);
    drawLaser(now);
    const pct=Math.round(heat*100);
    if(meter.value!==pct){
      meter.value=pct;
      output.textContent=pct+"%";
    }
    dialog.classList.toggle("hot",heat>.75 || locked);
    dialog.classList.toggle("locked",locked);
    if(value.textContent!=="Metal  "+w.earned+" / "+w.metal){
      value.textContent="Metal  "+w.earned+" / "+w.metal;
      progress.value=w.earned/w.metal;
    }
    const text=w.done?"Raspagem concluída · +"+w.earned+" metal":
      !salvage.room("Metal")?"Porão cheio. Libere espaço para continuar.":
      locked?"Laser superaquecido · Resfriando até 25%":
      heat>.75?"Solte o botão para esfriar o laser.":
      confined()?"Botão esquerdo para raspar · Esc para liberar o mouse.":"Segure o botão esquerdo e passe o círculo pelo casco.";
    if(note.textContent!==text)note.textContent=text;
    updateCursor();
  }
  // A área varrida é a mesma no desenho e na máscara, inclusive em movimentos rápidos.
  function stripTo(point){
    const w=active;
    if(w.done || !salvage.room("Metal"))return;
    const [a,b]=previous||point,[cx,cy]=point,dx=cx-a,dy=cy-b;
    if(previous && !dx && !dy)return;
    previous=point;
    const length2=dx*dx+dy*dy;
    const left=Math.max(0,Math.floor((Math.min(a,cx)-radius)/step));
    const right=Math.min(grid-1,Math.floor((Math.max(a,cx)+radius)/step));
    const top=Math.max(0,Math.floor((Math.min(b,cy)-radius)/step));
    const bottom=Math.min(grid-1,Math.floor((Math.max(b,cy)+radius)/step));
    let hits=0, contact;
    for(let j=top;j<=bottom;j++){
      for(let i=left;i<=right;i++){
        const index=i+j*grid;
        if(!w.mask[index])continue;
        const u=(i+.5)*step-a,v=(j+.5)*step-b;
        const t=length2?Math.max(0,Math.min(1,(u*dx+v*dy)/length2)):0;
        if((u-t*dx)**2+(v-t*dy)**2<=radius*radius){
          w.mask[index]=0;
          if(Math.random()*++hits<1)contact=index;
        }
      }
    }
    g.beginPath();
    if(length2){g.moveTo(a,b);g.lineTo(cx,cy);g.stroke()}
    else {g.arc(cx,cy,radius,0,2*Math.PI);g.fill()}
    if(!hits)return;
    spark((contact%grid+.5)*step,(Math.floor(contact/grid)+.5)*step);
    w.removed+=hits;
    collect(w);
  }
  function collect(w){
    if(w.done)return;
    const recovered=Math.min(w.metal,Math.floor(w.metal*w.removed/(total*.965)));
    const gained=Math.min(salvage.room("Metal"),recovered-w.earned);
    metal+=gained;
    w.earned+=gained;
    if(w.earned===w.metal){
      w.done=true;
      if(w.starter){w.expiresAt=Date.now()+45000;career.finish(1)}
      else levels.gain(1,40);
      freeMouse();
      w.layer=w.mask=null;
      g.clearRect(0,0,canvas.width,canvas.height);
    }
  }
  const confined=()=>document.pointerLockElement===canvas;
  let lockedAim=false;
  function freeMouse(){
    if(confined())document.exitPointerLock();
  }
  document.addEventListener("pointerlockchange",()=>{
    if(confined()){
      lockedAim=true;
      if(!dialog.open || !active || active.done)freeMouse();
    }else if(lockedAim){
      lockedAim=false;
      release();
      resetAim();
    }
  });
  function clampAim(v,max){
    return Math.max(radius,Math.min(max-radius,v));
  }
  function samplePoint(e){
    const scale=pointer===null?aimSpeed:cuttingSpeed;
    const dx=(confined()?e.movementX:e.clientX-mouseX)*scale;
    const dy=(confined()?e.movementY:e.clientY-mouseY)*scale;
    mouseX=e.clientX;
    mouseY=e.clientY;
    cursor=[
      clampAim(cursor[0]+dx*canvas.width/bounds.width,canvas.width),
      clampAim(cursor[1]+dy*canvas.height/bounds.height,canvas.height)
    ];
    if(running)stripTo(cursor);
  }
  function move(e){
    if(!active || active.done || !cursor)return;
    if(pointer===null){
      samplePoint(e);
      positionTool();
      return;
    }
    if(pointer!==e.pointerId)return;
    if(!(e.buttons&1)){release();return}
    const samples=e.getCoalescedEvents?.();
    if(samples?.length && running){
      for(const point of samples)samplePoint(point);
    }else samplePoint(e);
    if(!running || active.done)thermal(performance.now());
    if(!active.done)positionTool();
  }
  function release(){
    pointer=null;
    if(active){
      thermal(performance.now());
      updateCursor();
    }
    power(false);
  }
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(e.button!==0 || pointer!==null || !active || active.done)return;
    e.preventDefault();
    measureTool();
    if(!confined()){
      canvas.setPointerCapture(e.pointerId);
      if(e.pointerType==="mouse")canvas.requestPointerLock?.()?.catch(()=>{});
    }
    pointer=e.pointerId;
    mouseX=e.clientX;
    mouseY=e.clientY;
    cursor??=[clampAim((mouseX-bounds.left)*canvas.width/bounds.width,canvas.width),
      clampAim((mouseY-bounds.top)*canvas.height/bounds.height,canvas.height)];
    thermal(performance.now());
    updateCursor();
  };
  canvas.onpointermove=move;
  canvas.onpointerup=canvas.onpointercancel=release;
  canvas.onlostpointercapture=()=>{if(!confined())release()};
  function resetAim(){
    cursor=previous=null;
    if(active)updateCursor();
  }
  canvas.onpointerleave=()=>{if(pointer===null && !confined())resetAim()};
  addEventListener("resize",()=>{if(dialog.open)measureTool()});
  addEventListener("blur",()=>{release();freeMouse()});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)release()});
  dialog.querySelector("button").onclick=()=>dialog.close();
  dialog.onclose=()=>{
    freeMouse();
    release();
    resetAim();
    sparks.length=0;
    fx.clearRect(0,0,fx.canvas.width,fx.canvas.height);
    lit=false;
    if(active && !active.done){
      const layer=active.layer.getContext("2d");
      layer.globalCompositeOperation="copy";
      layer.drawImage(canvas,0,0);
    }
    cursor=active=null;
    redraw=true;
  };
  return {expire,image,remember,seed,draw,interact,tick,busy:()=>dialog.open,close:()=>dialog.close()};
})();
