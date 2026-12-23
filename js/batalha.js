// Simulação compartilhada pelo modo solo e pelo servidor da sala.
function createBattle() {
  const base={x:5000,y:-9520};
  const cooldown=3, reach=1100;
  const damageRange={min:2,max:6};
  const pilots=new Map(),shots=[],bursts=[],impacts=[],discharges=[];
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const turn=a=>Math.atan2(Math.sin(a),Math.cos(a));
  let clock=0,serial=0;
  const patrolRadius=1150, spacing=740;
  const patrolAngle=i=>Math.PI/2+i*Math.PI*2/3+clock*0.1;
  function fighter(i){
    let a=patrolAngle(i);
    if(clock>0){
      // Reaparecer num trecho livre da órbita.
      for(let n=0;n<12;n++,a+=Math.PI/6){
        const point={x:base.x+patrolRadius*Math.cos(a),y:base.y+patrolRadius*Math.sin(a)};
        if(pirates.every(p=>!p.hp || range(p,point)>=spacing)) break;
      }
    }
    return {i,x:base.x+patrolRadius*Math.cos(a),y:base.y+patrolRadius*Math.sin(a),a:a+Math.PI,
      vx:0,vy:0,leaving:false,enemy:null,hp:12,cool:1+i*0.45,flash:0};
  }
  const pirates=[0,1,2].map(fighter);
  function input(id,data){
    const [x,y,a,,,stamp,active,selected,quest]=data;
    let p=pilots.get(id);
    if(!p){
      p={id,x,y,vx:0,vy:0,hp:22,kills:0,cool:0,hit:0,stamp,losses:0};
      pilots.set(id,p);
    }
    const dt=(stamp-p.stamp)/1000;
    if(dt>0){
      p.vx=clamp((x-p.x)/dt,-420,420);
      p.vy=clamp((y-p.y)/dt,-420,420);
    }
    Object.assign(p,{x,y,a,stamp,active:!!active,quest:!!quest,updated:clock});
    if(!active) p.vx=p.vy=0;
    p.selected=selected;
  }
  function shoot(origin,target,speed,owner){
    const a=Math.atan2(target.x-origin.x,origin.y-target.y);
    const dx=Math.sin(a),dy=-Math.cos(a),r=owner?60:43;
    shots.push({id:++serial,x:origin.x+dx*r,y:origin.y+dy*r,
      vx:dx*speed,vy:dy*speed,owner,life:2.6,speed,target:owner?target.i:target.id});
    // O disparo pode atingir o alvo antes do próximo envio da sala.
    discharges.push({id:serial,x:origin.x,y:origin.y,owner,time:clock});
    origin.cool=cooldown;
  }
  function steer(b,targets,dt){
    if(!b.hp){
      b.respawn-=dt;
      if(b.respawn<=0) Object.assign(b,fighter(b.i));
      return;
    }
    b.cool-=dt;
    b.flash=Math.max(0,b.flash-dt);
    // Cada caça detecta por conta própria e só persegue dentro do setor.
    const target=targets.filter(p=>{
      const detection=p.id===b.enemy ? 1200 : p.selected===b.i ? reach : 780;
      return p.hp>0 && range(p,base)<2400 && range(p,b)<=detection;
    })
      .sort((p,q)=>range(p,b)-range(q,b))[0];
    b.enemy=target?.id ?? null;
    const orbit=patrolAngle(b.i)+0.17;
    let dx=base.x+patrolRadius*Math.cos(orbit)-b.x;
    let dy=base.y+patrolRadius*Math.sin(orbit)-b.y;
    let bearing=Math.atan2(dx,-dy);
    let speed=clamp(Math.hypot(dx,dy)*0.59,95,190);
    if(target){
      const dist=range(b,target);
      const lead=Math.min(0.7,dist/740)*0.76;
      const aim=Math.atan2(target.x+target.vx*lead-b.x,b.y-target.y-target.vy*lead);
      // Depois da passagem, abrir uma curva e ganhar distância para novo ataque.
      if(dist<=reach && b.cool<=1e-8) shoot(b,target,900,0);
      if(dist<290+35*b.i) b.leaving=true;
      if(dist>610+45*b.i) b.leaving=false;
      if(b.leaving){
        bearing=aim+(b.i===1?-1:1)*2.58;
        speed=205;
      }else{
        bearing=aim;
        speed=dist>680?200:140;

      }
    }else b.leaving=false;

    // Antecipar cruzamentos e desviar o nariz, sem aplicar impulso lateral.
    dx=Math.sin(bearing);dy=-Math.cos(bearing);
    for(const other of pirates){
      if(other===b || !other.hp) continue;
      const rx=b.x-other.x,ry=b.y-other.y;
      const d=Math.max(1,Math.hypot(rx,ry));
      const closing=Math.max(0,(rx*(other.vx-b.vx)+ry*(other.vy-b.vy))/d);
      const push=clamp((spacing-d+closing*0.32)/135,0,3);
      dx+=rx/d*push;dy+=ry/d*push;
    }
    const delta=turn(Math.atan2(dx,-dy)-b.a);
    b.a+=clamp(delta,-2.65*dt,2.65*dt);
    const forward=speed*(1-0.52*Math.min(1,Math.abs(delta)));
    b.vx=Math.sin(b.a)*forward;
    b.vy=-Math.cos(b.a)*forward;
    b.x+=b.vx*dt;b.y+=b.vy*dt;
  }
  function step(dt){
    clock+=dt;
    while(discharges.length && clock-discharges[0].time>0.25) discharges.shift();
    const live=[];
    for(const p of pilots.values()){
      advanceRepair(p,dt);
      p.cool-=dt;
      if(p.active && p.hp && clock-p.updated<0.45) live.push(p);
    }
    for(const p of live){
      const target=pirates[p.selected];
      if(target?.hp && range(p,target)<=reach && p.cool<=1e-8) shoot(p,target,1150,p.id);
    }
    for(const b of pirates) steer(b,live,dt);
    for(let i=shots.length-1;i>=0;i--){
      const s=shots[i];
      const hit=s.owner ? pirates[s.target] : live.find(p=>p.id===s.target);
      if(!hit?.hp){shots.splice(i,1);continue}
      const d=Math.max(1,range(hit,s));
      s.vx=(hit.x-s.x)*s.speed/d;s.vy=(hit.y-s.y)*s.speed/d;
      s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;
      const impact=d<=s.speed*dt+(s.owner?43:48);
      if(impact){
        const {min,max}=damageRange;
        const damage=Math.min(hit.hp,s.owner ? min+Math.floor(Math.random()*(max-min+1)) : 1+Math.floor(Math.random()*3));
        hit.hp-=damage;
        const pilot=s.owner || s.target;
        const lane=impacts.filter(e=>e.pilot===pilot && e.owner===s.owner).length;
        impacts.push({pilot,owner:s.owner,target:s.target,damage,x:hit.x,y:hit.y,age:0,lane});
        if(s.owner){
          hit.flash=0.1;
          if(!hit.hp){
            hit.respawn=50;
            bursts.push({x:hit.x,y:hit.y,age:0});
            for(const p of pilots.values()){
              if(p.quest && (p.id===s.owner || (live.includes(p) && range(p,hit)<1750)))
                p.kills=Math.min(3,p.kills+1);
            }
          }
        }else{
          hit.hit=clock;
          if(!hit.hp) {hit.losses++;hit.repairTime=null}
        }
      }
      if(impact || s.life<=0) shots.splice(i,1);
    }
    for(let i=bursts.length-1;i>=0;i--) if((bursts[i].age+=dt)>0.65) bursts.splice(i,1);
    for(let i=impacts.length-1;i>=0;i--) if((impacts[i].age+=dt)>1.15) impacts.splice(i,1);
  }
  function tick(dt){
    while(dt>0){const h=Math.min(dt,1/60);step(h);dt-=h}
  }
  function snapshot(id){
    const p=pilots.get(id);
    if(!p) return null;
    const close=range(p,base)<3200;
    return {hp:p.hp,shotDelay:Math.max(0,p.cool),repairTime:p.repairTime??null,kills:p.kills,losses:p.losses,hit:clock-p.hit<0.2 && p.hp<22,
      pirates:close?pirates:[],bursts:close?bursts:[],
      impacts:impacts.filter(e=>e.pilot===id),
      discharges:discharges.filter(s=>range(s,p)<1500),
      shots:shots.filter(s=>range(s,p)<1800)};
  }
  function repair(id,emergency=false){
    const p=pilots.get(id);
    if(!p || p.repairTime!=null || p.hp>=22 || (p.hp===0)!==emergency) return false;
    p.repairTime=0;
    return true;
  }
  function advanceRepair(p,dt){
    if(p?.repairTime==null) return;
    const before=Math.floor(p.repairTime+1e-8);
    p.repairTime=Math.min(8,p.repairTime+dt);
    const after=Math.floor(p.repairTime+1e-8);
    p.hp=Math.min(22,p.hp+after-before);
    if(after===8) p.repairTime=null;
  }
  return {base,patrolRadius,reach,damageRange,input,tick,snapshot,repair,
    tickRepair:(id,dt)=>advanceRepair(pilots.get(id),dt),
    repairTime:id=>pilots.get(id)?.repairTime??null,remove:id=>pilots.delete(id)};
}
if(typeof module!=="undefined") module.exports=createBattle;
