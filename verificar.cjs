"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
process.chdir(__dirname);
let stage="sintaxe";
const files = ["verificar.cjs","servidor/servidor.cjs","audio/loops.js",...fs.readdirSync("js").filter(f=>f.endsWith(".js")).map(f=>"js/"+f)];
function basic(){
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
  let clock = 0;
  function advance(seconds,near) {
    for(let i=0;i<seconds*50;i++){
      clock+=20;
      game.input(1,[near?game.base.x:0,near?game.base.y+game.patrolRadius+400:0,0,1,0,clock,1,-1,1]);
      game.tick(0.02);
    }
    return game.snapshot(1).hp;
  }
  const damaged=advance(3,true);
  assert.equal(game.snapshot(1).pirates.filter(p=>p.enemy===1).length,1,"O teste deve começar contra um único pirata");
  assert(damaged>0 && damaged<22,"A patrulha deve causar dano");
  assert.equal(advance(60,false),damaged,"O casco regenerou sem kit");
  function switchHull(model){
    game.input(1,[0,0,0,0,1,clock,0,-1,1,model]);
    return game.snapshot(1);
  }
  for(const model of [1,2,3,4]){
    assert.equal(switchHull(model).hp,22,"A nave nova herdou o dano");
    assert(!game.repair(1),"Nave intacta aceitou reparo");
  }
  assert.equal(switchHull(0).hp,damaged,"A troca apagou o dano da Loner");
  assert(game.repair(1),"Reparo recusado");
  assert.equal(game.snapshot(1).hp,damaged);
  assert(!game.repair(1),"Dois kits simultâneos");
  assert.equal(switchHull(2).repairTime,null,"O reparo mudou de nave");
  game.tickRepair(1,1);
  assert.equal(switchHull(0).hp,damaged+1);
  for(let i=2;i<=8;i++) assert.equal(advance(1,false),Math.min(22,damaged+i));
  for(let i=0;i<60 && game.snapshot(1).hp;i++)advance(1,true);
  assert.equal(game.snapshot(1).hp,0,"O casco deveria zerar");
  assert.equal(game.snapshot(1).bursts.filter(b=>b.pilot===1).length,1);
  assert.equal(advance(60,false),0,"O resgate reparou sem autorização");
  assert(game.repair(1,true),"Falha no kit de emergência");
  assert(!game.repair(1,true),"Kit de emergência repetido");
  assert.equal(game.snapshot(1).hp,22,"O resgate deve restaurar todo o casco");
  assert.equal(game.snapshot(1).repairTime,null);
  stage="destroço após o combate";
  const volley=require("./js/batalha.js")();
  const fire=(hull,selected)=>volley.input(1,[0,0,0,1,0,1,1,selected,0,hull,0,0,1]);
  fire(0,3);
  assert.equal(volley.snapshot(1).burstDelay,0);
  fire(5,3);
  fire(5,-1);
  volley.tick(.4);
  fire(5,-1);
  volley.tick(.35);
  const hits=volley.snapshot(1).impacts.filter(h=>h.owner===1);
  assert.equal(hits.length,3);
  assert(hits.every(h=>h.damage===1 || h.damage===2));
  volley.tick(59);
  fire(5,3);
  assert(volley.snapshot(1).burstDelay<1);
  volley.tick(.3);
  fire(5,3);
  assert.equal(volley.snapshot(1).burstDelay,60);
  const battle=require("./js/batalha.js")();
  const {x,y}=battle.base;
  for(let i=0;i<1100;i++){
    battle.input(1,[x,y+battle.patrolRadius+350,0,1,0,i*20,1,0,0,1]);
    battle.tick(.02);
    if(battle.snapshot(1).wrecks.length)break;
  }
  const wreck=battle.snapshot(1).wrecks[0];
  assert.equal(battle.snapshot(1).bursts.filter(b=>b.pilot===0).length,1);
  assert(wreck && wreck.metal>=40 && wreck.metal<=110);
  assert.equal(typeof wreck.cargo,"boolean");
  battle.tick(44);
  assert.equal(battle.snapshot(1).wrecks[0].id,wreck.id);
  battle.tick(1.1);
  assert.equal(battle.snapshot(1).wrecks.length,0);
  battle.tick(6);
  assert.equal(battle.snapshot(1).pirates[0].hp,12);
  stage="PvP e proteção de grupo";
  const duel=require("./js/batalha.js")();
  function fight(frames){
    for(let t=0;t<frames;t++){
      duel.input(1,[0,0,0,1,0,t*50,1,5,0,0]);
      duel.input(2,[480,0,0,1,0,t*50,1,-1,0,0]);
      duel.tick(.05);
    }
  }
  fight(2);
  assert(duel.snapshot(1).shots.length);
  duel.team(1,1);duel.team(2,1);
  fight(70);
  assert.equal(duel.snapshot(2).hp,22);
  assert.equal(duel.snapshot(1).opponents.length,0);
  duel.team(2,0);
  fight(15);
  assert(duel.snapshot(2).hp<22);
  assert.equal(duel.snapshot(1).hp,22);
  assert.equal(duel.snapshot(2).impacts[0].owner,0);
  stage="Canhão e casco da Titã";
  const titans=require("./js/batalha.js")();
  function fireTitan(t,skill){
    titans.input(2,[450,0,0,1,0,t,1,-1,0,6]);
    titans.input(1,[0,0,0,1,0,t,1,5,0,6,...(skill?[1]:[])]);
    titans.tick(.3);
  }
  fireTitan(0,false);
  const hpTitan=titans.snapshot(2).hp;
  assert(hpTitan>=997 && hpTitan<=999);
  fireTitan(300,true);
  assert.equal(titans.snapshot(2).hp,hpTitan-100);
  fireTitan(600,true);
  assert.equal(titans.snapshot(2).hp,hpTitan-100);
  titans.team(1,1);titans.team(2,1);
  titans.tick(1);fireTitan(1900,true);
  assert.equal(titans.snapshot(2).hp,hpTitan-100);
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
    fleet:{flightScale:()=>1,model:()=>({image:sprite})},combat:{drawRobots:noop},formatRange:String,ctx,x:0,y:0,width:20000,height:900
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
    await p.click("#companyList button:first-child");
    await p.click("#startCareer");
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
    assert(await p.evaluate(()=>mode===1 && modeButtons[2].hidden && !fleet.canMine()));
    await p.evaluate(()=>{
      if(!station.stats().startsWith("1000 CR ·")) throw Error("Saldo inicial incorreto");
      station.burn(8*unitsPerAU);
      if(document.querySelector("#fuel").textContent!=="Combustível 95%") throw Error("Consumo incorreto após 8 UA");
      updateManeuver(5);
      for(const [code,sign,rotate] of [["KeyA",-1,true],["KeyD",1,true],["KeyQ",-1,false],["KeyE",1,false]]){
        stopShip();x=y=angle=0;
        dispatchEvent(new KeyboardEvent("keydown",{code}));
        fly(.1);
        dispatchEvent(new KeyboardEvent("keyup",{code}));
        if(rotate?(Math.sign(angle)!==sign||x!==0):(Math.sign(x)!==sign||angle!==0))throw Error(code);
      }
      stopShip();angle=0;moveShip(3,1,0);keys.add("D");moveShip(.74,1,0);releaseControls();
      if(!(driftX>0 && driftY< -50 && angle>1.5)) throw Error("Curva sem inércia");
    });
    stage="barras de combustível e saciedade";
    await p.waitForSelector("#vitals:not([hidden])");
    await p.evaluate(()=>{
      const fuel=document.querySelector("#fuelFill"), food=document.querySelector("#satietyFill");
      const top=fuel.getBoundingClientRect(), bottom=food.getBoundingClientRect();
      if(!top.width || !bottom.width || top.bottom>bottom.top || top.left!==bottom.left) throw Error("Barras desalinhadas");
      if(fuel.style.width!=="95%") throw Error("Barra de combustível incorreta");
      const color=getComputedStyle(fuel).backgroundColor;
      station.burn(128*unitsPerAU);
      if(fuel.style.width!=="15%" || getComputedStyle(fuel).backgroundColor===color) throw Error("Aviso de combustível baixo");
    });
    stage="organização do inventário";
    await p.waitForSelector("#quickSlots button[draggable=true]");
    await p.locator("#quickSlots button").first().dragTo(p.locator("#quickSlots button").nth(8));
    assert.equal(await p.locator("#quickSlots button").nth(8).getAttribute("draggable"),"true");
    await p.click("#panels");
    assert.equal(await p.locator("#bridge").isVisible(),false);
    await p.click("#panels");
    await p.click("#zoomIn");
    assert.equal(await p.innerText("#sector"),"1,3×");
    await p.click("#zoomOut");
    await p.evaluate(()=>{copper=1});
    await p.keyboard.press("i");
    const slot=i=>p.locator('#slots [data-slot="'+i+'"]');
    await p.locator('#slots .loaded').filter({hasText:"Cobre"}).dragTo(slot(9));
    assert.match(await slot(9).innerText(),/Cobre/);
    await slot(9).dragTo(slot(1));
    await p.keyboard.press("i");
    await p.keyboard.press("i");
    assert.match(await slot(1).innerText(),/Cobre/);
    assert.equal(await slot(9).locator('img[src$="microrrobos.svg"]').count(),1);
    assert.equal(await p.locator("#slots .loaded").count(),3);
    await p.keyboard.press("i");
    await p.evaluate(()=>toggleCargo("chest"));
    const chestSlot=p.locator('#cacheSlots [data-slot="2"]');
    await slot(1).dragTo(chestSlot);
    assert.match(await chestSlot.innerText(),/Cobre/);
    await chestSlot.dragTo(slot(0));
    assert.match(await slot(0).innerText(),/Cobre/);
    stage="inventário e reparo";
    await p.goto(url+"?teste=piratas");
    await p.waitForFunction(()=>combat.hp()<22 && combat.hp()>0);
    await p.keyboard.press("i");
    await p.waitForSelector("#cargo[open]");
    const hp=await p.evaluate(()=>combat.hp());
    await p.evaluate(()=>fleet.open(1));
    await p.click("#rentShip");
    await p.waitForFunction(()=>combat.hp()===22 && fleet.scraper());
    await p.click(".models button:last-child");
    await p.click("#buyShip");
    await p.waitForFunction(expected=>combat.hp()===expected && fleet.id()===0,hp);
    await p.click("#closeDealer");
    assert.equal(await p.locator('#slots img[src$="microrrobos.svg"]').count(),5);
    await p.waitForFunction(()=>document.querySelector('#slots img')?.naturalWidth>0);
    await p.click("#repairHull");
    assert.deepEqual(await p.evaluate(()=>[combat.hp(),salvage.kits()]),[hp,4]);
    await p.waitForSelector("#repairPreview:not([hidden])");
    await p.waitForFunction(()=>combat.repairTime()>=1);
    assert.equal(await p.evaluate(()=>combat.hp()),hp+1);
    assert.equal(await p.innerText("#damageMin"),"2");
    assert.equal(await p.innerText("#damageMax"),"6");
    stage="atracagem e contrato da Forja Vesta";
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
    await p.keyboard.press("m");
    await p.locator("#deckActions button").filter({hasText:"Quadro de missões"}).click();
    await p.click("#serviceActions button");
    await p.click("#serviceActions button");
    const [amount,balance]=await p.evaluate(()=>[7-copper,parseInt(station.stats())]);
    assert(amount>=2 && amount<=4);
    assert.equal(balance,1000+40*amount);
    assert.equal(await p.textContent("#levels div:nth-child(3) span"),"60 / 100 XP");
    assert.equal(await p.locator("#serviceActions button").count(),0);
    stage="balcão de peças e serviços da Vesta";
    await p.click("#backDeck");
    await p.evaluate(()=>{copper=199});
    await p.click("#miningUpgrades");
    await p.waitForSelector("#market:visible");
    assert(await p.isDisabled("#confirmTrade"));
    assert.equal(await p.innerText("#tradeIn b"),"200");
    await p.click("#backDeck");
    await p.evaluate(()=>{copper=401});
    await p.click("#miningUpgrades");
    await p.click("#quantity button:last-child");
    assert.equal(await p.innerText("#tradeIn b"),"400");
    assert.equal(await p.innerText("#tradeOut b"),"2");
    await p.click("#confirmTrade");
    assert.deepEqual(await p.evaluate(()=>[copper,bars]),[1,2]);
    await p.click("#goods button:last-child");
    await p.click("#confirmTrade");
    await p.click("#goods button:nth-child(2)");
    await p.click("#confirmTrade");
    assert.deepEqual(await p.evaluate(()=>[station.credits(),copper,bars]),[balance+90,0,1]);
    stage="compra, troca e voo da Vesta M1";
    await p.click("#backDeck");
    await p.click("#miningShips");
    await p.waitForSelector("#dealer[open]");
    assert.equal(await p.innerText("#dealer h2"),"Vesta M1");
    assert(await p.isEnabled("#buyShip") && await p.isHidden("#rentShip"));
    await p.click(".models button:last-child");
    await p.click(".models button:first-child");
    await p.click("#buyShip");
    assert.deepEqual(await p.evaluate(()=>[station.credits(),fleet.name(),ship===fleet.miner,...[1,2,3].map(fleet.limit)]),[balance+90,"Vesta M1",true,440,300,200]);
    await p.click("#closeDealer");
    await p.click("#hangar");
    await p.click("#serviceActions button:last-child");
    assert.equal(await p.evaluate(()=>fleet.name()),"Loner E90");
    await p.click("#serviceActions button:last-child");
    await p.click("#serviceActions button:first-child");
    await p.evaluate(()=>updateManeuver(5));
    await p.waitForSelector("#radarMount aside:visible");
    assert(await p.evaluate(()=>angle===Math.PI/2 && y===bay.y && x>bay.x));
    for(const key of [2,3,1,3]){
      await p.keyboard.press(String(key));
      assert.equal(await p.evaluate(()=>mode),key);
    }
    assert(await p.evaluate(()=>fleet.name()==="Vesta M1" && miningAvailable() && modeButtons[2].textContent.includes("Mineração")));
    stage="Rota Sul C1, espaço no porão e frete";
    await p.goto(url+"?teste=transporte");
    await p.waitForFunction(()=>flight==="free" && freight.hull.naturalWidth);
    await p.keyboard.press("h");
    await p.evaluate(()=>{
      x=assigned.x;y=assigned.y;angle=-Math.PI/2;
      fly(3.4);
      contactTower();updateManeuver(2.3);
      if(flight!=="landing" || angle!==-Math.PI/2)throw Error("Falha ao pousar para a esquerda");
      updateManeuver(5.3);
    });
    await p.click("#freighters");
    await p.waitForSelector("#dealer[open]");
    assert.equal(await p.innerText("#dealer h2"),"Rota Sul C1");
    await p.click("#buyShip");
    assert.deepEqual(await p.evaluate(()=>[station.credits(),ship===fleet.hauler,capacity,fleet.hullId()]),[1000,true,15,3]);
    await p.evaluate(()=>{bars=9});
    await p.click(".models button:last-child");
    assert(await p.isDisabled("#buyShip"));
    await p.evaluate(()=>{bars=0});
    await p.click("#closeDealer");
    await p.click("#dispatch");
    await p.click("#serviceActions button");
    await p.click("#backDeck");
    await p.click("#hangar");
    await p.click("#serviceActions button:first-child");
    await p.evaluate(()=>updateManeuver(5));
    assert(await p.evaluate(()=>angle===-Math.PI/2 && y===bay.y && x<bay.x));
    await p.keyboard.press("3");
    assert(await p.evaluate(()=>freight.loaded() && mode===3 && !miningAvailable() && modeButtons[2].textContent.includes("Coleta")));
    await p.keyboard.press("i");
    await p.waitForSelector("#cargo[open]");
    assert.equal(await p.locator("#slots > div").count(),15);
    assert.deepEqual(await p.evaluate(()=>[0,1,2,3].map(i=>fleet.model(i).limits[0])),[440,440,440,520]);
    stage="suportes e raio trator da C1";
    await p.goto(require("node:url").pathToFileURL(path.resolve("Teste Cargas.html")).href);
    await p.waitForFunction(()=>typeof testeCargas!=="undefined" && testeCargas && !tower.hidden);
    await p.keyboard.press("3");
    await p.waitForFunction(()=>lostCargo.count()===1);
    await p.keyboard.press("3");
    await p.waitForFunction(()=>lostCargo.count()===2);
    assert.equal(await p.textContent("#levels div:nth-child(4) span"),"80 / 100 XP");
    await p.keyboard.press("i");
    assert.equal(await p.locator("#smallCargo .filled").count(),2);
    assert.equal(await p.locator("#slots .loaded").count(),2);
    stage="descoberta de estações por piloto";
    async function startPilot(name,resume=false){
      await p.goto(url);
      if(name==="Atlas")await p.evaluate(()=>{
        for(const port of outposts)localStorage.setItem("loner.map.v1."+port.pin.id+".atlas","1");
        localStorage.setItem("loner.piratas.v1.atlas","1");
        localStorage.setItem("loner.garra.r1.atlas","1");
      });
      await p.fill("#nick",name);
      await p.click("#next");
      if(resume)await p.click("#continueCareer");
      else{
        await p.click("#companyList button:first-child");
        await p.click("#startCareer");
      }
      await p.evaluate(()=>fly(5));
    }
    const visiblePorts=()=>p.evaluate(()=>outposts.filter(port=>port.pin.getAttribute("visibility")==="visible").map(port=>port.name));
    await startPilot("Atlas");
    const freshFleet=()=>p.evaluate(()=>fleet.name()==="Loner E90" && [1,2,3,4].every(i=>!fleet.model(i).owned));
    assert.ok(await freshFleet());
    assert.deepEqual(await visiblePorts(),["Forja Vesta"]);
    assert.equal(await p.evaluate(()=>combat.discovered()),false);
    await p.evaluate(()=>{
      for (const port of outposts) {
        if(port===forge)continue;
        x=port.x; y=port.y+1651; fly(0);
        if (knownPorts.has(port)) throw Error("Descoberta antecipada");
        y-=2; fly(0);
        if (!knownPorts.has(port)) throw Error("Estação próxima não registrada");
      }
      x=home.x; y=home.y; fly(0);
    });
    await p.keyboard.press("m");
    const baseOnMap=()=>p.evaluate(()=>{
      const g=chart.getContext("2d"),draw=g.drawImage;
      let shown=false;
      g.drawImage=function(img,...args){
        if(img===combat.fort)shown=true;
        return draw.call(this,img,...args);
      };
      try{drawMap()}finally{g.drawImage=draw}
      return shown;
    });
    assert.equal(await baseOnMap(),false);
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
    assert.equal(await baseOnMap(),true);
    await p.evaluate(()=>localStorage.setItem("loner.garra.r1.atlas"+career.scope(),"1"));
    await startPilot("Atlas",true);
    assert.ok(await p.evaluate(()=>fleet.model(1).owned));
    assert.equal(await p.evaluate(()=>combat.discovered()),true);
    assert.deepEqual(await visiblePorts(),["Forja Vesta","Sentinela","Garra","Rota Sul"]);
    await startPilot("Atlas");
    assert.ok(await freshFleet());
    assert.equal(await p.evaluate(()=>combat.discovered()),false);
    assert.deepEqual(await visiblePorts(),["Forja Vesta"]);
    await startPilot("Outro piloto");
    assert.equal(await p.evaluate(()=>combat.discovered()),false);
    assert.deepEqual(await visiblePorts(),["Forja Vesta"]);
    stage="três balizas e emboscada da Sentinela";
    await p.goto(url);
    await p.fill("#nick","Ronda");
    await p.click("#next");
    await p.click("#companyList button:nth-child(2)");
    await p.click("#startCareer");
    await p.evaluate(()=>{fly(5);fleet.open(4)});
    await p.click("#buyShip");
    await p.click("#closeDealer");
    assert.deepEqual(await visiblePorts(),["Sentinela"]);
    await p.evaluate(()=>{
      function check(ok,msg){if(!ok)throw Error(msg)}
      function visit(){
        const target=career.goal();
        x=target.x;y=target.y;
        career.guide(1,3.1);
      }
      function lap(from=0,to=360){
        const target=career.goal();
        for(let i=from;;i+=Math.sign(to-from)){
          const r=career.trackRadius(target,i*Math.PI/180);
          x=target.x+r*Math.cos(i*Math.PI/180);
          y=target.y+r*Math.sin(i*Math.PI/180);
          moveShip(1/60,0,0);
          if(i===to)break;
        }
      }
      selectMode(1);
      const firstShape=career.goal().shape;
      check(career.label()==="Baliza 1/3","Primeira baliza");
      visit();
      check(career.label()==="Baliza 1/3","Parado não completa a volta");
      lap(0,210);lap(210,0);
      check(career.label()==="Baliza 1/3","Não contar trajeto repetido");
      visit();moveShip(1/60,0,0);
      lap(0,-170);
      career.guide(1,.01);
      check(career.label()==="Baliza 1/3" && task.querySelector("b").textContent.includes("47%"),"Reiniciar ao sair da faixa");
      lap(-170,-360);
      check(!career.ambush() && career.label()==="Baliza 2/3","Segunda baliza");
      check(firstShape!==career.goal().shape,"Circuitos diferentes");
      lap();
      check(career.ambush() && career.label()==="Baliza 3/3","Terceira baliza");
      visit();
      check(career.active(),"A ronda terminou sem combate");
      let now=performance.now();
      combat.tick(.02,now,false);
      dispatchEvent(new KeyboardEvent("keydown",{code:"Digit1"}));
      combat.tick(.02,now+=20,false);
      check(document.querySelector("#burstSkill b").textContent==="60","Rajada da P1");
      check(combat.input(now)[7]===3,"Mira do pirata");
      for(let i=0;i<200 && career.ambush();i++)combat.tick(.1,now+=100,false);
      check(!career.ambush() && !combat.discovered(),"Combate da ronda");
      check(!career.active() && station.credits()===1075,"Recompensa da Sentinela");
      police.contract((title,accept)=>accept(),()=>{});
      lap();lap();visit();
      check(career.ambush(),"Emboscada da diária");
    });
    assert.equal(await p.textContent("#xpRows div:first-child b"),"2");
    assert.equal(await p.textContent("#xpRows div:last-child span"),"20 / 150 XP");
    await startPilot("Ronda",true);
    assert.equal(await p.textContent("#levels div:last-child span"),"20 / 150 XP");
    await p.evaluate(()=>{
      const point=career.ambush();
      if(!point)throw Error("A diária não voltou na terceira baliza");
      x=point.x;y=point.y;
      selectMode(2);
      let now=performance.now();
      combat.tick(.02,now,false);
      combat.selectNearest();
      for(let i=0;i<200 && career.ambush();i++)combat.tick(.1,now+=100,false);
      career.guide(1,3.1);
      const before=station.credits();
      police.contract((title,deliver)=>{
        if(!title.includes("relatório"))throw Error(title);
        deliver();
      },()=>{});
      if(![40,70].includes(station.credits()-before))throw Error("Pagamento da diária");
    });
    stage="níveis por conta e profissão";
    assert.equal(await p.textContent("#levels div:last-child span"),"100 / 150 XP");
    await p.click("#flightLog button:nth-child(2)");
    assert.match(await p.innerText("#events"),/60 XP/);
    await p.setViewportSize({width:850,height:600});
    await p.waitForSelector("body:not(.cockpit) > aside");
    await p.setViewportSize({width:1280,height:720});
    await p.waitForSelector("#radarMount aside");
    await p.evaluate(()=>{levels.gain(1,40);levels.gain(2,40)});
    await startPilot("Ronda");
    assert.deepEqual(await p.locator("#levels span").allTextContents(),["30 / 200 XP","40 / 100 XP","40 / 100 XP","0 / 100 XP","100 / 150 XP"]);
    await startPilot("Novato");
    assert.equal(await p.textContent("#levels div:first-child span"),"0 / 100 XP");
    stage="saque de cobre opcional dos piratas";
    await p.goto(url+"?teste=raspagem");
    const drops=await p.evaluate(()=>{
      const random=Math.random;
      const result=[];
      for(const [i,chance,roll] of [[1,0,0],[2,.2,.999999],[3,.9,0]]){
        x=30000+i*2000;y=30000;
        const draws=[chance,roll];
        try{
          Math.random=()=>draws.shift();
          recovery.remember([{id:500+i,x,y,metal:50,a:0}]);
        }finally{Math.random=random}
        recovery.interact("KeyF");
        const item=document.querySelector("#cacheSlots button");
        result.push(item.querySelector(".stackCount")?.textContent || item.textContent);
        item.click();
        toggleCargo();
      }
      return [...result,copper];
    });
    assert.deepEqual(drops,["×5","×45","Microrrobôs",50]);
    stage="prensa da Garra e armazenamento de chapas";
    await p.goto(url+"?teste=raspagem");
    await p.evaluate(()=>{
      flight="docked";bay=scrap.bays[0];station.enter();
      metal=199;bars=7;
    });
    await p.click("#scrapUpgrades");
    await p.waitForSelector("#market:visible");
    assert(await p.isDisabled("#confirmTrade"));
    await p.click("#backDeck");
    await p.evaluate(()=>{metal=200});
    await p.click("#scrapUpgrades");
    await p.click("#confirmTrade");
    assert.deepEqual(await p.evaluate(()=>[metal,plates,salvage.used()]),[0,1,10]);
    assert(await p.isDisabled("#confirmTrade"));
    await p.click("#backDeck");
    await p.evaluate(()=>toggleCargo("chest"));
    await p.locator('#slots .loaded').filter({hasText:"Chapa de metal"}).dragTo(chestSlot);
    assert.equal(await p.evaluate(()=>plates),0);
    await chestSlot.click();
    assert.equal(await p.evaluate(()=>plates),1);
    stage="raspagem e pilhas de recursos";
    await p.goto(url+"?teste=raspagem");
    await p.waitForSelector("#wreckAction:visible");
    assert.deepEqual(await p.evaluate(()=>[fleet.name(),mode, ...[1,2,3].map(fleet.limit)]),["Garra R1",3,440,300,200]);
    await p.keyboard.press("h");
    assert.equal(await p.locator("#strip[open]").count(),0);
    await p.keyboard.press("f");
    await p.click("#cacheSlots button");
    await p.keyboard.press("i");
    await p.keyboard.press("h");
    await p.waitForSelector("#strip[open]");
    const box=await p.locator("#stripCanvas").boundingBox();
    await p.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await p.mouse.down({button:"right"});
    await p.mouse.up({button:"right"});
    assert.equal(await p.evaluate(()=>metal),0);
    await p.mouse.down();
    await p.mouse.move(box.x+box.width/2,box.y+box.height*.75,{steps:6});
    const aim=await p.locator(".stripAim").boundingBox();
    assert(Math.abs(aim.y+aim.height/2-(box.y+box.height*.575))<1);
    await p.waitForFunction(()=>document.querySelector("#stripHeat").value>0 && !document.querySelector("#stripAudio").paused);
    await p.mouse.up();
    const aimY=async()=> (await p.locator(".stripAim").boundingBox()).y;
    assert.equal(await aimY(),aim.y);
    await p.mouse.move(box.x+box.width/2,box.y+box.height*.75-20);
    assert(Math.abs(await aimY()-(aim.y-12))<1);
    await p.mouse.down();
    assert(Math.abs(await aimY()-(aim.y-12))<1);
    await p.mouse.up();
    assert(await p.evaluate(()=>metal>0 && document.querySelector("#stripAudio").paused));
    assert(await p.evaluate(()=>document.pointerLockElement===document.querySelector("#stripCanvas")));
    for(const x of [box.x-25,box.x+box.width+25]){
      await p.mouse.move(x,box.y+box.height/2,{steps:5});
      const edge=await p.locator(".stripAim").boundingBox();
      const center=edge.x+edge.width/2;
      assert(center>box.x && center<box.x+box.width);
    }
    await p.keyboard.press("Escape");
    await p.waitForFunction(()=>!document.pointerLockElement);
    await p.evaluate(()=>{metal=201;copper=400;toggleCargo()});
    await p.waitForFunction(()=>document.querySelector('#slots img[src$="metal.svg"]')?.naturalWidth>0);
    assert.deepEqual((await p.locator("#slots .stackCount").allTextContents()).sort(),["×1","×200","×200","×200"]);
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
(async()=>{
  basic();
  const browser=process.argv.includes("--navegador");
  if(browser)await browserTest();
  console.log("OK · Sintaxe de "+files.length+" arquivos, referências, combate e reparos"+(browser?", voo, inventário, estações e raspagem no navegador":""));
})().catch(error=>{
  const details=error.stderr?.toString() || error.message;
  console.error("Falha em "+stage+" · "+details.split("\n").slice(0,5).map(line=>line.slice(0,160)).join("\n"));
  process.exitCode=1;
});
