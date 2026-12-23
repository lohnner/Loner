// Simulação compartilhada pelo modo solo e pelo servidor da sala.
function createBattle() {
  const base={x:5000,y:-9520};
  const cooldown=2, reach=1100;
  const pilots=new Map(),shots=[],bursts=[];
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const turn=a=>Math.atan2(Math.sin(a),Math.cos(a));
  let clock=0,serial=0;
  const patrolRadius=560, spacing=460;
  function fighter(i){
    let a=i*Math.PI*2/3+clock*0.22;
    if(clock>0){
      // Reaparecer num trecho livre da órbita.
      for(let n=0;n<12;n++,a+=Math.PI/6){
        const point={x:base.x+patrolRadius*Math.cos(a),y:base.y+patrolRadius*Math.sin(a)};
        if(pirates.every(p=>!p.hp || range(p,point)>=spacing)) break;
      }
    }
    return {i,x:base.x+patrolRadius*Math.cos(a),y:base.y+patrolRadius*Math.sin(a),a:a+Math.PI,
      vx:0,vy:0,leaving:false,hp:12,cool:1+i*0.45,flash:0};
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
    const target=targets.filter(p=>range(p,base)<1270 && p.hp>0)
      .sort((p,q)=>range(p,b)-range(q,b))[0];
    const phase=clock*0.22+b.i*Math.PI*2/3;
    const orbit=phase+0.38;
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
    const live=[];
    for(const p of pilots.values()){
      p.cool-=dt;
      if(!p.hp && clock-p.hit>2 && range(p,base)>2000) p.hp=22;
      if(p.hp && clock-p.hit>6 && range(p,base)>1600) p.hp=Math.min(22,p.hp+dt*2);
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
        if(s.owner){
          hit.hp=Math.max(0,hit.hp-(2+Math.floor(Math.random()*5)));hit.flash=0.1;
          if(!hit.hp){
            hit.respawn=50;
            bursts.push({x:hit.x,y:hit.y,age:0});
            for(const p of pilots.values()){
              if(p.quest && (p.id===s.owner || (live.includes(p) && range(p,base)<1750)))
                p.kills=Math.min(3,p.kills+1);
            }
          }
        }else{
          hit.hp=Math.max(0,hit.hp-(1+Math.floor(Math.random()*3)));hit.hit=clock;
          if(!hit.hp) hit.losses++;
        }
      }
      if(impact || s.life<=0) shots.splice(i,1);
    }
    for(let i=bursts.length-1;i>=0;i--) if((bursts[i].age+=dt)>0.65) bursts.splice(i,1);
  }
  function tick(dt){
    while(dt>0){const h=Math.min(dt,1/60);step(h);dt-=h}
  }
  function snapshot(id){
    const p=pilots.get(id);
    if(!p) return null;
    const close=range(p,base)<3200;
    return {hp:p.hp,kills:p.kills,losses:p.losses,hit:clock-p.hit<0.2 && p.hp<22,
      pirates:close?pirates:[],bursts:close?bursts:[],
      shots:shots.filter(s=>range(s,p)<1800)};
  }
  return {base,reach,input,tick,snapshot,remove:id=>pilots.delete(id)};
}
if(typeof module!=="undefined") module.exports=createBattle;
