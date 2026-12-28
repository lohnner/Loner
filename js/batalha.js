// Os núcleos dos setores formam um diagrama de Voronoi. Ordenando-os de
// sul para norte, uma rota para norte nunca cruza para um nível menor.
function createGalaxy(){
  const expansion=1.5;
  const left=-74000*expansion,right=74000*expansion,top=-96000*expansion,bottom=12000*expansion;
  const regions=[
    ["Oris",0,0],["Cais de Íon",-52,-4],["Miragem",51,-7],
    ["Véu Azul",18,-23],["Nereida",-24,-26],["Fenda",-63,-32],
    ["Farol",62,-37],["Eco",-5,-44],["Tormenta",34,-52],
    ["Nêmesis",-42,-58],["Abismo",-63,-72],["Coroa",1,-73],
    ["Ruína",62,-78],["Eclipse",-31,-86],["Zênite",26,-88]
  ].map(([name,x,y],i)=>({name,x:x*1000*expansion,y:y*1000*expansion,level:i+1,maxHp:12+2*i,
    minDamage:1+Math.floor(i/4),maxDamage:3+Math.floor(i/3)}));
  function at(x,y){
    let best,distance=Infinity;
    for(const r of regions){
      const d=(r.x-x)**2+(r.y-y)**2;
      if(d<distance){best=r;distance=d}
    }
    return best;
  }
  return {left,right,top,bottom,regions,at,expansion};
}

// Simulação compartilhada pelo modo solo e pelo servidor da sala.
const factoryParts=["hullE","pulseE","burstE","driveE"];
const orixParts={
  pulse10:{name:"Pulso L10",price:100,min:3,max:10},
  hull30:{name:"Bastião E30",price:60,hp:30}
};
const hullLimit=id=>id==="hull30"?orixParts.hull30.hp:id==="hullE"?28:22;
const damageRange={min:2,max:6};
const laserStats=(parts,hullId)=>hullId!==0?damageRange:parts.includes("pulse10")?orixParts.pulse10:
  parts.includes("pulseE")?damageRange:null;
const fitsSocket=(index,id)=>factoryParts[index]===id || (index===0 && id==="hull30") ||
  ([1,2].includes(index) && ["pulseE","pulse10","burstE"].includes(id));
