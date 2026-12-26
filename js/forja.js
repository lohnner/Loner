"use strict";
function createForge(home) {
  const x=home.x-3350, y=home.y+3050, size=2180;
  const hull=new Image();
  hull.src="imagens/naves/forja.png";
  const bays=[297,956].map((u,i)=>({
    id:i+1, forge:true, w:190, h:133, x:x+(u/1254-0.5)*size, y:y+(730/1254-0.5)*size
  }));
  const pin=document.querySelector("#forgePin");
  const hint=document.querySelector("#dailyHint");
  const near=(px,py)=>Math.hypot(x-px,y-py)<=1650;
  // Cinturão decorativo fixo para os dois pilotos, separado dos veios de cobre.
  const rocks=Array.from({length:94},(_,i)=>{
    const a=i*2.39996, r=1200+(i*379%1350);
    return {x:r*Math.cos(a),y:r*Math.sin(a),rotation:a,sprite:3+i%6,size:50+i*47%215};
  });
  function draw(px,py,scale,dt) {
    const dx=x-px,dy=y-py;
    const divisor=Math.max(30,Math.abs(dx)/68,Math.abs(dy)/68);
    pin.setAttribute("transform","translate("+dx/divisor+" "+dy/divisor+")");
    if (Math.abs(dx)*scale>width/2+2750*scale || Math.abs(dy)*scale>height/2+2750*scale) return;
    ctx.save();
    ctx.translate(dx*scale,dy*scale);
    ctx.scale(scale,scale);
    const glow=ctx.createRadialGradient(0,0,550,0,0,2350);
    glow.addColorStop(0,"#f6893b52");
    glow.addColorStop(1,"#8c432500");
    ctx.fillStyle=glow;
    ctx.fillRect(-2350,-2350,4700,4700);
    ctx.globalAlpha=0.7;
    for(const stone of rocks) {
      if (Math.abs(dx+stone.x)*scale<width/2+stone.size*scale && Math.abs(dy+stone.y)*scale<height/2+stone.size*scale)
        drawStone(ctx,stone,stone.x,stone.y,stone.size);
    }
    ctx.globalAlpha=1;
    ctx.drawImage(hull,-size/2,-size/2,size,size);
    drawHangars(hull,size,x,y,bays,dt);
    ctx.restore();
  }
  const delivery=createDelivery({
    company:"Vesta",hint,testing:testeForja,counts:[2,3,4],price:40,
    stock:()=>copper,remove:n=>{copper-=n},item:"Cobre",
    request:n=>"Traga "+n+" minérios de cobre bruto para a Vesta"
  });
  return {name:"Forja Vesta",x,y,hull,pin,bays,near,draw,...delivery};
}

function createDelivery({company,hint,testing,counts,price,stock,remove,item,request}) {
  let job, key, nextCheck=0, lastStock=-1;
  function today() {
    const now=new Date();
    const day=now.getFullYear()+"-"+(now.getMonth()+1)+"-"+now.getDate();
    const id="loner."+company.toLowerCase()+".v1."+nickname.toLowerCase()+career.scope();
    let saved;
    if (!testing) try { saved=JSON.parse(pilotStore.getItem(id)); } catch {}
    if (saved?.day===day && counts.includes(saved.count)) job=saved;
    else if (key!==id || job?.day!==day) {
      job={day,count:counts[Math.floor(Math.random()*counts.length)],state:"offer"};
      key=id;
      save();
    }
    key=id;
    return job;
  }
  function save() {
    if (!testing) try { pilotStore.setItem(key,JSON.stringify(job)); } catch {}
    nextCheck=0;
  }
  function contract(action,show) {
    const {day,count,state}=today(), pay=count*price;
    if (state==="done") return "Entrega concluída · "+pay+" CR recebidos. Nova missão à meia-noite.";
    const offer=state==="offer";
    action(offer?"Aceitar missão":"Entregar carga · "+pay+" CR",()=>{
      const current=today();
      if (current.day!==day || current.state!==state) return show();
      if (offer) current.state="active";
      else {
        if (stock()<count) return show();
        current.state="done";
        remove(count);
        station.reward(pay);
        levels.gain(company==="Vesta"?2:1,60);
      }
      save();
      show();
    }, !offer && stock()<count);
    return (offer?"Trabalho diário":"Missão aceita")+" · "+request(count)+" até meia-noite. Pagamento de "+pay+" CR. No porão "+stock()+"/"+count+".";
  }
  function track() {
    if (!nickname || flight!=="free") return;
    const now=Date.now();
    if (now<nextCheck && lastStock===stock()) return;
    const {state,count}=today();
    nextCheck=now+3000;
    lastStock=stock();
    hint.hidden=state!=="active";
    if (!hint.hidden) {
      hint.textContent=company+" · "+item+" "+Math.min(count,lastStock)+"/"+count+(lastStock>=count?" · Entregar no quadro":" · "+count*price+" CR");
    }
  }
  return {contract,track};
}
