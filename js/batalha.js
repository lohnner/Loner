// Simulação compartilhada pelo modo solo e pelo servidor da sala.
function createBattle() {
  const base={x:5000,y:-9520};
  const cooldown=3, reach=1100;
  const damageRange={min:2,max:6};
  const blastDuration=1.4;
  const pilots=new Map(),shots=[],bursts=[],impacts=[],discharges=[],wrecks=[];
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
  // 0–3 são piratas. Os alvos de PvP começam em 4.
  const teams=new Map();
  function hostile(p,q){
    return p && q && p!==q && q.active && q.hull.hp && clock-q.updated<.45 &&
      (!teams.get(p.id) || teams.get(p.id)!==teams.get(q.id));
  }
  function aim(p,i){
    if(i<4)return i===3?p.guard:pirates[i];
    const q=pilots.get(i-3);
    if(hostile(p,q))return {i,x:q.x,y:q.y,hp:q.hull.hp};
  }
  function input(id,data){
    const [x,y,a,,,stamp,active,selected,quest]=data;
    let p=pilots.get(id);
    if(!p){
      p={id,x,y,vx:0,vy:0,kills:0,baseKills:0,cool:0,burstDelay:0,stamp,losses:0,hulls:[]};
      pilots.set(id,p);
    }
    // Loner, Garra própria, Vesta, Rota Sul, Garra emprestada e Sentinela.
    p.hullId=[1,2,3,4,5,6].includes(data[9])?data[9]:0;
    const maxHp=p.hullId===6?1000:22;
    p.hull=p.hulls[p.hullId]??={hp:maxHp,maxHp,hit:-Infinity,repairTime:null};
    const dt=(stamp-p.stamp)/1000;
    if(dt>0){
      const limit=p.hullId===6?1440:p.hullId===3?620:540;
      p.vx=clamp((x-p.x)/dt,-limit,limit);
      p.vy=clamp((y-p.y)/dt,-limit,limit);
    }
    Object.assign(p,{x,y,a,stamp,active:!!active,quest:!!quest,updated:clock});
    if(!active) p.vx=p.vy=0;
    p.selected=selected;
    // A emboscada pertence à missão individual, separada da órbita da base.
    const [gx,gy]=data.length>=12?data.slice(10):[];
    const requestBurst=data.length===11 || data.length===13 ? data[data.length-1] : 0;
    if(!Number.isFinite(gx) || !Number.isFinite(gy))p.guard=null;
    else if(p.guard?.center.x!==gx || p.guard.center.y!==gy){
      p.guard={...fighter(3),center:{x:gx,y:gy},x:gx+230,y:gy,a:Math.PI};
    }
    const target=aim(p,selected);
    if(requestBurst===1 && p.active && (p.hullId===5 || p.hullId===6) && p.hull.hp && p.burstDelay<=0 && target?.hp && range(p,target)<=reach){
      if(p.hullId===6){
        p.burstDelay=1;
        shoot(p,target,2600,p.id,false,true);
        return;
      }
      p.burstDelay=60;
      p.volley={target,left:3,wait:0};
    }
  }
  function shoot(origin,target,speed,owner,rapid=false,cannon=false){
    const a=Math.atan2(target.x-origin.x,origin.y-target.y);
    const dx=Math.sin(a),dy=-Math.cos(a),r=origin.hullId===6?Math.min(210,range(origin,target)*.7):owner?60:43;
    shots.push({id:++serial,x:origin.x+dx*r,y:origin.y+dy*r,
      vx:dx*speed,vy:dy*speed,owner,life:2.6,speed,target:owner?target.i:target.id,
      personal:origin.center?target.id:target.center?owner:0,rapid,cannon,titan:origin.hullId===6});
    // O disparo pode atingir o alvo antes do próximo envio da sala.
    discharges.push({id:serial,cannon,x:origin.x,y:origin.y,owner,time:clock,personal:shots[shots.length-1].personal});
    if(!rapid && !cannon)origin.cool=cooldown;
  }
  function steer(b,targets,dt){
    if(!b.hp){
      if(b.center)return;
      b.respawn-=dt;
      if(b.respawn<=0) Object.assign(b,fighter(b.i));
      return;
    }
    b.cool-=dt;
    b.flash=Math.max(0,b.flash-dt);
    // Cada caça detecta por conta própria e só persegue dentro do setor.
    const center=b.center || base;
    const target=targets.filter(p=>{
      const detection=p.id===b.enemy ? 1200 : p.selected===b.i ? reach : 780;
      return p.hull.hp>0 && range(p,center)<2400 && range(p,b)<=detection;
    })
      .sort((p,q)=>range(p,b)-range(q,b))[0];
    b.enemy=target?.id ?? null;
    const orbit=b.center?clock*.5:patrolAngle(b.i)+0.17;
    const radius=b.center?230:patrolRadius;
    let dx=center.x+radius*Math.cos(orbit)-b.x;
    let dy=center.y+radius*Math.sin(orbit)-b.y;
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
    while(wrecks.length && wrecks[0].expires<=clock)wrecks.shift();
    while(discharges.length && clock-discharges[0].time>0.25) discharges.shift();
    const live=[];
    for(const p of pilots.values()){
      advanceRepairs(p,dt);
      p.cool-=dt;
      p.burstDelay=Math.max(0,p.burstDelay-dt);
      if(p.active && p.hull.hp && clock-p.updated<0.45) live.push(p);
    }
    for(const p of live){
      const target=aim(p,p.selected);
      const volley=p.volley;
      if(volley){
        if(volley.target.i>=4)volley.target=aim(p,volley.target.i);
        if(!volley.target?.hp || p.hullId!==5 || (volley.target.center && volley.target!==p.guard))p.volley=null;
        else if((volley.wait-=dt)<=0){
          shoot(p,volley.target,1300,p.id,true);
          volley.wait+=.18;
          if(--volley.left===0)p.volley=null;
        }
      }
      if(target?.hp && range(p,target)<=reach && p.cool<=1e-8) shoot(p,target,1150,p.id);
      if(p.guard)steer(p.guard,[p],dt);
    }
    for(const b of pirates) steer(b,live,dt);
    for(let i=shots.length-1;i>=0;i--){
      const s=shots[i];
      const pvp=s.owner && s.target>=4;
      const hit=pvp ? pilots.get(s.target-3) : s.owner ? (s.target===3?pilots.get(s.owner)?.guard:pirates[s.target]) : live.find(p=>p.id===s.target);
      if(pvp && !hostile(pilots.get(s.owner),hit)){shots.splice(i,1);continue}
      const hull=s.owner && !pvp?hit:hit?.hull;
      if(!hull?.hp){shots.splice(i,1);continue}
      const d=Math.max(1,range(hit,s));
      s.vx=(hit.x-s.x)*s.speed/d;s.vy=(hit.y-s.y)*s.speed/d;
      s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;
      const impact=d<=s.speed*dt+(s.owner?43:48);
      if(impact){
        const {min,max}=s.cannon?{min:100,max:100}:s.rapid?{min:1,max:2}:s.titan?{min:1,max:3}:damageRange;
        const damage=Math.min(hull.hp,s.owner ? min+Math.floor(Math.random()*(max-min+1)) : 1+Math.floor(Math.random()*3));
        hull.hp-=damage;
        const pilot=s.owner || s.target;
        const lane=impacts.filter(e=>e.pilot===pilot && e.owner===s.owner).length;
        impacts.push({pilot,owner:s.owner,target:s.target,damage,x:hit.x,y:hit.y,age:0,lane});
        if(!hull.hp)bursts.push({id:++serial,x:hit.x,y:hit.y,age:0,pilot:s.owner && !pvp?0:hit.id});
        if(pvp)impacts.push({pilot:hit.id,owner:0,target:hit.id,damage,x:hit.x,y:hit.y,age:0,lane});
        if(s.owner && !pvp){
          hit.flash=0.1;
          if(!hit.hp){
            hit.respawn=50;
            if(!hit.center && pilots.has(s.owner))pilots.get(s.owner).baseKills++;
            wrecks.push({deadline:Date.now()+45000,expires:clock+45,id:++serial,x:hit.x,y:hit.y,a:hit.a,metal:40+Math.floor(Math.random()*71),cargo:Math.random()<.25});
            if(!hit.center)for(const p of pilots.values()){
              if(p.quest && (p.id===s.owner || (live.includes(p) && range(p,hit)<1750)))
                p.kills=Math.min(3,p.kills+1);
            }
          }
        }else{
          hull.hit=clock;
          if(!hull.hp) {hit.losses++;hull.repairTime=null}
        }
      }
      if(impact || s.life<=0) shots.splice(i,1);
    }
    for(let i=bursts.length-1;i>=0;i--) if((bursts[i].age+=dt)>blastDuration) bursts.splice(i,1);
    for(let i=impacts.length-1;i>=0;i--) if((impacts[i].age+=dt)>1.15) impacts.splice(i,1);
  }
  function tick(dt){
    while(wrecks.length && wrecks[0].deadline<=Date.now())wrecks.shift();
    while(dt>0){const h=Math.min(dt,1/60);step(h);dt-=h}
  }
  function snapshot(id){
    const p=pilots.get(id);
    if(!p) return null;
    const close=range(p,base)<3200;
    const {hp,repairTime,hit}=p.hull;
    return {hullId:p.hullId,hp,shotDelay:Math.max(0,p.cool),burstDelay:p.burstDelay,repairTime,kills:p.kills,losses:p.losses,hit:clock-hit<0.2 && hp<p.hull.maxHp,
      baseKills:p.baseKills,pirates:[...(close?pirates:[]),...(p.guard?[p.guard]:[])],bursts:bursts.filter(b=>range(b,p)<2200),
      opponents:[...pilots.values()].filter(q=>hostile(p,q) && range(p,q)<2300).map(q=>aim(p,q.id+3)),
      wrecks:wrecks.filter(w=>range(w,p)<2300).map(w=>({...w,remaining:w.expires-clock})),
      impacts:impacts.filter(e=>e.pilot===id),
      discharges:discharges.filter(s=>(!s.personal || s.personal===id) && range(s,p)<1500),
      shots:shots.filter(s=>(!s.personal || s.personal===id) && range(s,p)<1800)};
  }
  function repair(id,emergency=false){
    const p=pilots.get(id)?.hull;
    if(!p || p.repairTime!=null || p.hp>=p.maxHp || (p.hp===0)!==emergency) return false;
    if(emergency){
      p.hp=p.maxHp;
      p.hit=-Infinity;
      return true;
    }
    p.repairTime=0;
    return true;
  }
  function advanceRepairs(p,dt){
    for(const hull of p.hulls){
      if(hull?.repairTime==null)continue;
      const before=Math.floor(hull.repairTime+1e-8);
      hull.repairTime=Math.min(8,hull.repairTime+dt);
      const after=Math.floor(hull.repairTime+1e-8);
      hull.hp=Math.min(hull.maxHp,hull.hp+after-before);
      if(after===8)hull.repairTime=null;
    }
  }
  return {base,patrolRadius,reach,damageRange,blastDuration,input,tick,snapshot,repair,
    tickRepair(id,dt){
      const p=pilots.get(id);
      if(p)advanceRepairs(p,dt);
    },
    hp:id=>pilots.get(id)?.hull.hp,
    repairTime:id=>pilots.get(id)?.hull.repairTime??null,team:(id,group)=>teams.set(id,group),remove:id=>{teams.delete(id);pilots.delete(id)}};
}
if(typeof module!=="undefined") module.exports=createBattle;