function createBattle(storage=null) {
  const galaxy=createGalaxy();
  // Posições sorteadas uma única vez em Oris e compartilhadas por todas as salas.
  const bases=[[5000,-9520],[-34807,11156],[34673,13602],[-21907,-8701],[14615,13368],[-15991,9998]].map(([x,y],index)=>({x,y,number:index+1}));
  const base=bases[0];
  const rollTime=2,rollCooldown=20;
  const cooldown=3, reach=1100;
  const blastDuration=1.4;
  const pilots=new Map(),shots=[],bursts=[],impacts=[],discharges=[],wrecks=[];
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const turn=a=>Math.atan2(Math.sin(a),Math.cos(a));
  let clock=0,serial=0;
  const zones=galaxy.regions.slice(0,5).map(({x,y},index)=>({x,y,radius:index===0?2100:1700}));
  const safeZone=zones[0];
  // Silhuetas de 32 × 32, amostradas no canal alfa dos cinco cascos.
  const masks=[
    "000180000003c0000003c000030ff0c00f8ff1f01fdffbf83fdffbfc7fdffbfe7feff7fe7ffffffe7ffffffe7ffffffe7fcff3fe7fcff3fe7fcff3fe7feff7feffffffff7ffffffeffffffffffcff3ffffcff3ff7fdffbfe7fdffbfe7ffffffe7ffffffe7ffffffe7ffffffe7ffffffe3ffffffc1ffffff807fffde000018000", // nave-mae-hangares
    "000180000003c0000003c0000007e000000ff000001ff800003ffc00007ffe00007ffe0001ffff8003ffffc00ffffff01ffffff81ffffff83ffffffc7ffffffe7ffffffeffffffffffffffffffffffffffffffffffffffffffffffff7ffffffe3ffffffc3ffffffc1ffffff80ffffff007ffffe003ffffc001ffff8000e18700", // forja
    "00018000000bc000000bd000003ffc0007ffffe007ffffe03ffffffc3ffffffeffffffffffffffffffffffff7ffffffe7ffffffe7ffffffe7ffffffeffffffffffffffffffffffff7ffffffe7ffffffe7ffffffe7ffffffeffffffffffffffffffffffff7ffffffe3ffffffc0ffffff00ffffff007ffffe001f7ef8000e18700", // transporte
    "000180000003e0000007e000000ff000001ff800003ffc00007ffe0000ffff0001ffff8003ffffc007ffffe03ffffffc3ffffffc7ffffffeffffffffffffffff7ffffffe7ffffffe7ffffffeffffffffffffffff7ffffffe3ffffffc1ffffff80ffffff007ffffe003ffffc001ffff8001ffff8000ffff00003ffc0000199800", // policia
    "0019d800003ffc00033ffcc01ffffff83ffffffc7ffffffedffffffbffffffff3ffffffc3ffffffc7ffffffe7ffffffe7ffffffe7ffffffeffffffffffffffff7ffffffe7ffffffeffffffffffffffffffffffff7ffffffe7ffffffe7ffffffeffffffffffffffff7ffffffe7ffffffe3ffffffc1ffffff80ffffff006666660", // raspagem
  ].map(mask=>mask.match(/.{8}/g).map(bits=>parseInt(bits,16)));
  function overStation(x,y){
    return zones.some((station,i)=>{
      const size=i===0?2960:2180;
      const col=Math.floor(16+32*(x-station.x)/size);
      const row=Math.floor(16+32*(y-station.y)/size);
      return col>=0 && col<32 && row>=0 && row<32 && !!(masks[i][row] & (1<<col));
    });
  }
  const protectedAt=(x,y)=>zones.some(z=>Math.hypot(x-z.x,y-z.y)<=z.radius);
  const patrolRadius=1150, tau=Math.PI*2;
  // O primeiro guarda mantém o alvo 0. Os demais usam a faixa de NPCs.
  const roamerStart=1000000;
  const isPilot=i=>i>=4 && i<roamerStart;
  const pirates=new Map(), sectors=new Map();
  const seed=Math.random()*tau;
  let nextPatrol=roamerStart,scanAt=0;
  function fighter(i,center,radius,phase){
    const a=phase+clock*110/radius;
    const {level,maxHp:baseHp,minDamage,maxDamage}=galaxy.at(center.x,center.y);
    const maxHp=baseHp+(center.viper?4:0);
    return {i,center,radius,phase,burstReady:0,remaining:0,x:center.x+radius*Math.cos(a),y:center.y+radius*Math.sin(a),
      a:a+Math.PI,vx:0,vy:0,leaving:false,enemy:null,level,maxHp,minDamage,maxDamage,hp:maxHp,cool:1,flash:0};
  }
  for(const center of bases){
    for(let j=0;j<3;j++){
      const id=pirates.size?nextPatrol++:0;
      const phase=Math.PI/2+tau*j/3+(center.number-1)*1.73;
      pirates.set(id,fighter(id,center,patrolRadius,phase));
    }
  }

  // Uma Víbora em Oris e nove em setores distintos até encerrar a partida.
  const candidates=galaxy.regions.slice(1);
  for(let j=0;j<10;j++){
    const region=j===0?galaxy.regions[0]:candidates.splice(Math.floor(Math.random()*candidates.length),1)[0];
    const start=Math.random()*tau;
    for(let k=0;k<64;k++){
      const angle=start+k*2.4,d=j===0?13000+Math.random()*3000:5000+Math.random()*5500;
      const center={viper:true,x:region.x+d*Math.cos(angle),y:region.y+d*Math.sin(angle)};
      if(galaxy.at(center.x,center.y)!==region || bases.some(site=>range(center,site)<5300))continue;
      if(center.x<galaxy.left+1800 || center.x>galaxy.right-1800 ||
         center.y<galaxy.top+1800 || center.y>galaxy.bottom-1800)continue;
      const id=nextPatrol++;
      pirates.set(id,fighter(id,center,620,Math.random()*tau));
      break;
    }
  }

  // Um caça por setor. Ative apenas os setores perto de pilotos, inclusive em viagens longas.
  function updatePatrols(live){
    populate(live,true);
    populate(live,false);
    for(const [key,b] of sectors){
      if(!b.hp || [...pilots.values()].some(p=>range(p,b.center)<5500))continue;
      sectors.delete(key);pirates.delete(b.i);
    }
  }
  function populate(live,oris){
    const first=9200,step=oris?2900:5600;
    for(const p of live){
      const d=range(p,safeZone);
      if(d<first-4600 || (oris && d>39000*galaxy.expansion))continue;
      const angle=Math.atan2(p.y-safeZone.y,p.x-safeZone.x);
      const ring=Math.round((d-first)/step);
      for(let k=Math.max(0,ring-1);k<=ring+1;k++){
        const radius=first+k*step,count=Math.floor(tau*radius/(oris?2800:5800));
        const offset=seed+k*2.4;
        const slot=Math.round((angle-offset)*count/tau);
        for(let j=slot-1;j<=slot+1;j++){
          const index=(j%count+count)%count,key=(oris?"oris:":"outer:")+k+":"+index;
          if(sectors.has(key))continue;
          const a=offset+index*tau/count;
          const center={x:safeZone.x+radius*Math.cos(a),y:safeZone.y+radius*Math.sin(a)};
          if(range(center,p)>4600 || bases.some(site=>range(center,site)<5300))continue;
          if((galaxy.at(center.x,center.y).level===1)!==oris)continue;
          center.x+=Math.random()*600-300;
          center.y+=Math.random()*600-300;
          if(center.x<galaxy.left+1500 || center.x>galaxy.right-1500 ||
             center.y<galaxy.top+1500 || center.y>galaxy.bottom-1500)continue;
          if(zones.some(z=>range(center,z)<z.radius+1550))continue;
          if([...pirates.values()].some(b=>range(center,b.center)<(oris?2200:2900)))continue;
          const b=fighter(nextPatrol++,center,480+Math.random()*280,Math.random()*tau);
          pirates.set(b.i,b);
          sectors.set(key,b);
        }
      }
    }
  }
  const teams=new Map();
  function hostile(p,q){
    return p && q && p!==q && !protectedAt(p.x,p.y) && !protectedAt(q.x,q.y) && q.active && q.hull.hp && clock-q.updated<.45 &&
      (!teams.get(p.id) || teams.get(p.id)!==teams.get(q.id));
  }
  function aim(p,i){
    if(!isPilot(i))return pirates.get(i);
    const q=pilots.get(i-3);
    if(hostile(p,q))return {i,x:q.x,y:q.y,hp:q.hull.hp};
  }
  const burstCooldown=hull=>hull===0?20:60;
  const burstDelay=p=>Math.max(0,(p.hull.burstReady||0)-clock);
  const burstKey=hull=>hull===0?"E":hull===5?"1":null;
  function input(id,data){
    const [x,y,a,,,stamp,active,selected]=data;
    let p=pilots.get(id);
    if(!p){
      p={id,x,y,vx:0,vy:0,baseKills:0,cool:0,rollReady:0,rollEnd:0,stamp,losses:0,spills:0,hold:0,chest:0,balance:0,kits:0,crates:0,opening:0,hulls:[],parts:factoryParts.slice(),spares:[]};
      pilots.set(id,p);
    }
    // Loner, Garra própria, Vesta, Rota Sul, Garra emprestada e Sentinela.
    p.hullId=[1,2,3,4,5].includes(data[9])?data[9]:0;
    const maxHp=p.hullId===0?hullLimit(p.parts[0]):22;
    p.hull=p.hulls[p.hullId]??={hp:maxHp,maxHp,hit:-Infinity};
    const dt=(stamp-p.stamp)/1000;
    if(dt>0){
      const limit=p.hullId===3?620:540;
      p.vx=clamp((x-p.x)/dt,-limit,limit);
      p.vy=clamp((y-p.y)/dt,-limit,limit);
    }
    Object.assign(p,{x,y,a,stamp,docked:!!data[4],active:!!active,updated:clock});
    if(!active) p.vx=p.vy=0;
    // O modo 0 identifica clientes antigos que não enviam o modo de voo.
    const travel=data[8]===1;
    if(travel)p.volley=null;
    p.selected=travel?-1:selected;
    if(data[10]===2 && p.active && !data[4] && p.hull.hp && clock+1e-8>=p.rollReady){
      p.rollEnd=clock+rollTime;
      p.rollReady=clock+rollCooldown;
    }
    const requestBurst=data.length===11 ? data[10] : 0;
    const target=aim(p,p.selected);
    if(requestBurst===1 && (p.hullId!==0 || p.parts.includes("burstE")) && p.active && burstKey(p.hullId) && p.hull.hp && burstDelay(p)<=1e-8 && target?.hp && range(p,target)<=reach){
      p.hull.burstReady=clock+burstCooldown(p.hullId);
      p.volley={target,hull:p.hullId,left:3,wait:0};
    }
  }
  function shoot(origin,target,speed,owner,rapid=false,laser=null){
    const a=Math.atan2(target.x-origin.x,origin.y-target.y);
    const dx=Math.sin(a),dy=-Math.cos(a),r=owner?60:43;
    // Mesmo à queima-roupa, há tempo para reagir ao disparo.
    const wait=Math.max(0,.55-(range(origin,target)-r-48)/speed);
    shots.push({wait,minDamage:laser?.min??origin.minDamage,maxDamage:laser?.max??origin.maxDamage,id:++serial,x:origin.x+dx*r,y:origin.y+dy*r,
      vx:dx*speed,vy:dy*speed,owner,life:2.6,speed,target:owner?target.i:target.id,
      rapid});
    // O disparo pode atingir o alvo antes do próximo envio da sala.
    discharges.push({id:serial,x:origin.x,y:origin.y,owner,time:clock});
    if(!rapid)origin.cool=cooldown;
  }
  function steer(b,targets,dt){
    if(!b.hp){
      b.respawn-=dt;
      if(b.respawn<=0) Object.assign(b,fighter(b.i,b.center,b.radius,b.center.number?b.phase:Math.random()*tau));
      return;
    }
    b.cool-=dt;
    b.flash=Math.max(0,b.flash-dt);
    // Cada caça detecta por conta própria e só persegue dentro do setor.
    const {center,radius}=b;
    const target=targets.filter(p=>{
      const detection=p.id===b.enemy ? 1200 : p.selected===b.i ? reach : 780;
      return p.hull.hp>0 && !protectedAt(p.x,p.y) && range(p,center)<(center.number?2400:1750) && range(p,b)<=detection;
    })
      .sort((p,q)=>range(p,b)-range(q,b))[0];
    if(b.enemy!==target?.id)b.remaining=0;
    b.enemy=target?.id ?? null;
    const orbit=b.phase+clock*110/radius+.2;
    let dx=center.x+radius*Math.cos(orbit)-b.x;
    let dy=center.y+radius*Math.sin(orbit)-b.y;
    let bearing=Math.atan2(dx,-dy);
    let speed=clamp(Math.hypot(dx,dy)*0.59,95,190);
    if(target && range(b,center)<(center.number?2100:1250)){
      const dist=range(b,target);
      const lead=Math.min(0.7,dist/740)*0.76;
      const aim=Math.atan2(target.x+target.vx*lead-b.x,b.y-target.y-target.vy*lead);
      // Depois da passagem, abrir uma curva e ganhar distância para novo ataque.
      if(dist<=reach && b.cool<=1e-8){
        if(center.viper && clock>=b.burstReady){
          b.remaining=3;
          b.burstReady=clock+20;
        }
        if(b.remaining){
          shoot(b,target,1050,0,true);
          b.cool=--b.remaining ? .18 : cooldown;
        }else shoot(b,target,900,0);
      }else if(dist>reach)b.remaining=0;
      if(dist<290) b.leaving=true;
      if(dist>610) b.leaving=false;
      if(b.leaving){
        bearing=aim+(b.i%2===1?-1:1)*2.58;
        speed=205;
      }else{
        bearing=aim;
        speed=dist>680?200:140;

      }
    }else {b.leaving=false;b.remaining=0}

    dx=Math.sin(bearing);dy=-Math.cos(bearing);
    const delta=turn(Math.atan2(dx,-dy)-b.a);
    b.a+=clamp(delta,-2.65*dt,2.65*dt);
    const forward=speed*(1-0.52*Math.min(1,Math.abs(delta)));
    b.vx=Math.sin(b.a)*forward;
    b.vy=-Math.cos(b.a)*forward;
    b.x+=b.vx*dt;b.y+=b.vy*dt;
  }
  function drop(hit,credits,player=false,kits=0,crates=0,spares=[]){
    const items=Array.from({length:Math.ceil(credits/100)},(_,i)=>Math.min(100,credits-i*100));
    for(let i=0;i<kits;i++)items.push("repair");
    for(let i=0;i<crates;i++)items.push("crate");
    items.push(...spares);
    wrecks.push({partCount:spares.length,deadline:Date.now()+45000,expires:clock+45,id:++serial,x:hit.x,y:hit.y,a:hit.a,credits,kits,crates,items,player});
  }
  // O servidor retira da pilha uma única vez, mesmo com dois porões abertos.
  const creditCapacity=p=>Math.max(0,(p.hullId===3?15:10)-Math.ceil(p.kits/10)-p.crates-p.spares.length)*100;
  const kitRoom=p=>Math.max(0,((p.hullId===3?15:10)-p.crates-p.spares.length-Math.ceil(p.hold/100))*10-p.kits);
  function fit(id,index,part){
    const p=pilots.get(id);
    if(!p?.hull.hp || p.hullId!==0 || !Number.isInteger(index) || index<0 || index>=4)return false;
    const prev=p.parts[index],pos=p.spares.indexOf(part);
    if(index===0 && p.hull.hp+hullLimit(part)<=p.hull.maxHp)return false;
    if(part===null){
      if(!prev || creditCapacity(p)-p.hold<100)return false;
    }else if(pos<0 || !fitsSocket(index,part))return false;
    if(part!==null)p.spares.splice(pos,1);
    if(prev)p.spares.push(prev);
    p.parts[index]=part;
    if(index===0){
      const max=hullLimit(part);
      p.hull.hp+=max-p.hull.maxHp;
      p.hull.maxHp=max;
    }
    if(!p.parts.includes("burstE"))p.volley=null;
    return true;
  }
  const canLoad=p=>creditCapacity(p)-p.hold>=100 && (p.hullId!==0 || !p.crates);
  const pullRange=520,boxes=[],hourMs=3600000;
  let hour=-1,taken=0;
  function renewBoxes(now){
    // As horas cheias de Brasília (UTC−3) coincidem com os limites de hora UTC.
    const epoch=Math.floor(now/hourMs);
    if(hour===epoch)return;
    hour=epoch;taken=0;
    try{
      const saved=JSON.parse(storage?.getItem("loner.oris.boxes")||"null");
      if(saved?.hour===hour)taken=saved.taken;
    }catch{}
    // O mesmo sorteio por hora evita mudar os locais ao recarregar a página.
    let seed=Math.imul(hour,2654435761)>>>0;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const sites=[];
    while(sites.length<10){
      const b={x:Math.round((random()-.5)*86000),y:Math.round(random()*49000-32000)};
      if(galaxy.at(b.x,b.y).level!==1 || b.y>galaxy.bottom-500 || protectedAt(b.x,b.y) ||
        bases.some(s=>range(s,b)<1000) || sites.some(s=>range(s,b)<3800))continue;
      sites.push(b);
    }
    for(let i=boxes.length-1;i>=0;i--)if(boxes[i].bit)boxes.splice(i,1);
    sites.forEach((b,i)=>{
      const bit=1<<i;
      if(!(taken&bit))boxes.push({...b,bit,id:hour*10+i});
    });
  }
  function pull(id,boxId){
    const p=pilots.get(id),box=boxes.find(b=>b.id===boxId);
    if(!box || box.owner || boxes.some(b=>b.owner===id) || !p?.active || p.docked ||
       !p.hull.hp || range(p,box)>pullRange || !canLoad(p))return false;
    box.owner=id;box.start=clock;
    return true;
  }
  function updateBoxes(){
    const now=Date.now();
    renewBoxes(now);
    for(let i=boxes.length-1;i>=0;i--){
      const b=boxes[i];
      if(b.deadline<=now && !b.owner){boxes.splice(i,1);continue}
      if(!b.owner)continue;
      const p=pilots.get(b.owner);
      if(!p?.hull.hp || p.docked || range(p,b)>pullRange*1.6 || !canLoad(p)){
        delete b.owner;delete b.start;
        continue;
      }
      if(clock-b.start<5-1e-8)continue;
      p.crates++;p.collectedBox=b.id;
      boxes.splice(i,1);
      if(b.bit){
        taken|=b.bit;
        try{storage?.setItem("loner.oris.boxes",JSON.stringify({hour,taken}))}catch{}
      }
    }
  }
  const atTable=p=>p?.docked && p.hull.hp && range(p,safeZone)<=1600;
  function claim(id,wreck,index,requested){
    if(wreck==="container"){
      const p=pilots.get(id);
      if(!atTable(p) || !p.opening || Date.now()<p.opening || !p.contents?.items)return 0;
      const taken=takeItem(p,p.contents,index,requested);
      if(taken && !p.contents.items.some(Boolean)){
        p.contents=null;
        p.opening=0;
      }
      return taken;
    }
    const p=pilots.get(id),w=wrecks.find(b=>b.id===wreck);
    if(!p?.hull.hp || p.docked || !w || range(p,w)>310 || w.expires<=clock || w.deadline<=Date.now())return 0;
    return takeItem(p,w,index,requested);
  }
  function takeItem(p,w,index,requested){
    if(!Number.isInteger(index) || !w.items[index] || !Number.isInteger(requested) || requested<=0)return 0;
    const item=w.items[index];
    if(factoryParts.includes(item) || Object.hasOwn(orixParts,item)){
      if(creditCapacity(p)-p.hold<100)return 0;
      w.items[index]=0;w.partCount--;p.spares.push(item);
      return item;
    }
    if(item==="repair" || item==="crate"){
      if(item==="crate"?!canLoad(p):!kitRoom(p))return 0;
      const field=item==="crate"?"crates":"kits";
      w.items[index]=0;w[field]--;p[field]++;
      return item;
    }
    const n=Math.min(w.items[index],requested,creditCapacity(p)-p.hold);
    if(n<=0)return 0;
    w.items[index]-=n;w.credits-=n;p.hold+=n;
    return n;
  }
  function store(id,amount,chest,cost=null){
    const p=pilots.get(id);
    if(!p?.docked || !p.hull.hp || !protectedAt(p.x,p.y) || !Number.isInteger(amount) ||
      amount>p.hold || amount<-(chest?p.chest:cost===null?p.balance:0) || p.hold-amount>creditCapacity(p))return;
    if(cost!==null && (!Number.isSafeInteger(cost)||cost<0||cost>p.balance))return;
    p.hold-=amount;
    if(chest)p.chest+=amount;
    else if(cost!==null)p.balance-=cost;
    else p.balance+=amount;
  }
  const listings=new Map();
  function stock(id){
    const p=pilots.get(id);
    if(!p)return null;
    return {id,balance:p.balance,kits:p.kits,crates:p.crates,opening:p.opening,contents:p.contents,parts:p.parts.slice(),spares:p.spares.slice(),offers:[...listings.values()]};
  }
  function trade(id,name,request){
    const p=pilots.get(id);
    if(!atTable(p))return "Atracagem necessária na nave-mãe.";
    const {action,price,offer}=request;
    if(action==="unseal"){
      if(p.opening || !p.crates)return "Mesa ocupada ou sem carga.";
      p.crates--;
      p.opening=Date.now()+30*60*1000;
      return "Abertura iniciada.";
    }
    if(action==="collect"){
      if(!p.opening || Date.now()<p.opening)return "A carga ainda não está pronta.";
      const {credits,kits}=p.contents??={credits:60+Math.floor(Math.random()*158),kits:Math.floor(Math.random()*6)};
      if(!p.contents.items){
        const items=Array(8).fill(0);
        for(let i=0;i<credits;i+=100)items[i/100]=Math.min(100,credits-i);
        items.fill("repair",Math.ceil(credits/100),Math.ceil(credits/100)+kits);
        p.contents.items=items;
      }
      return "Contêiner aberto.";
    }
    if(action==="module"){
      const part=request.part;
      if(typeof part!=="string" || !Object.hasOwn(orixParts,part))return "Peça indisponível.";
      const product=orixParts[part];
      if(creditCapacity(p)-p.hold<100)return "Libere um espaço no porão para a peça.";
      if(p.balance<product.price)return "Saldo insuficiente na conta.";
      p.balance-=product.price;
      p.spares.push(part);
      return product.name+" no porão. Use N na Loner E90 para instalar.";
    }
    if(action!=="list" && !kitRoom(p))return "Porão cheio. Libere um espaço para o kit.";
    if(action==="supply"){
      if(p.balance<5)return "Saldo insuficiente na conta.";
      p.balance-=5;p.kits++;
      return "Kit adicionado ao inventário.";
    }
    if(action==="list"){
      if(!p.kits)return "Você não tem kits para vender.";
      if(!Number.isInteger(price)||price<1||price>99999)return "Escolha um preço de 1 a 99.999 CR.";
      if([...listings.values()].filter(o=>o.owner===id).length>=10)return "Limite de 10 anúncios por piloto.";
      p.kits--;
      listings.set(++serial,{id:serial,owner:id,name,price});
      return "Kit anunciado por "+price+" CR.";
    }
    const item=listings.get(offer);
    if(!item)return "Esta oferta já saiu do mercado.";
    if(action==="cancel" && item.owner===id){
      listings.delete(offer);p.kits++;
      return "Anúncio cancelado. Kit devolvido.";
    }
    const seller=pilots.get(item.owner);
    if(action!=="buy" || !seller || item.owner===id)return "Compra indisponível.";
    if(p.balance<item.price)return "Saldo insuficiente na conta.";
    listings.delete(offer);
    p.balance-=item.price;p.kits++;seller.balance+=item.price;
    return "Kit comprado por "+item.price+" CR.";
  }
  function remove(id){
    const p=pilots.get(id);
    teams.delete(id);pilots.delete(id);
    if(!p)return;
    for(const [key,item] of listings)if(item.owner===id){listings.delete(key);p.kits++}
    return {balance:p.balance,kits:p.kits,crates:p.crates,opening:p.opening,contents:p.contents,parts:p.parts,spares:p.spares,hold:p.hold,chest:p.chest};
  }
  function restore(id,values){
    const p=pilots.get(id);
    if(p && values){
      Object.assign(p,values);
      if(p.hullId===0 && values.parts){
        const max=hullLimit(p.parts[0]);
        if(p.hull.hp)p.hull.hp=Math.max(1,p.hull.hp+max-p.hull.maxHp);
        p.hull.maxHp=max;
      }
    }
  }
  function step(dt){
    clock+=dt;
    while(wrecks.length && wrecks[0].expires<=clock)wrecks.shift();
    while(discharges.length && clock-discharges[0].time>0.25) discharges.shift();
    const live=[];
    for(const p of pilots.values()){
      for(const hull of p.hulls){
        const job=hull?.job;
        if(!job)continue;
        const second=Math.min(8,Math.floor(clock-job.start+1e-8));
        if(second>job.elapsed){
          const amount=Math.floor(second*job.total/8)-Math.floor(job.elapsed*job.total/8);
          hull.hp=Math.min(hull.maxHp,hull.hp+amount);
          job.elapsed=second;
          if(second===8)hull.job=null;
        }
      }
      p.cool-=dt;
      const flying=p.active && !p.docked && p.hull.hp && clock-p.updated<.45;
      if(flying)live.push(p);
      const servicing=p.docked?protectedAt(p.x,p.y):flying && overStation(p.x,p.y);
      if(servicing && p.hull.hp>0 && p.hull.hp<p.hull.maxHp){
        p.hull.service=(p.hull.service||0)+dt;
        if(p.hull.service>=2-1e-8){
          p.hull.hp++;
          p.hull.service=0;
        }
      }else p.hull.service=0;
    }
    for(const p of live){
      const target=aim(p,p.selected);
      const volley=p.volley;
      if(volley){
        if(isPilot(volley.target.i))volley.target=aim(p,volley.target.i);
        if(!volley.target?.hp || p.hullId!==volley.hull)p.volley=null;
        else if((volley.wait-=dt)<=0){
          shoot(p,volley.target,1300,p.id,true);
          volley.wait+=.18;
          if(--volley.left===0)p.volley=null;
        }
      }
      const laser=laserStats(p.parts,p.hullId);
      if(laser && target?.hp && range(p,target)<=reach && p.cool<=1e-8)shoot(p,target,1150,p.id,false,laser);
    }
    if(clock>=scanAt){updatePatrols(live);scanAt=clock+.5}
    for(const b of pirates.values())steer(b,live,dt);
    for(let i=shots.length-1;i>=0;i--){
      const s=shots[i];
      if(s.missed){
        s.x+=s.vx*dt;s.y+=s.vy*dt;
        if((s.life-=dt)<=0)shots.splice(i,1);
        continue;
      }
      const pvp=s.owner && isPilot(s.target);
      const hit=pvp ? pilots.get(s.target-3) : s.owner ? pirates.get(s.target) : live.find(p=>p.id===s.target);
      if(pvp && !hostile(pilots.get(s.owner),hit)){shots.splice(i,1);continue}
      const hull=s.owner && !pvp?hit:hit?.hull;
      if(!hull?.hp){shots.splice(i,1);continue}
      if(s.wait>0){s.wait-=dt;continue}
      const d=Math.max(1,range(hit,s));
      s.vx=(hit.x-s.x)*s.speed/d;s.vy=(hit.y-s.y)*s.speed/d;
      s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;
      const impact=d<=s.speed*dt+(s.owner?43:48);
      if(impact && hit.rollEnd>clock+1e-8){
        s.missed=true;s.life=.4;
        impacts.push({pilot:hit.id,owner:0,target:hit.id,damage:0,x:hit.x,y:hit.y,age:0,lane:0});
        continue;
      }
      if(impact){
        const {min,max}=s.rapid?{min:1,max:2}:{min:s.minDamage,max:s.maxDamage};
        const damage=Math.min(hull.hp,min+Math.floor(Math.random()*(max-min+1)));
        hull.hp-=damage;
        const pilot=s.owner || s.target;
        const lane=impacts.filter(e=>e.pilot===pilot && e.owner===s.owner).length;
        impacts.push({pilot,owner:s.owner,target:s.target,damage,x:hit.x,y:hit.y,age:0,lane});
        if(!hull.hp)bursts.push({id:++serial,x:hit.x,y:hit.y,age:0,pilot:s.owner && !pvp?0:hit.id});
        if(!hull.hp && s.owner && Math.random()<.05){
          boxes.push({id:-(++serial),x:hit.x+105,y:hit.y,deadline:Date.now()+45000});
        }
        if(pvp)impacts.push({pilot:hit.id,owner:0,target:hit.id,damage,x:hit.x,y:hit.y,age:0,lane});
        if(s.owner && !pvp){
          hit.flash=0.1;
          if(!hit.hp){
            hit.respawn=50;
            if(pilots.has(s.owner))pilots.get(s.owner).baseKills++;
            drop(hit,1+Math.floor(Math.random()*10));
          }
        }else{
          hull.hit=clock;
          if(!hull.hp){
            hull.job=null;hit.losses++;
            if(hit.hold || hit.kits || hit.crates || hit.spares.length)drop(hit,hit.hold,true,hit.kits,hit.crates,hit.spares);
            hit.spares=[];
            if(hit.hullId===0){
              hit.parts=factoryParts.slice();
              hull.maxHp=28;
            }
            hit.hold=hit.kits=hit.crates=0;
            hit.spills++;
          }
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
    updateBoxes();
  }
  function snapshot(id){
    const p=pilots.get(id);
    if(!p) return null;
    const nearby=[];
    for(const b of pirates.values())if(range(p,b)<3200)nearby.push(b);
    const {hp,hit}=p.hull;
    return {pilot:id,repairLeft:repairLeft(id),spills:p.spills,roll:roll(id),rollDelay:Math.max(0,p.rollReady-clock),hullId:p.hullId,hp,shotDelay:Math.max(0,p.cool),burstDelay:burstDelay(p),losses:p.losses,hit:clock-hit<0.2 && hp<p.hull.maxHp,
      boxes:boxes.filter(b=>range(b,p)<2300).map(b=>({id:b.id,x:b.x,y:b.y,owner:b.owner,
        progress:b.owner?Math.min(1,(clock-b.start)/5):0})),
      collectedBox:p.collectedBox,crates:p.crates,
      baseKills:p.baseKills,pirates:nearby,bursts:bursts.filter(b=>range(b,p)<2200),
      opponents:[...pilots.values()].filter(q=>hostile(p,q) && range(p,q)<2300).map(q=>aim(p,q.id+3)),
      wrecks:wrecks.filter(w=>range(w,p)<2300).map(w=>({...w,remaining:w.expires-clock})),
      impacts:impacts.filter(e=>e.pilot===id),
      discharges:discharges.filter(s=>range(s,p)<1500),
      shots:shots.filter(s=>range(s,p)<1800)};
  }
  function repairLeft(id){
    const job=pilots.get(id)?.hull.job;
    return job?Math.max(0,8-clock+job.start):0;
  }
  function repair(id,emergency=false){
    if(!emergency){
      const pilot=pilots.get(id),h=pilot?.hull;
      if(!pilot?.active || pilot.docked || !pilot.kits || !h.hp || h.hp>=h.maxHp || h.job)return false;
      pilot.kits--;
      h.job={start:clock,elapsed:0,total:9+Math.floor(Math.random()*8)};
      return true;
    }
    const p=pilots.get(id)?.hull;
    if(!p || !emergency || p.hp!==0)return false;
    p.hp=p.maxHp;
    p.hit=-Infinity;
    return true;
  }
  function roll(id){return Math.max(0,(pilots.get(id)?.rollEnd||0)-clock)/rollTime}
  return {fit,pull,pullRange,burstCooldown,burstKey,galaxy,zones,bases,overStation,stock,trade,restore,repairLeft,claim,store,roll,rollTime,base,safeZone,protectedAt,isPilot,hasPirate:i=>pirates.has(i),patrolRadius,reach,damageRange,blastDuration,input,tick,snapshot,repair,
    maxHp:id=>pilots.get(id)?.hull.maxHp,
    hp:id=>pilots.get(id)?.hull.hp,
    team:(id,group)=>teams.set(id,group),remove};
}
if(typeof module!=="undefined") module.exports=createBattle;
