"use strict";
const galaxyMap=(()=>{
  const canvas=document.getElementById("atlas"),g=canvas.getContext("2d");
  const {left,right,top,bottom,regions,at,expansion}=combat.galaxy;
  const stats=document.getElementById("regionStats");
  const colors=["#54e5d5","#4bcfc1","#48c4dc","#53b8ff","#699ffa","#957fff","#ae83ff","#d383f4","#f07ab3","#ff8c9a","#ffa072","#ff8756","#ff6952","#ff5266","#ff3855"];
  // Recorta o retângulo pela mediatriz entre cada par de núcleos.
  function polygon(r){
    let points=[[left,top],[right,top],[right,bottom],[left,bottom]];
    for(const other of regions){
      if(other===r)continue;
      const dx=other.x-r.x,dy=other.y-r.y;
      const side=([x,y])=>(x-(r.x+other.x)/2)*dx+(y-(r.y+other.y)/2)*dy;
      const cut=[];
      points.forEach((a,i)=>{
        const b=points[(i+1)%points.length],u=side(a),v=side(b);
        if(u<=0)cut.push(a);
        if((u<=0)!==(v<=0)){
          const f=u/(u-v);
          cut.push([a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])]);
        }
      });
      points=cut;
    }
    return points;
  }
  const cells=regions.map(polygon);
  let zoom=1,w,h,k,cx,cy,drag,scene,hover;
  const X=x=>w/2+(x-cx)*k,Y=y=>h/2+(y-cy)*k;
  const clamp=(v,a,b)=>a>b?(a+b)/2:Math.max(a,Math.min(v,b));
  function reset(){
    zoom=1;cx=(left+right)/2;cy=(top+bottom)/2;drag=hover=null;
  }
  reset();
  function inspect(region){
    const {here}=scene;
    const r=region||here;
    stats.style.setProperty("--tint",colors[r.level-1]);
    stats.children[0].textContent=r===here?"Seu setor":"Setor em foco";
    stats.children[1].textContent=r.name+" · Nv. "+r.level;
    stats.children[2].textContent="Piratas · "+r.maxHp+" PV · Dano "+r.minDamage+"–"+r.maxDamage;
  }
  function draw(x,y,angle,mates){
    scene={x,y,angle,mates,here:at(x,y)};
    paint();
  }
  function paint(){
    if(!scene || !canvas.clientWidth)return;
    const {x,y,angle,mates,here}=scene;
    w=canvas.clientWidth;h=canvas.clientHeight;
    const ratio=Math.min(2,devicePixelRatio);
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    g.setTransform(ratio,0,0,ratio,0,0);
    g.clearRect(0,0,w,h);
    k=zoom*Math.min((w-16)/(right-left),(h-16)/(bottom-top));
    const hw=(w/2-8)/k,hh=(h/2-8)/k;
    cx=clamp(cx,left+hw,right-hw);cy=clamp(cy,top+hh,bottom-hh);
    g.save();
    g.beginPath();g.rect(X(left),Y(top),k*(right-left),k*(bottom-top));g.clip();
    for(const [i,r] of regions.entries()){
      const shape=new Path2D(),color=colors[i];
      for(const [a,b] of cells[i])shape.lineTo(X(a),Y(b));
      shape.closePath();
      const glow=g.createRadialGradient(X(r.x),Y(r.y),0,X(r.x),Y(r.y),k*36000*expansion);
      glow.addColorStop(0,color+(r===hover?"65":r===here?"53":"38"));
      glow.addColorStop(1,color+"0c");
      g.fillStyle=glow;g.fill(shape);
      g.strokeStyle=color+"aa";g.lineWidth=1.2;g.stroke(shape);
    }
    g.fillStyle="#b1d7ff16";
    for(let a=Math.ceil(left/10000)*10000;a<right;a+=10000)g.fillRect(X(a),0,1,h);
    for(let b=Math.ceil(top/10000)*10000;b<bottom;b+=10000)g.fillRect(0,Y(b),w,1);
    let seed=3197;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let i=0;i<1350;i++){
      const a=X(left+random()*(right-left)),b=Y(top+random()*(bottom-top));
      g.fillStyle=i%6?"#ceedff60":"#fffb";g.fillRect(a,b,i%6?1:1.8,1);
    }
    const font=clamp(2700*k*expansion,10,15);
    g.textAlign="center";g.lineJoin="round";
    function label(text,a,b,color,size=font){
      g.strokeStyle="#04101f";g.lineWidth=3;g.font="bold "+size+"px Segoe UI, sans-serif";
      g.strokeText(text,a,b);g.fillStyle=color;g.fillText(text,a,b);
    }
    for(const [i,r] of regions.entries()){
      const a=X(r.x),b=Y(r.y),compact=k*expansion<.0033;
      const offset=i===0?Math.max(45,k*4100):0;
      const baseline=b+(i>0 && i<5?clamp(k*1100,6,18)+font+4:0);
      if(!compact)label(r.name,a+offset,baseline-3,"#f1f8ff");
      label("Nv. "+r.level,a+offset,baseline+(compact?3:font),colors[i],font-1);
    }
    const home=combat.safeZone;
    for(const z of combat.zones){
      g.beginPath();g.arc(X(z.x),Y(z.y),z.radius*k,0,Math.PI*2);
      g.fillStyle="#22c79232";g.fill();g.strokeStyle="#65f9cc";g.lineWidth=1.4;g.setLineDash([4,3]);g.stroke();g.setLineDash([]);
    }
    for(const p of [home,...outposts,...combat.bases.filter(combat.discovered)]){
      const size=clamp(k*2200,12,36),sprite=p===home?carrier:p.number?combat.fort:p.hull;
      if(p.number){
        g.beginPath();g.arc(X(p.x),Y(p.y),size*.66,0,Math.PI*2);
        g.fillStyle="#490f20";g.fill();g.lineWidth=1.5;g.strokeStyle="#ff6959";g.stroke();
      }
      if(sprite.naturalWidth)g.drawImage(sprite,X(p.x)-size/2,Y(p.y)-size/2,size,size);
      if(p.number && k>.008)label("Base pirata "+p.number,X(p.x),Y(p.y)-size/2-9,"#ff9984",11);
      if(!p.number && k*expansion>.0033)label(p.name||"Nave-mãe",X(p.x),Y(p.y)-size/2-7,"#fff",11);
    }
    for(const m of mates){
      const a=X(m.state[0]),b=Y(m.state[1]);
      g.beginPath();g.arc(a,b,4,0,Math.PI*2);g.fillStyle="#64ffe8";g.fill();
      label(m.name,a,b-9,"#64ffe8",11);
    }
    const px=X(x),py=Y(y);
    g.translate(px,py);g.rotate(angle);
    g.shadowColor="#ffa324";g.shadowBlur=9;
    const arrow=new Path2D("M0 -11 8 9 0 5 -8 9Z");
    g.fillStyle="#ff961f";g.strokeStyle="#fff5d9";g.fill(arrow);g.stroke(arrow);
    g.restore();
    if(px>=0&&px<=w&&py>=0&&py<=h)label("Você",clamp(px,22,w-22),py>h-36?py-16:py+24,"#ffcc71",11);
    document.getElementById("fitAtlas").textContent=zoom===1?"Mapa inteiro":Math.round(zoom*100)+"%";
    document.getElementById("lessAtlas").disabled=zoom<=1;
    document.getElementById("moreAtlas").disabled=zoom>=12;
    inspect(hover);
  }
  function magnify(factor,a=w/2,b=h/2){
    const next=clamp(zoom*factor,1,12);
    cx+=(a-w/2)*(1-zoom/next)/k;
    cy+=(b-h/2)*(1-zoom/next)/k;
    zoom=next;hover=null;paint();
  }
  canvas.onwheel=e=>{e.preventDefault();magnify(e.deltaY<0?1.25:.8,e.offsetX,e.offsetY)};
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,cx,cy};
  };
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.onpointermove=e=>{
    if(drag){
      cx=drag.cx+(drag.x-e.clientX)/k;cy=drag.cy+(drag.y-e.clientY)/k;
      hover=null;paint();return;
    }
    const x=cx+(e.offsetX-w/2)/k,y=cy+(e.offsetY-h/2)/k;
    const r=x<left||x>right||y<top||y>bottom?null:at(x,y);
    if(r!==hover){hover=r;paint()}
  };
  canvas.onpointerleave=()=>{if(hover){hover=null;paint()}};
  document.getElementById("moreAtlas").onclick=()=>magnify(1.5);
  document.getElementById("lessAtlas").onclick=()=>magnify(1/1.5);
  document.getElementById("fitAtlas").onclick=()=>{reset();paint()};
  document.getElementById("findPilot").onclick=()=>{cx=scene.x;cy=scene.y;zoom=6;hover=null;paint()};
  let nextRadar=0,lastRadius=0;
  function radar(node,radius=Number(node.dataset.radius)||16000,detail=false){
    const now=performance.now();
    if(!detail){
      if(now<nextRadar && radius===lastRadius)return;
      nextRadar=now+60;lastRadius=radius;
    }
    const width=node.clientWidth,height=node.clientHeight;
    if(!width || !height)return;
    const ratio=Math.min(devicePixelRatio,2);
    if(node.width!==Math.round(width*ratio)||node.height!==Math.round(height*ratio)){
      node.width=Math.round(width*ratio);node.height=Math.round(height*ratio);
    }
    const c=node.getContext("2d"),hw=width/2,hh=height/2;
    const scale=Math.min(hw,hh)/radius;
    const sx=a=>(a-x)*scale,sy=b=>(b-y)*scale;
    c.setTransform(ratio,0,0,ratio,hw*ratio,hh*ratio);
    c.clearRect(-hw,-hh,width,height);
    function text(str,a,b,tint,size=detail?12:10){
      c.font="bold "+size+"px Segoe UI";c.textAlign="center";c.lineJoin="round";
      c.strokeStyle="#040b18";c.lineWidth=3;c.strokeText(str,a,b);
      c.fillStyle=tint;c.fillText(str,a,b);
    }
    c.save();
    c.beginPath();c.rect(sx(left),sy(top),(right-left)*scale,(bottom-top)*scale);c.clip();
    const here=at(x,y);
    const tags=[];
    for(const [i,r] of regions.entries()){
      const points=cells[i];
      if(points.every(([a])=>sx(a)<-hw)||points.every(([a])=>sx(a)>hw)||
         points.every(([,b])=>sy(b)<-hh)||points.every(([,b])=>sy(b)>hh))continue;
      c.beginPath();
      for(const [a,b] of points)c.lineTo(sx(a),sy(b));
      c.closePath();c.fillStyle=colors[i]+(r===here?"24":"49");c.fill();
      c.strokeStyle=colors[i];c.lineWidth=1.6;c.stroke();
      const a=clamp(sx(r.x),-hw+23,hw-23);
      const shift=i<5?(sy(r.y)>0?-1:1)*(detail?35:19):0;
      const b=clamp(sy(r.y)+shift,-hh+14,hh-16);
      if(r!==here && at(x+a/scale,y+b/scale)===r)tags.push([r,a,b]);
    }
    const step=scale*(radius>=12000?5000:1000);
    c.fillStyle="#a4dcff23";
    for(let a=sx(0)%step-Math.ceil(hw/step)*step;a<hw;a+=step)c.fillRect(a,-hh,1,height);
    for(let b=sy(0)%step-Math.ceil(hh/step)*step;b<hh;b+=step)c.fillRect(-hw,b,width,1);
    for(const z of combat.zones){
      const a=sx(z.x),b=sy(z.y),r=z.radius*scale;
      c.beginPath();c.arc(a,b,r,0,Math.PI*2);
      c.fillStyle="#0fb68432";c.fill();
      c.strokeStyle="#77ffda";c.lineWidth=2;c.setLineDash([6,3]);c.stroke();c.setLineDash([]);
      if(Math.abs(a)<hw-15 && Math.abs(b-r)<hh-14 && r>36)text("PvE",a,b-r+13,"#7affdb");
    }
    for(const [r,a,b] of tags)text("Nv. "+r.level,a,b,colors[r.level-1]);
    const target=assigned||home;
    c.strokeStyle="#82cbf9";c.lineWidth=1;c.setLineDash([3,5]);c.beginPath();c.moveTo(0,0);c.lineTo(sx(target.x),sy(target.y));c.stroke();c.setLineDash([]);
    for(const p of [home,...outposts,...combat.bases.filter(combat.discovered)]){
      const a=sx(p.x),b=sy(p.y),size=detail?28:17;
      const sprite=p===home?carrier:p.number?combat.fort:p.hull;
      if(p.number){
        c.beginPath();c.arc(a,b,size*.61,0,Math.PI*2);
        c.fillStyle="#490f20";c.fill();c.lineWidth=1.4;c.strokeStyle="#ff6959";c.stroke();
      }
      if(sprite.naturalWidth)c.drawImage(sprite,a-size/2,b-size/2,size,size);
      if(detail && Math.abs(a)<hw-30)text(p.name||(p===home?"Nave-mãe":"Base pirata "+p.number),a,b-20,p.number?"#ff9984":"#e1f4ff");
    }
    if(assigned){c.strokeStyle="#ffd46e";c.strokeRect(sx(assigned.x)-5,sy(assigned.y)-5,10,10)}
    for(const mate of squad.peers().filter(squad.ally)){
      const a=sx(mate.state[0]),b=sy(mate.state[1]);
      c.fillStyle="#72ffef";c.beginPath();c.arc(a,b,3,0,Math.PI*2);c.fill();
      if(detail)text(mate.name,a,b-8,"#88fff3");
    }
    c.restore();
    const tx=sx(target.x),ty=sy(target.y),edge=Math.max(Math.abs(tx)/(hw-9),Math.abs(ty)/(hh-9));
    if(edge>1){
      c.save();c.translate(tx/edge,ty/edge);c.rotate(Math.atan2(ty,tx));
      c.fillStyle="#7bf5ff";c.fill(new Path2D("M7 0 -5 -5 -5 5Z"));c.restore();
    }
    c.save();c.rotate(angle);c.fillStyle="#ff9227";c.strokeStyle="#fff1b0";c.lineWidth=1.3;
    const marker=new Path2D("M0 -9 7 8 0 4 -7 8Z");c.fill(marker);c.stroke(marker);c.restore();
    const safe=combat.protectedAt(x,y);
    text((safe?"PvE":"PvP")+"  ·  Nv. "+here.level,0,hh-6,safe?"#86ffdd":"#ff9b88");
  }
  return {draw,reset,radar};
})();
