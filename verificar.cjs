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
  assert(game.repair(1),"Reparo recusado");
  assert.equal(game.snapshot(1).hp,damaged);
  assert(!game.repair(1),"Dois kits simultâneos");
  for(let i=1;i<=8;i++) assert.equal(advance(1,false),Math.min(22,damaged+i));
  assert.equal(advance(60,true),0,"O casco deveria zerar");
  assert.equal(advance(60,false),0,"O resgate reparou sem autorização");
  assert(game.repair(1,true),"Falha no kit de emergência");
  assert(!game.repair(1,true),"Kit de emergência repetido");
  for(let i=1;i<=8;i++) assert.equal(advance(1,false),i);
  assert.equal(game.snapshot(1).repairTime,null);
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
    for(let i=0;i<4;i++) await p.click("#next");
    await p.evaluate(()=>{
      if(!station.stats().startsWith("100 CR ·")) throw Error("Saldo inicial incorreto");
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
    assert.equal(await p.locator('#slots img[src$="microrrobos.svg"]').count(),5);
    await p.waitForFunction(()=>document.querySelector('#slots img')?.naturalWidth>0);
    await p.click("#repairHull");
    assert.deepEqual(await p.evaluate(()=>[combat.hp(),salvage.kits()]),[hp,4]);
    await p.waitForSelector("#repairPreview:not([hidden])");
    await p.waitForFunction(()=>combat.repairTime()>=1);
    assert.equal(await p.evaluate(()=>combat.hp()),hp+1);
    assert.equal(await p.innerText("#damageMin"),"2");
    assert.equal(await p.innerText("#damageMax"),"6");
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
(async()=>{
  basic();
  const browser=process.argv.includes("--navegador");
  if(browser)await browserTest();
  console.log("OK · Sintaxe de "+files.length+" arquivos, referências, combate e reparos"+(browser?", voo e inventário no navegador":""));
})().catch(error=>{
  const details=error.stderr?.toString() || error.message;
  console.error("Falha em "+stage+" · "+details.split("\n").slice(0,5).map(line=>line.slice(0,160)).join("\n"));
  process.exitCode=1;
});
