"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
process.chdir(__dirname);
let stage="sintaxe";
const files = ["verificar.cjs","servidor/servidor.cjs","audio/loops.js",...fs.readdirSync("js").filter(f=>f.endsWith(".js")).map(f=>"js/"+f)];
function checkContainers(){
  stage="contêineres de Oris e limite da Loner";
  const original=Date.now;
  let now=1800000000000;
  try{
    Date.now=()=>now;
    const sim=require("./js/batalha.js")();
    const move=(id,x,y)=>sim.input(id,[x,y,0,1,0,0,1,-1,1,0]);
    function scan(){
      const list=new Map();
      sim.tick(0);
      for(let x=-43000;x<=44000;x+=3000)for(let y=-32000;y<=18000;y+=3000){
        move(1,x,y);
        for(const box of sim.snapshot(1).boxes)list.set(box.id,box);
      }
      return [...list.values()];
    }
    const initial=scan();
    assert.equal(initial.length,10);
    assert(initial.every(b=>sim.galaxy.at(b.x,b.y).level===1));
    const [a,b]=initial;
    move(1,a.x+200,a.y);move(2,a.x,a.y);
    assert(sim.pull(1,a.id));
    assert(!sim.pull(2,a.id));
    sim.tick(4.99);
    assert.equal(sim.stock(1).crates,0);
    sim.tick(.01);
    assert.equal(sim.stock(1).crates,1);
    assert.equal(scan().length,9);
    move(1,b.x,b.y);
    assert(!sim.pull(1,b.id));
    now+=3600000;
    const next=scan();
    assert.equal(next.length,10);
    assert(next.every(b=>initial.every(a=>a.x!==b.x || a.y!==b.y)));
  }finally{Date.now=original}
}
function basic(){
  checkContainers();
  for (const file of files) {
    stage="sintaxe de "+file;
    execFileSync(process.execPath, ["--check", file], {stdio:"pipe"});
  }
  stage="arquivos do jogo";
  for(const file of ["index.html","css/style.css",...files.filter(f=>f.startsWith("js/"))]){
    const src=fs.readFileSync(file,"utf8");
    const refs=file.endsWith(".css") ? /url\(([^)]+)\)/g : /"((?:js|audio|css|imagens)\/[^"]+\.(?:js|css|png|svg|wav))"/g;
    for(const [,asset] of src.matchAll(refs)){
      const target=file.endsWith(".css") ? path.resolve(path.dirname(file),asset) : asset;
      assert(fs.existsSync(target),file+" → ausente: "+asset);
    }
  }
  stage="combate";
  const game = require("./js/batalha.js")();
  stage="atributos das peças da Loner";
  const rig=require("./js/batalha.js")();
  rig.input(1,[3100,-6650,0,1,0,0,1,5,2,0]);
  assert.equal(rig.hp(1),28);
  rig.restore(1,{hulls:[{hp:20,maxHp:28}]});
  rig.input(1,[3100,-6650,0,1,0,0,1,5,2,0]);
  assert(rig.fit(1,0,null));
  assert.equal(rig.hp(1),14);
  assert(rig.fit(1,0,"hullE"));
  assert.equal(rig.hp(1),20);
  assert(rig.fit(1,1,null) && rig.fit(1,2,null));
  assert(!rig.fit(1,3,"pulseE"));
  rig.input(2,[3400,-6650,0,1,0,0,1,-1,1,0]);
  rig.input(1,[3100,-6650,0,1,0,0,1,5,2,0,1]);
  rig.tick(.1);
  assert.equal(rig.snapshot(1).shots.length,0);
  assert(rig.fit(1,1,"burstE") && rig.fit(1,2,"pulseE"));
  rig.tick(.1);
  assert.equal(rig.snapshot(1).shots.length,1);
  stage="retirada parcial do contêiner";
  const table=require("./js/batalha.js")();
  table.input(1,[0,0,0,1,1,0,0,-1,1,0]);
  table.restore(1,{opening:1,contents:{credits:117,kits:2},hold:990});
  table.trade(1,"Sol",{action:"collect"});
  assert.equal(table.claim(1,"container",0,100),10);
  assert.equal(table.claim(1,"container",2,1),0);
  table.trade(1,"Sol",{action:"collect"});
  assert.deepEqual(table.stock(1).contents.items.slice(0,4),[90,17,"repair","repair"]);
  table.store(1,300,false);
  assert.equal(table.claim(1,"container",2,1),"repair");
  assert.equal(table.claim(1,"container",2,1),0);
  assert.equal(table.claim(1,"container",3,1),"repair");
  assert.equal(table.claim(1,"container",0,100),90);
  assert.equal(table.claim(1,"container",1,100),17);
  assert.equal(table.stock(1).opening,0);
  assert.equal(table.stock(1).contents,null);
  assert.equal(table.stock(1).balance,300);
  assert.equal(table.remove(1).hold,807);
  stage="peças de Orix";
  const upgrade=require("./js/batalha.js")();
  upgrade.input(1,[0,0,0,1,1,0,0,-1,1,0]);
  upgrade.restore(1,{balance:160});
  for(const [part,index] of [["hull30",0],["pulse10",1]]){
    upgrade.trade(1,"Sol",{action:"module",part,price:0});
    assert(upgrade.fit(1,index,part));
  }
  assert.equal(upgrade.stock(1).balance,0);
  assert.equal(upgrade.hp(1),30);
  upgrade.input(2,[3400,-6650,0,1,0,0,1,-1,1,0]);
  upgrade.input(1,[3100,-6650,0,1,0,0,1,5,2,0]);
  upgrade.tick(.1);
  const shot=upgrade.snapshot(1).shots[0];
  assert.deepEqual([shot.minDamage,shot.maxDamage],[3,10]);
  stage="patrulhas Víbora";
  const hunt=require("./js/batalha.js")(),vipers=new Map();
  for(const region of hunt.galaxy.regions){
    const size=region.level===1?16000:12000;
    for(let x=-size;x<=size;x+=4000)for(let y=-size;y<=size;y+=4000){
      hunt.input(1,[region.x+x,region.y+y,0,1,0,0,1,-1,1,0]);
      for(const b of hunt.snapshot(1).pirates)if(b.center.viper)vipers.set(b.i,b);
    }
  }
  assert.equal(vipers.size,10);
  assert.equal(new Set([...vipers.values()].map(b=>b.level)).size,10);
  const viper=[...vipers.values()].find(b=>b.level===1);
  assert.equal(viper.maxHp,16);
  const volley=new Set();
  for(let i=0;i<17;i++){
    hunt.input(1,[viper.x,viper.y,0,1,0,i*100,1,-1,1,0]);
    hunt.tick(.1);
    for(const s of hunt.snapshot(1).shots)if(!s.owner && s.rapid)volley.add(s.id);
  }
  assert.equal(volley.size,3);
  stage="geografia e níveis das patrulhas";
  const universe=require("./js/batalha.js")(),galaxy=universe.galaxy;
  assert.equal(galaxy.right-galaxy.left,222000);
  assert.equal(galaxy.bottom-galaxy.top,162000);
  for(const [i,z] of universe.zones.entries()){
    assert.equal(z.radius,i===0?2100:1700);
    assert(universe.protectedAt(z.x+(i===0?2050:1650),z.y));
    assert(!universe.protectedAt(z.x+z.radius+1,z.y));
  }
  assert.equal(galaxy.at(universe.base.x,universe.base.y).level,1);
  for(const x of [-70000,-31000,0,34000,69000]){
    let lastLevel=0;
    for(let y=galaxy.bottom;y>=galaxy.top;y-=500){
      const level=galaxy.at(x,y).level;
      assert(level>=lastLevel);lastLevel=level;
    }
  }
  for(const r of galaxy.regions){
    assert.equal(galaxy.at(r.x,r.y),r);
    if(r.level>1)assert(r.maxHp>galaxy.regions[r.level-2].maxHp);
  }
  let north=false;
  for(let i=0;i<50;i++){
    universe.input(1,[galaxy.regions[14].x-11000+i*440,galaxy.regions[14].y,0,1,0,i*100,1,-1,0,0]);
    universe.tick(.1);
    for(const b of universe.snapshot(1).pirates){
      assert.equal(b.level,galaxy.at(b.center.x,b.center.y).level);
      if(b.level===15 && b.maxHp===40 && b.minDamage===4 && b.maxDamage===7)north=true;
    }
  }
  assert(north);
  const oris=require("./js/batalha.js")(),nearby=new Set();
  for(let i=0;i<72;i++){
    const a=i*Math.PI/36;
    oris.input(1,[9200*Math.cos(a),9200*Math.sin(a),0,1,0,i*100,1,-1,0,0]);
    oris.tick(.1);
    for(const b of oris.snapshot(1).pirates){
      if(b.i>=1000000 && b.level===1 && Math.hypot(b.center.x,b.center.y)<10000)nearby.add(b.i);
    }
  }
  assert(nearby.size>=16,"Poucas patrulhas em Oris");
  stage="combate";
  let clock = 0;
  function advance(seconds,near) {
    for(let i=0;i<seconds*50;i++){
      clock+=20;
      game.input(1,[near?game.base.x:1900,near?game.base.y+game.patrolRadius+400:0,0,1,0,clock,1,-1,1]);
      game.tick(0.02);
    }
    return game.snapshot(1).hp;
  }
  const damaged=advance(3,true);
  assert.equal(game.snapshot(1).pirates.filter(p=>p.enemy===1).length,1,"O teste deve começar contra um único pirata");
  assert(damaged>0 && damaged<28,"A patrulha deve causar dano");
  assert.equal(advance(60,false),damaged,"Reparo fora do casco da estação");
  const service=require("./js/batalha.js")();
  assert.equal(service.bases.length,6);
  assert.deepEqual(service.bases,game.bases);
  for(const site of service.bases){
    assert.equal(galaxy.at(site.x,site.y).level,1);
    assert(service.bases.every(b=>site===b || Math.hypot(b.x-site.x,b.y-site.y)>12000));
    service.input(1,[site.x,site.y,0,1,0,0,1,-1,0,0]);
    const guards=service.snapshot(1).pirates.filter(b=>b.center===site);
    assert.equal(guards.length,3);
    assert(guards.every(b=>b.level===1 && b.hp===12));
  }
  for(const z of service.zones){
    assert(service.overStation(z.x,z.y));
    assert(!service.overStation(z.x+z.radius-80,z.y));
    service.input(1,[z.x,z.y,0,1,0,0,1,-1,0,0]);
    service.restore(1,{hulls:[{hp:15,maxHp:28}]});
    for(let i=0;i<40;i++){
      service.input(1,[z.x,z.y,0,1,0,i*100,1,-1,0,0]);
      service.tick(.1);
    }
    assert.equal(service.hp(1),17);
    service.input(1,[z.x,z.y,0,0,1,4100,0,-1,0,0]);
    service.tick(4);
    assert.equal(service.hp(1),19,"Manutenção dentro da estação");
    service.tick(20);
    assert.equal(service.hp(1),28);
  }
  function switchHull(model){
    game.input(1,[0,0,0,0,1,clock,0,-1,1,model]);
    return game.snapshot(1);
  }
  for(const model of [1,2,3,4]){
    assert.equal(switchHull(model).hp,22,"A nave nova herdou o dano");
    assert(!game.repair(1),"Nave intacta aceitou reparo");
  }
  assert.equal(switchHull(0).hp,damaged,"A troca apagou o dano da Loner");
  assert(!game.repair(1),"Reparo em voo indisponível");
  game.restore(1,{hold:135,kits:2,balance:70,chest:35});
  for(let i=0;i<60 && game.snapshot(1).hp;i++)advance(1,true);
  assert.equal(game.snapshot(1).hp,0,"O casco deveria zerar");
  assert.equal(game.snapshot(1).bursts.filter(b=>b.pilot===1).length,1);
  const lost=game.snapshot(1).wrecks.find(w=>w.player);
  assert.deepEqual(lost.items,[100,35,"repair","repair"]);
  assert.equal(game.stock(1).kits,0);
  assert.equal(game.stock(1).balance,70);
  game.input(2,[lost.x,lost.y,0,1,0,0,1,-1,0,0]);
  assert.equal(game.claim(2,lost.id,2,1),"repair");
  assert.equal(game.claim(2,lost.id,2,1),0);
  assert.equal(game.stock(2).kits,1);
  assert.equal(advance(60,false),0,"O resgate reparou sem autorização");
  assert(game.repair(1,true),"Falha no resgate");
  assert(!game.repair(1,true),"Resgate repetido");
  assert.equal(game.snapshot(1).hp,28,"O resgate deve restaurar todo o casco");
  stage="destroço após o combate";
  for(const ship of [0,5]){
    const volley=require("./js/batalha.js")();
    const fire=(hull,selected)=>{
      volley.input(2,[3360,-6650,0,1,0,1,1,-1,0,0]);
      volley.input(1,[3100,-6650,0,1,0,1,1,selected,0,hull,1]);
    };
    fire(1,5);
    assert.equal(volley.snapshot(1).burstDelay,0);
    fire(ship,5);
    fire(ship,-1);
    volley.tick(.4);
    fire(ship,-1);
    volley.tick(.35);
    fire(ship,-1);volley.tick(.29);
    const hits=volley.snapshot(1).impacts.filter(h=>h.owner===1);
    assert.equal(hits.length,3);
    assert(hits.every(h=>h.damage===1 || h.damage===2));
    const delay=ship===0?20:60;
    volley.tick(delay-1.29);
    fire(ship,5);
    assert(volley.snapshot(1).burstDelay<1);
    volley.tick(.3);
    fire(ship,5);
    assert(Math.abs(volley.snapshot(1).burstDelay-delay)<1e-8);
    fire(ship===0?5:0,-1);
    assert.equal(volley.snapshot(1).burstDelay,0);
  }
  const battle=require("./js/batalha.js")();
  const {x,y}=battle.base;
  for(let i=0;i<1100;i++){
    battle.input(1,[x,y+battle.patrolRadius+350,0,1,0,i*20,1,0,0,1]);
    battle.tick(.02);
    if(battle.snapshot(1).wrecks.length)break;
  }
  const wreck=battle.snapshot(1).wrecks[0];
  assert.equal(battle.snapshot(1).bursts.filter(b=>b.pilot===0).length,1);
  assert(wreck && Number.isInteger(wreck.credits) && wreck.credits>=1 && wreck.credits<=10);
  stage="créditos em destroços PvP";
  battle.input(1,[wreck.x,wreck.y,0,1,0,0,1,-1,0,1]);
  const amount=wreck.credits;
  assert.equal(battle.claim(1,wreck.id,0,100),amount);
  assert.equal(battle.claim(1,wreck.id,0,100),0);
  const saved=amount>1?1:0;
  battle.input(1,[0,0,0,0,1,0,0,-1,0,1]);
  battle.store(1,saved,false);
  battle.input(1,[wreck.x,wreck.y,0,1,0,0,1,-1,0,1]);
  battle.tick(44);
  assert.equal(battle.snapshot(1).wrecks[0].id,wreck.id);
  battle.tick(1.1);
  assert.equal(battle.snapshot(1).wrecks.length,0);
  battle.tick(6);
  assert.equal(battle.snapshot(1).pirates[0].hp,12);
  for(let i=0;i<720 && battle.hp(1);i++){
    battle.input(1,[3100,-6650,0,1,0,i*50,1,-1,0,1]);
    battle.input(2,[3350,-6650,0,1,0,i*50,1,4,0,0]);
    battle.tick(.05);
  }
  const loot=battle.snapshot(2).wrecks.find(w=>w.player);
  assert.equal(battle.snapshot(1).spills,1);
  assert.equal(loot.credits,amount-saved);
  assert.equal(battle.claim(2,loot.id,0,100),amount-saved);
  assert.equal(battle.claim(2,loot.id,0,100),0);
  stage="PvP e proteção de grupo";
  for(const hull of [0,1,2,3,4,5]){
    const sim=require("./js/batalha.js")();
    function frame(action=0,bx=3580,by=-6650){
      sim.input(1,[3100,-6650,0,1,0,0,1,5,0,0]);
      sim.input(2,[bx,by,0,1,0,0,1,-1,0,hull,action]);
      sim.tick(.1);
    }
    frame();frame();frame();
    assert(sim.snapshot(2).shots.length);
    frame(2);
    for(let i=0;i<5;i++)frame();
    assert.equal(sim.hp(2),hull===0?28:22);
    assert(sim.snapshot(2).impacts.some(e=>e.damage===0));
    for(let i=0;i<30;i++)frame(2);
    assert(sim.hp(2)<(hull===0?28:22));
    assert.equal(sim.roll(2),0);
    sim.tick(16.4);frame(2);assert(sim.roll(2)>0);
  }
  const crossing=require("./js/batalha.js")();
  for(let i=0;i<12;i++){
    crossing.input(1,[crossing.safeZone.radius+350,0,0,1,0,i*50,1,5,0,0]);
    crossing.input(2,[crossing.safeZone.radius+100-i*22,0,0,1,0,i*50,1,-1,0,0]);
    crossing.tick(.05);
    if(i===1)assert(crossing.snapshot(1).shots.some(s=>s.owner===1));
  }
  assert.equal(crossing.hp(2),28);
  assert(!crossing.snapshot(1).shots.some(s=>s.owner===1));
  const evade=require("./js/batalha.js")();
  let rolled=false;
  for(let i=0;i<40;i++){
    const action=!rolled && evade.snapshot(1)?.shots.length?2:0;
    if(action)rolled=true;
    evade.input(1,[x,y+1500,0,1,0,i*50,1,-1,0,0,action]);
    evade.tick(.05);
  }
  assert(rolled && evade.hp(1)===28 && evade.snapshot(1).impacts.some(e=>e.damage===0));
  const patrol=require("./js/batalha.js")();
  let found=false;
  for(let i=0;i<75;i++){
    patrol.input(1,[patrol.safeZone.x+9200*Math.cos(i*.1),9200*Math.sin(i*.1),0,1,0,i*100,1,-1,0,0]);
    patrol.tick(.1);
    for(const b of patrol.snapshot(1).pirates){
      assert(!patrol.protectedAt(b.x,b.y));
      if(b.i!==0)found=true;
    }
  }
  assert(found);
  const duel=require("./js/batalha.js")();
  function fight(frames,ax=3100,bx=3580,py=-6650){
    for(let t=0;t<frames;t++){
      duel.input(1,[ax,py,0,1,0,t*50,1,5,0,0]);
      duel.input(2,[bx,py,0,1,0,t*50,1,-1,0,0]);
      duel.tick(.05);
    }
  }
  fight(4,0,480,0);
  fight(4,duel.safeZone.radius-100,duel.safeZone.radius+300,0);
  assert.equal(duel.snapshot(1).shots.length,0);
  assert.equal(duel.snapshot(1).opponents.length,0);
  fight(2);
  assert(duel.snapshot(1).shots.length);
  duel.team(1,1);duel.team(2,1);
  fight(70);
  assert.equal(duel.snapshot(2).hp,28);
  assert.equal(duel.snapshot(1).opponents.length,0);
  duel.team(2,0);
  fight(15);
  assert(duel.snapshot(2).hp<28);
  assert.equal(duel.snapshot(1).hp,28);
  assert.equal(duel.snapshot(2).impacts[0].owner,0);
  stage="loja, mercado e reparo por segundo";
  const shop=require("./js/batalha.js")();
  for(const id of [1,2]){
    shop.input(id,[0,0,0,0,1,0,0,-1,0,0]);
    shop.restore(id,{balance:20});
  }
  shop.trade(1,"Sol",{action:"supply"});
  shop.trade(1,"Sol",{action:"list",price:7});
  const offer=shop.stock(2).offers[0].id;
  shop.trade(2,"Lua",{action:"buy",offer});
  shop.trade(2,"Lua",{action:"buy",offer});
  assert.equal(shop.stock(1).balance,22);
  assert.equal(shop.stock(2).balance,13);
  assert.equal(shop.stock(2).kits,1);
  for(let i=0;i<600 && shop.hp(2)>6;i++){
    shop.input(1,[3100,-6650,0,1,0,i*50,1,5,0,0]);
    shop.input(2,[3360,-6650,0,1,0,i*50,1,-1,0,0]);
    shop.tick(.05);
  }
  const start=shop.hp(2);
  assert(start>0 && start<=6 && shop.repair(2));
  assert(!shop.repair(2));
  for(let i=0;i<8;i++){
    const before=shop.hp(2);
    shop.tick(1);
    assert([1,2].includes(shop.hp(2)-before));
  }
  assert(shop.hp(2)-start>=9 && shop.hp(2)-start<=16 && shop.stock(2).kits===0);
  assert.equal(shop.repairLeft(2),0);
  shop.input(2,[0,0,0,0,1,0,0,-1,0,0]);
  shop.restore(2,{hold:901});
  shop.trade(2,"Lua",{action:"supply"});
  assert.equal(shop.stock(2).balance,13);
  shop.restore(2,{hold:900});
  shop.trade(2,"Lua",{action:"supply"});
  assert.equal(shop.stock(2).kits,1);
  stage="interpolação das naves remotas";
  testRemoteFlight();
}
function testRemoteFlight(){
  let now=0,position,rendered;
  const socket={},noop=()=>{},sprite={};
  const ctx={save:noop,restore:noop,drawImage(){rendered=true},scale:noop,strokeText:noop,fillText:noop,
    beginPath:noop,moveTo:noop,lineTo:noop,fill:noop,
    rotate:noop,translate(x){position=x}};
  const room=require("node:vm").runInNewContext(fs.readFileSync("js/rede.js","utf8")+"\nsquad",{
    location:new URL("http://127.0.0.1:8789/"),URL,WebSocket:class{constructor(){return socket}},
    document:{documentElement:{dataset:{room:"1"}},querySelector:()=>({}),createElement:()=>({getContext:()=>ctx})},
    addEventListener:noop,setTimeout:noop,setInterval:noop,clearTimeout:noop,next:{click:noop},performance:{now:()=>now},
    fleet:{model:()=>({image:sprite})},combat:{drawRobots:noop},formatRange:String,ctx,x:0,y:0,width:20000,height:900
  });
  room.join("Observador");
  socket.onmessage({data:'{"join":1,"pad":0,"capacity":16}'});
  const send=state=>socket.onmessage({data:JSON.stringify({peers:[{id:2,name:"Piloto",state}]})});
  // Posições a 20 Hz com rajadas de atraso de 180 ms e renderização a 60 Hz.
  let stamp=0,previous;
  for(let frame=0;frame<720;frame++){
    now=frame*1000/60;
    while(stamp<=now){
      if(stamp%1700>=600 && stamp%1700<780 && now%1700<780)break;
      send([stamp*.4,0,0,1,0,stamp+200]);
      stamp+=50;
    }
    room.draw(1);
    if(frame>60)assert(position>previous && position-previous<10,"Nave parou ou saltou durante a travessia");
    previous=position;
  }
  send([0,0,0,0,1,stamp+200]);
  position=null;room.draw(1);
  assert.equal(position,null);
  send([10,0,0,1,0,stamp+250]);room.draw(1);
  assert.equal(position,10);
  for(const [dx,dy,angle,visible] of [
    [0,-410,0,true],[0,-510,0,true],[0,510,0,true],[10060,0,0,true],[-10060,0,0,true],
    [0,-540,Math.PI/4,true],[0,-530,0,false],[10080,0,0,false]
  ]){
    send([0,0,0,0,1,stamp]);
    send([dx,dy,angle,1,0,stamp+=50]);
    rendered=false;position=null;
    room.draw(1);
    if(!visible)assert.equal(position,null,"Piloto fora do grupo indicado na borda");
    assert.equal(rendered,visible,"Recorte da nave na borda "+dx+","+dy);
  }
}
async function browserTest(){
  stage="iniciar navegador";
  const modules=path.join(require("node:os").homedir(),".cache","codex-runtimes","codex-primary-runtime","dependencies","node","node_modules");
  const {chromium}=require(require.resolve("playwright",{paths:[__dirname,modules]}));
  const browser=await chromium.launch({headless:true,...(process.platform==="win32"?{channel:"msedge"}:{})});
  try{
    const p=await browser.newPage();
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(8000);
    const url=require("node:url").pathToFileURL(path.resolve("index.html")).href;
    stage="início e voo";
    await p.goto(url);
    await p.fill("#nick","Teste");
    await p.click("#next");
    await p.waitForFunction(()=>gameStage==="free");
    assert.equal(await p.evaluate(()=>fleet.name()),"Loner E90");
    assert(await p.isVisible("#brasilia"));
    assert.match(await p.innerText("#brasilia"),/^\d\d:\d\d BRT$/);
    stage="áudio espacial dos outros pilotos";
    await p.waitForFunction(()=>effects.motor);
    await p.evaluate(()=>{
      function pass(dx,dy,vx=440){
        mixFlybys([{id:71,drawn:{x:x+dx,y:y+dy,vx,vy:0}}]);
        const voice=nearbyEngines.get(71);
        return voice && {volume:voice.volume,rate:voice.rate};
      }
      const above=pass(0,-250),below=pass(0,250);
      if(!(above.rate>below.rate && above.volume===below.volume))throw Error("Elevação do motor");
      if(!(pass(-200,0).rate>pass(200,0).rate))throw Error("Aproximação e afastamento");
      if(!(pass(0,950).volume<below.volume) || pass(0,1200))throw Error("Distância do motor");
      pass(50,50);
      if(pass(50,50,0))throw Error("Motor remoto parado");
    });
    stage="início e voo";
    await p.keyboard.press("3");
    assert(await p.evaluate(()=>mode===1 && modeButtons.length===2));
    await p.evaluate(()=>{
      if(station.credits()!==0 || salvage.used()!==0)throw Error("Inventário inicial incorreto");
      station.burn(8*unitsPerAU);
      if(document.querySelector("#fuel").textContent!=="Combustível 95%") throw Error("Consumo incorreto após 8 UA");
      updateManeuver(5);
      keys.add("W");
      mixEffects(false);
      const normal=effects.motor.rate;
      startBoost();
      mixEffects(false);
      if(effects.motor.rate<normal*1.25)throw Error("Som do turbo ausente");
      boostUntil=boostReady=0;
      mixEffects(false);
      if(effects.motor.rate!==normal)throw Error("Som do turbo não voltou ao normal");
      keys.delete("W");
      startBoost(100);
      if(!boosting(3099) || boosting(3100))throw Error("Duração do boost");
      startBoost(13099);
      if(boosting(13099))throw Error("Recarga do boost ignorada");
      startBoost(13100);
      if(!boosting(13100))throw Error("Boost indisponível após recarga");
      boostUntil=boostReady=0;
      for(const [code,sign,rotate] of [["KeyA",-1,true],["KeyD",1,true],["KeyQ",0,false],["KeyE",0,false]]){
        stopShip();x=y=angle=0;
        dispatchEvent(new KeyboardEvent("keydown",{code}));
        fly(.1);
        dispatchEvent(new KeyboardEvent("keyup",{code}));
        if(code==="KeyQ" && !combat.roll())throw Error("Esquiva inativa");
        if(rotate?(Math.sign(angle)!==sign||x!==0):(Math.sign(x)!==sign||angle!==0))throw Error(code);
      }
      stopShip();x=1900;angle=0;moveShip(3,1,0);keys.add("D");moveShip(.74,1,0);releaseControls();
      if(!(driftX>0 && driftY< -50 && angle>1.5)) throw Error("Curva sem inércia");
    });
    stage="combustível";
    await p.waitForSelector("#vitals:not([hidden])");
    await p.evaluate(()=>{
      const fuel=document.querySelector("#fuelFill");
      if(fuel.style.width!=="95%")throw Error("Barra de combustível incorreta");
      stopShip();x=home.x;y=home.y;fly(2);
      if(fuel.style.width!=="97%")throw Error("Reabastecimento sobre a nave-mãe");
      station.burn(3200);x=1900;
      const color=getComputedStyle(fuel).backgroundColor;
      station.burn(128*unitsPerAU);
      if(fuel.style.width!=="15%" || getComputedStyle(fuel).backgroundColor===color) throw Error("Aviso de combustível baixo");
    });
    stage="oficina da Loner";
    await p.keyboard.press("n");
    await p.waitForSelector("#modules:visible");
    assert.equal(await p.locator(".socket[draggable=true]").count(),4);
    assert.equal(await p.locator(".socket.vacant").count(),1);
    const socket=i=>p.locator(".socket").nth(i),slot=i=>p.locator("#slots [data-slot='"+i+"']");
    await socket(1).dragTo(slot(4));
    assert(await p.isVisible("#slots .pulseE"));
    await slot(4).dragTo(socket(4));
    assert(await p.isVisible("#slots .pulseE"));
    await slot(4).dragTo(socket(2));
    assert(await p.isVisible("#slots .burstE"));
    await slot(4).dragTo(socket(1));
    assert.equal(await p.evaluate(()=>salvage.used()),0);
    await socket(0).dragTo(slot(1));
    assert.equal(await p.evaluate(()=>fleet.maxHp()),22);
    await slot(1).dragTo(socket(0));
    assert.equal(await p.evaluate(()=>fleet.maxHp()),28);
    await p.keyboard.press("n");
    stage="organização do inventário";
    await p.evaluate(()=>station.reward(98));
    await p.waitForSelector("#quickSlots button[draggable=true]");
    await p.locator("#quickSlots button").first().dragTo(p.locator("#quickSlots button").nth(8));
    assert.equal(await p.locator("#quickSlots button").nth(8).getAttribute("draggable"),"true");
    await p.locator("#quickSlots .loaded").first().click({button:"right"});
    assert.equal(await p.isVisible("#sendCredits"),false);
    assert.equal(await p.innerText("#accountBalance"),"0 CR");
    await p.click("#panels");
    assert.equal(await p.locator("#bridge").isVisible(),false);
    await p.click("#panels");
    await p.click("#zoomIn");
    assert.equal(await p.innerText("#sector"),"1,3×");
    await p.click("#zoomOut");
    stage="saque, pilhas de créditos e baú";
    await p.evaluate(()=>{stopShip();recovery.remember([{id:999,x,y,a:0,credits:9}])});
    await p.keyboard.press("f");
    await p.click("#cacheSlots button");
    assert.equal(await p.evaluate(()=>station.credits()),107);
    assert.deepEqual((await p.locator("#slots .stackCount").allTextContents()).sort(),["×100","×7"]);
    await p.waitForFunction(()=>document.querySelector("#slots img")?.naturalWidth>0);
    await p.keyboard.press("i");
    await p.evaluate(()=>toggleCargo("chest"));
    await p.locator("#slots .loaded").filter({hasText:"×100"}).dragTo(p.locator("#cacheSlots [data-slot='2']"));
    assert.equal(await p.evaluate(()=>station.credits()),7);
    await p.click("#cacheSlots button");
    assert.equal(await p.evaluate(()=>station.credits()),107);
    await p.keyboard.press("i");
    await p.evaluate(()=>{station.reward(891);recovery.remember([{id:1001,x,y,a:0,credits:8}]);recovery.interact()});
    await p.click("#cacheSlots button");
    assert.equal(await p.evaluate(()=>station.credits()),1000);
    assert.equal(await p.innerText("#remaining"),"6 CR");
    await p.keyboard.press("i");
    stage="atracagem na Forja Vesta";
    await p.goto(url+"?teste=forja");
    await p.waitForFunction(()=>flight==="free" && forge.hull.naturalWidth);
    await p.keyboard.press("h");
    await p.evaluate(()=>{
      if (!assigned?.forge || flight!=="free") throw Error("Falha na autorização");
      angle=Math.PI/2;
      x=assigned.x; y=assigned.y;
      fly(1);
      contactTower();
      if(flight!=="free" || assigned.opened>=1)throw Error("Escotilha abriu cedo demais");
      fly(2.4);
      x=assigned.x; y=assigned.y+assigned.h;
      contactTower();
      if(flight!=="free" || !assigned)throw Error("Aceitou nave fora da plataforma");
      x=assigned.x; y=assigned.y;
      angle=0;
      contactTower();
      if(flight!=="free" || !assigned)throw Error("Aceitou nave vertical");
      angle=Math.PI/2+.15;
      contactTower();
      updateManeuver(2.3);
      if(flight!=="landing" || lift!==0 || angle!==Math.PI/2)throw Error("Falha ao pousar para a direita");
      fly(2.55);
      if(Math.abs(bay.opened-.5)>.001 || station.inside())throw Error("Falha ao fechar a comporta");
      fly(1.65);
      if(bay.opened!==0 || station.inside())throw Error("Comporta ainda aberta ou entrada antecipada");
      updateManeuver(.99);
      if(station.inside())throw Error("Faltou esperar um segundo");
      updateManeuver(.02);
    });
    assert.equal(await p.locator("#hall.inForge .site:visible").count(),4);
    await p.waitForSelector("#deckActions button");
    assert.equal(await p.textContent("#xpRows strong:first-child >> nth=0"),"Nível");
    assert(await p.evaluate(()=>{
      const rect=id=>document.getElementById(id).getBoundingClientRect();
      const room=rect("hall"),map=document.querySelector("#deckRadar span");
      return room.left>=rect("portSide").right-1 && room.right<=rect("starboard").left+1 &&
        room.bottom<=rect("flightLog").top+1 && map.offsetWidth>100 && map.style.backgroundImage.includes("vesta-conves");
    }));
    await p.keyboard.press("m");
    await p.waitForSelector("#chart:visible");
    await p.waitForSelector("#atlas:visible");
    assert.equal(await p.innerText("#fitAtlas"),"Mapa inteiro");
    await p.click("#moreAtlas");
    assert.equal(await p.innerText("#fitAtlas"),"150%");
    await p.click("#lessAtlas");
    assert.equal(await p.innerText("#fitAtlas"),"Mapa inteiro");
    await p.locator("#atlas").hover();
    await p.mouse.wheel(0,-100);
    await p.waitForFunction(()=>document.getElementById("fitAtlas").textContent==="125%");
    await p.click("#findPilot");
    assert.equal(await p.innerText("#fitAtlas"),"600%");
    await p.keyboard.press("m");
    await p.keyboard.press("m");
    assert.equal(await p.innerText("#fitAtlas"),"Mapa inteiro");
    await p.keyboard.press("m");
    await p.locator("#deckActions button").filter({hasText:"Quadro de missões"}).click();
    await p.waitForSelector("#counter[open]");
    assert.match(await p.innerText("#counter p"),/Nenhuma missão/);
    assert.equal(await p.locator("#serviceActions button").count(),0);
    await p.click("#backDeck");
    await p.click("#miningShips");
    await p.click("#buyShip");
    await p.click("#closeDealer");
    assert(await p.evaluate(()=>fleet.id()===2 && !fleet.limit(3) && !station.credits()));
    stage="depósito de créditos no convés";
    await p.evaluate(()=>station.reward(123));
    await p.locator("#quickSlots .loaded").nth(1).click({button:"right"});
    await p.click("#sendCredits");
    assert.equal(await p.innerText("#accountBalance"),"23 CR");
    assert.equal(await p.evaluate(()=>salvage.credits()),100);
    await p.keyboard.press("i");
    await p.locator("#slots .loaded").first().click({button:"right"});
    await p.click("#sendCredits");
    assert.equal(await p.innerText("#accountBalance"),"123 CR");
    assert.equal(await p.evaluate(()=>salvage.credits()),0);
    await p.keyboard.press("i");
    await p.evaluate(()=>{station.reward(19);salvage.loseHold()});
    assert.deepEqual(await p.evaluate(()=>[salvage.credits(),salvage.account()]),[0,123]);
    await p.click("#accountBalance");
    await p.fill("#withdrawValue","17");
    await p.click("#withdrawConfirm");
    assert.deepEqual(await p.evaluate(()=>[salvage.credits(),salvage.account()]),[17,106]);
    stage="pilhas de 10 kits e menu de reparo";
    await p.evaluate(()=>{bay=bays[0];x=bay.x;y=bay.y;station.enter()});
    await p.click("#diner");
    assert(await p.isEnabled('[data-part="pulse10"]'));
    assert(await p.isEnabled('[data-part="hull30"]'));
    await p.click("#buyKit");
    await p.click("#buyKit");
    assert(await p.isDisabled('[data-part="pulse10"]'));
    await p.click("#backDeck");
    assert.deepEqual(await p.evaluate(()=>[salvage.used(),salvage.room(),salvage.credits()]),[2,883,17]);
    assert.deepEqual(await p.locator("#quickSlots .repairKit b").allTextContents(),["2"]);
    await p.evaluate(()=>{market.setKits(11);salvage.refresh()});
    assert.deepEqual((await p.locator("#quickSlots .repairKit b").allTextContents()).sort(),["1","10"]);
    await p.evaluate(()=>{market.setKits(2);salvage.refresh()});
    await p.keyboard.press("i");
    await p.locator("#slots .repairKit").first().dragTo(p.locator("#slots [data-slot='8']"));
    assert(await p.isVisible("#slots .repairKit[data-slot='8']"));
    await p.keyboard.press("i");
    await p.evaluate(()=>station.reward(883));
    await p.click("#diner");
    assert(await p.isEnabled("#buyKit"));
    await p.evaluate(()=>{market.setKits(10);salvage.refresh()});
    await p.click("#backDeck");
    await p.click("#diner");
    assert(await p.isDisabled("#buyKit"));
    assert.deepEqual(await p.evaluate(()=>[salvage.used(),salvage.room(),salvage.account()]),[10,0,96]);
    await p.click("#backDeck");
    await p.evaluate(()=>{
      market.setKits(2);station.reward(-100);salvage.refresh();
      deck.hidden=true;document.body.classList.remove("aboard");
      flight="free";lift=1;x=combat.base.x;y=combat.base.y+1500;
      for(let i=0;i<1500 && combat.hp()===fleet.maxHp();i++)combat.tick(.05,performance.now(),false);
      if(combat.hp()===fleet.maxHp())throw Error("A patrulha não acertou o casco");
      x=home.x;y=home.y;
    });
    assert.equal(await p.locator("#repairSkill").count(),0);
    await p.keyboard.press("r");
    assert.equal(await p.evaluate(()=>market.kits()),2);
    await p.keyboard.press("i");
    await p.locator("#slots .repairKit").click({button:"right"});
    await p.click("#useKit");
    assert.deepEqual(await p.evaluate(()=>[salvage.used(),market.kits()]),[9,1]);
    await p.locator("#quickSlots .repairKit").click({button:"right"});
    assert(await p.isDisabled("#useKit"));
    await p.keyboard.press("Escape");
    assert.equal(await p.locator("#quickSlots .repairKit").count(),1);
    stage="laser trator da Loner";
    await p.evaluate(()=>{
      fleet.resume(0);
      const sim=createBattle();
      sim.tick(0);
      for(let i=-43000;i<=44000;i+=3000)for(let j=-32000;j<=18000;j+=3000){
        sim.input(1,[i,j,0,1,0,0,1,-1,1,0]);
        const b=sim.snapshot(1).boxes[0];
        if(!b)continue;
        stopShip();x=b.x+250;y=b.y;combat.tick(.05,performance.now(),false);
        return;
      }
      throw Error("Contêiner ausente");
    });
    assert(await p.evaluate(()=>{
      const panel=document.querySelector("#pullMount"),skills=document.querySelector("#skills");
      return panel.querySelector("#pullSkill") && !skills.querySelector("#pullSkill") &&
        panel.getBoundingClientRect().bottom<=skills.getBoundingClientRect().top;
    }));
    await p.keyboard.press("5");
    await p.waitForFunction(()=>document.querySelector("#pullSkill b").textContent!=="");
    await p.evaluate(()=>{for(let i=0;i<105;i++)combat.tick(.05,performance.now(),false)});
    assert.equal(await p.evaluate(()=>market.crates()),1);
    assert.equal(await p.innerText("#pullSkill small"),"1/1");
    await p.evaluate(()=>{market.setCrates(0);salvage.refresh();flight="docked";x=bay.x;y=bay.y});
    stage="porta privativa da cabine e placa da sala de cargas";
    await p.evaluate(()=>{bay=bays[0];station.enter()});
    await p.evaluate(()=>{
      window.doorSounds=0;
      effects.porta.addEventListener("playing",()=>window.doorSounds++);
    });
    await p.click("#cabin");
    await p.waitForSelector("#hall.inCabin:not(.crossing) #chest");
    assert(await p.isVisible("#crateTable"));
    assert.equal(await p.evaluate(()=>window.doorSounds),1);
    stage="colisão e abertura de carga na cabine";
    assert.equal(await p.evaluate(()=>{
      keys.add("W");
      for(let i=0;i<50;i++)station.tick(.02);
      keys.clear();
      return Math.round(parseFloat(document.querySelector("#walker").style.top)*10.24);
    }),660);
    assert.match(await p.innerText("#walkHint"),/E · Abrir mesa/);
    await p.keyboard.press("e");
    await p.waitForSelector("#counter[open]");
    assert(await p.isDisabled("#serviceActions button"));
    await p.click("#backDeck");
    await p.evaluate(()=>{station.reward(-500);market.setCrates(1);salvage.refresh()});
    await p.keyboard.press("e");
    await p.click("#serviceActions button");
    await p.waitForSelector("#hall.unsealing #tableLoad");
    assert.match(await p.innerText("#tableTimer"),/^(30:00|29:5\d)$/);
    assert.deepEqual(await p.evaluate(()=>[market.crates(),Math.round((market.opening()-Date.now())/60000)]),[0,30]);
    await p.click("#backDeck");
    const beforePrize=await p.evaluate(()=>{
      const now=Date.now;
      Date.now=()=>now()+1801000;
      window.realClock=now;
      return [salvage.account(),salvage.credits(),market.kits()];
    });
    await p.keyboard.press("e");
    await p.waitForSelector("#cargo[open] #cacheSlots button");
    assert.equal(await p.innerText("#cacheName"),"Contêiner");
    const prize=await p.evaluate(()=>market.contents());
    assert(prize.credits>=60 && prize.credits<=217 && prize.kits>=0 && prize.kits<=5);
    assert.deepEqual(await p.evaluate(()=>[salvage.account(),salvage.credits(),market.kits()]),beforePrize);
    await p.keyboard.press("i");
    await p.keyboard.press("e");
    assert.deepEqual(await p.evaluate(()=>market.contents()),prize);
    await p.locator("#cacheSlots button").first().dragTo(p.locator("#slots div:not(.loaded)").first());
    assert.equal(await p.evaluate(()=>salvage.credits()),beforePrize[1]+prize.items[0]);
    if(prize.kits)await p.locator("#cacheSlots .repairKit").first().dragTo(p.locator("#slots .repairKit").first());
    const rest=await p.locator("#cacheSlots button").count();
    for(let i=0;i<rest;i++)await p.locator("#cacheSlots button").first().click();
    assert.deepEqual(await p.evaluate(()=>{
      Date.now=window.realClock;
      return [salvage.account(),salvage.credits(),market.kits(),market.opening(),market.contents()];
    }),[beforePrize[0],beforePrize[1]+prize.credits,beforePrize[2]+prize.kits,0,null]);
    await p.keyboard.press("i");
    await p.evaluate(()=>{
      market.setKits(0);
      market.setCrates(0,Date.now()-1);
      market.receive({...salvage.loadout(),balance:salvage.account(),kits:0,crates:0,offers:[],
        opening:market.opening(),contents:{credits:0,kits:1,items:["repair",0,0,0,0,0,0,0]}});
      salvage.refresh();
    });
    await p.keyboard.press("e");
    const targetSlot=p.locator("#slots div:not(.loaded)").last();
    const targetIndex=await targetSlot.getAttribute("data-slot");
    await p.locator("#cacheSlots .repairKit").dragTo(targetSlot);
    assert.equal(await p.locator("#slots .repairKit").getAttribute("data-slot"),targetIndex);
    assert.equal(await p.evaluate(()=>market.opening()),0);
    await p.keyboard.press("i");
    await p.click("#chest");
    await p.waitForSelector("#cargo[open]");
    await p.keyboard.press("i");
    await p.click("#exitCabin");
    await p.waitForSelector("#hall.inOris:not(.inCabin,.crossing) #cabin");
    assert.equal(await p.evaluate(()=>window.doorSounds),2);
    for(const id of ["cabin","toSorting"]){
      if(id==="toSorting")await p.evaluate(()=>{bay=freight.bays[0];station.enter()});
      assert(await p.evaluate(id=>{
        const door=document.querySelector("#cargoDoor").getBoundingClientRect();
        const label=document.getElementById(id).getBoundingClientRect();
        return label.bottom<door.top && Math.abs(label.left+label.width/2-door.left-door.width/2)<2;
      },id));
    }
    stage="cinco estações e fronteira PvP";
    async function startPilot(name,resume=false){
      await p.goto(url);
      if(name==="Atlas")await p.evaluate(()=>{

        localStorage.setItem("loner.piratas.v1.atlas","1");
        localStorage.setItem("loner.garra.r1.atlas","1");
      });
      await p.fill("#nick",name);
      await p.click("#next");
      if(await p.isVisible("#journey"))await p.click(resume?"#continueCareer":"#startCareer");
      await p.evaluate(()=>fly(5));
    }
    const visiblePorts=()=>p.evaluate(()=>outposts.filter(port=>combat.galaxy.at(port.x,port.y).level>1).map(port=>port.name));
    await startPilot("Atlas");
    const freshFleet=()=>p.evaluate(()=>fleet.name()==="Loner E90" && [1,2,3,4].every(i=>!fleet.model(i).owned));
    assert.ok(await freshFleet());
    assert.deepEqual(await visiblePorts(),["Forja Vesta","Sentinela","Garra","Rota Sul"]);
    assert.equal(await p.evaluate(()=>combat.bases.some(combat.discovered)),false);
    await p.evaluate(()=>{
      const levels=[home,forge,freight,police,scrap].map(p=>combat.galaxy.at(p.x,p.y).level);
      if(levels.join()!=="1,2,3,4,5")throw Error("Estações em setores incorretos");
      for(const port of [home,...outposts]){
        if(!combat.protectedAt(port.x,port.y))throw Error("Estação fora da área PvE");
      }
      x=home.x+home.radius+1;y=home.y;fly(0);
      if(zoneAlert.hidden)throw Error("Sem aviso de PvP");
      x=home.x; y=home.y; fly(0);
      if(!zoneAlert.hidden)throw Error("Aviso dentro da área PvE");
    });
    await p.keyboard.press("m");
    const baseOnMap=()=>p.evaluate(()=>{
      const g=document.getElementById("atlas").getContext("2d"),draw=g.drawImage;
      let shown=0;
      g.drawImage=function(img,...args){
        if(img===combat.fort)shown++;
        return draw.call(this,img,...args);
      };
      try{drawMap()}finally{g.drawImage=draw}
      return shown;
    });
    assert.equal(await baseOnMap(),0);
    await p.keyboard.press("m");
    await p.evaluate(async()=>{
      await combat.fort.decode();
      const sim=createBattle();
      sim.input(1,[sim.base.x,sim.base.y,0,1,0,1,1,-1,1,0]);
      const fight=sim.snapshot(1);
      combat.receive(fight);
      x=fight.pirates[0].x;y=fight.pirates[0].y;
      combat.tick(.01,performance.now(),false);
      x=home.x;y=home.y;fly(0);
    });
    await p.keyboard.press("m");
    assert.equal(await baseOnMap(),1);
    await p.keyboard.press("m");
    await p.evaluate(()=>{
      const site=combat.bases[3];
      x=site.x+1601;y=site.y;combat.tick(.01,performance.now(),false);
      if(combat.discovered(site))throw Error("Descoberta fora do alcance");
      x=site.x;combat.tick(.01,performance.now(),false);
    });
    await p.keyboard.press("m");
    assert.equal(await baseOnMap(),2);
    await p.evaluate(()=>localStorage.setItem("loner.garra.r1.atlas"+career.scope(),"1"));
    await p.evaluate(()=>levels.gain(120));
    await startPilot("Atlas",true);
    assert.equal(await p.locator("#levels b").first().textContent(),"2");
    assert.deepEqual(await p.locator("#xpRows strong").allTextContents(),["Nível","Orix","Garra","Vesta","Transporte","Patrulha"]);
    assert.equal(await p.locator("#xpRows b").nth(1).textContent(),"Nv. 2");
    assert.equal(await p.locator("#xpRows b").last().textContent(),"Nv. 1");
    assert.ok(await p.evaluate(()=>fleet.model(1).owned));
    assert.deepEqual(await p.evaluate(()=>combat.bases.filter(combat.discovered).map(b=>b.number)),[1,4]);
    assert.deepEqual(await visiblePorts(),["Forja Vesta","Sentinela","Garra","Rota Sul"]);
    await startPilot("Atlas");
    assert.deepEqual(await p.locator("#levels b").allTextContents(),["1","Nv. 1","Nv. 1","Nv. 1","Nv. 1","Nv. 1"]);
    await startPilot("Atlas",true);
    assert.equal(await p.locator("#levels b").first().textContent(),"1");
    assert.ok(await freshFleet());
    assert.equal(await p.evaluate(()=>combat.bases.some(combat.discovered)),false);
    assert.deepEqual(await visiblePorts(),["Forja Vesta","Sentinela","Garra","Rota Sul"]);
    await startPilot("Outro piloto");
    assert.equal(await p.evaluate(()=>combat.bases.some(combat.discovered)),false);
    assert.deepEqual(await visiblePorts(),["Forja Vesta","Sentinela","Garra","Rota Sul"]);
    stage="manutenção com o inventário aberto";
    assert.equal(await p.locator("#pump").count(),0);
    assert(await p.evaluate(()=>{
      flight="free";x=combat.base.x;y=combat.base.y+1500;
      for(let i=0;i<1500 && combat.hp()===fleet.maxHp();i++)combat.tick(.05,performance.now(),false);
      const hp=combat.hp();
      if(!hp || hp===fleet.maxHp())return false;
      bay=bays[0];x=bay.x;y=bay.y;flight="docked";station.enter();
      station.burn(16000);
      const fuel=()=>parseFloat(document.querySelector("#fuelFill").style.width);
      const start=fuel();
      toggleCargo();
      last=performance.now()-2000;
      advanceGame();
      const ok=cargo.open && combat.hp()===hp+1 && fuel()===start+2;
      toggleCargo();
      return ok;
    }));
    stage="quadros sem missões";
    for(const i of [0,1,2,3]){
      await p.evaluate(i=>{bay=outposts[i].bays[0];flight="docked";station.enter()},i);
      await p.click("#dispatch");
      await p.waitForSelector("#counter[open]");
      assert.match(await p.innerText("#counter p"),/Nenhuma missão/);
      assert.equal(await p.locator("#serviceActions button").count(),0);
      await p.click("#backDeck");
    }
    stage="compras na Loja de Suprimentos";
    await p.goto(url+"?teste=piratas");
    await p.waitForFunction(()=>flight==="free");
    await p.evaluate(async()=>{
      const art=new Image();
      art.src="imagens/naves/vibora.png";
      await art.decode();
      bay=bays[0];x=bay.x;y=bay.y;flight="docked";station.enter();
      salvage.syncAccount(160);
    });
    await p.click("#diner");
    await p.click('[data-part="pulse10"]');
    await p.click('[data-part="hull30"]');
    assert.deepEqual(await p.evaluate(()=>[salvage.account(),...salvage.loadout().spares]),[0,"pulse10","hull30"]);
    await p.click("#backDeck");
    await p.keyboard.press("n");
    await p.locator("#slots .spare:has(.pulse10)").dragTo(p.locator('[data-socket="1"]'));
    await p.locator("#slots .spare:has(.hull30)").dragTo(p.locator('[data-socket="0"]'));
    assert.deepEqual(await p.evaluate(()=>[fleet.maxHp(),salvage.laser().min,salvage.laser().max]),[30,3,10]);
    stage="combate e coleta de créditos";
    await p.goto(url+"?teste=piratas");
    await p.waitForFunction(()=>document.querySelector("#burstSkill span").textContent==="E");
    await p.waitForFunction(()=>combat.fort.naturalWidth && flight==="free");
    assert.deepEqual(await p.evaluate(()=>{
      const sim=createBattle(),now=performance.now();
      sim.input(1,combat.input(now));
      const snap=sim.snapshot(1),b=snap.pirates.find(p=>p.hp);
      snap.pirates=[b];
      selectMode(2);
      const pick=(dx,dy)=>{
        Object.assign(b,{x:x+dx,y:y+dy,a:0});
        combat.receive(snap);
        combat.draw(1);
        combat.selectNearest();
        return combat.input(now)[7]>=0;
      };
      return [pick(0,100),pick(width/2+52,0),pick(0,-height/2-52),pick(-width/2+10,0)];
    }),[true,false,false,true]);
    await p.keyboard.press("1");
    await p.keyboard.press("Tab");
    await p.waitForFunction(()=>document.querySelector("#battleHud").textContent.includes("Alvo selecionado"));
    await p.keyboard.press("e");
    assert.deepEqual(await p.evaluate(()=>[mode,combat.input(performance.now())[7]]),[1,-1]);
    await p.keyboard.press("2");
    const targetId=await p.evaluate(()=>combat.input(performance.now())[7]);
    assert(targetId>=0);
    await p.keyboard.press("1");
    assert.equal(await p.evaluate(()=>combat.input(performance.now())[7]),-1);
    await p.keyboard.press("2");
    assert.equal(await p.evaluate(()=>combat.input(performance.now())[7]),targetId);
    await p.keyboard.press("e");
    await p.waitForSelector("#burstSkill:disabled");
    assert.match(await p.getAttribute("#burstSkill","title"),/20 s/);
    assert.deepEqual(await p.evaluate(()=>{
      combat.stop();salvage.syncAccount(77);station.reward(115);market.setKits(2);
      for(let i=0;i<2000 && flight==="free";i++)combat.tick(.05,performance.now(),false);
      return [flight,salvage.used(),salvage.credits(),market.kits(),salvage.account()];
    }),["destroyed",0,0,0,77]);
    await p.goto(url+"?teste=piratas");
    await p.waitForFunction(()=>flight==="free" && !!combat.fort.naturalWidth);
    const dropped=await p.evaluate(()=>{
      const sim=createBattle();
      for(let i=0;i<1100;i++){
        sim.input(1,[sim.base.x,sim.base.y+1500,0,1,0,i*20,1,0,0,0]);
        sim.tick(.02);
        const snap=sim.snapshot(1);
        if(!snap.wrecks.length)continue;
        const w=snap.wrecks[0];
        combat.receive(snap);
        x=w.x;y=w.y;stopShip();fly(0);
        return w.credits;
      }
    });
    assert(dropped>=1 && dropped<=10);
    assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll("#xpRows progress"),b=>b.value)),[20,20,0,0,0,0]);
    assert.equal(await p.evaluate(()=>home.name),"Orix");
    assert.equal(await p.innerText("#wreckAction"),"F · Saquear");
    await p.keyboard.press("f");
    if(await p.locator("#cacheSlots [title^='Carga lacrada']").count())await p.click("#cacheSlots [title^='Carga lacrada']");
    assert.equal(await p.innerText("#remaining"),dropped+" CR");
    await p.click("#cacheSlots button");
    assert.equal(await p.evaluate(()=>station.credits()),dropped);
    assert.equal(await p.innerText("#remaining"),"0 CR");
    stage="saque em sala com formato antigo";
    await p.keyboard.press("i");
    await p.evaluate(()=>{
      const w={id:99999,x,y,a:0,remaining:40};
      recovery.remember([w]);recovery.interact();
      recovery.remember([w]);
    });
    const amount=parseInt(await p.innerText("#remaining"));
    assert(amount>=1 && amount<=10);
    await p.click("#cacheSlots button");
    assert.equal(await p.evaluate(()=>station.credits()),dropped+amount);
    stage="asteroides de cenário";
    await p.evaluate(()=>{
      const sectors=Array.from({length:80},(_,i)=>asteroidSector(i-40,-18));
      if(!sectors.some(s=>s.length===1) || !sectors.some(s=>s.length>=3))throw Error("Distribuição de pedras");
      if(JSON.stringify(sectors)!==JSON.stringify(sectors.map((_,i)=>asteroidSector(i-40,-18))))
        throw Error("Paisagem mudou ao voltar");
    });
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
(async()=>{
  basic();
  const browser=process.argv.includes("--navegador");
  if(browser)await browserTest();
  console.log("OK · Sintaxe de "+files.length+" arquivos, referências e combate"+(browser?", voo, créditos, saque, baú e estações no navegador":""));
})().catch(error=>{
  const details=error.stderr?.toString() || error.message;
  console.error("Falha em "+stage+" · "+details.split("\n").slice(0,5).map(line=>line.slice(0,160)).join("\n"));
  process.exitCode=1;
});
