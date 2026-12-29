"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),{execFileSync}=require("node:child_process");
process.chdir(__dirname);
const criar=require("./mar/mundo.js");
function testar(){
  for(const file of ["verificar.cjs","servidor/online.cjs","servidor/servidor.cjs","servidor/pilotos.cjs",...fs.readdirSync("mar").filter(f=>f.endsWith(".js")).map(f=>"mar/"+f)])
    execFileSync(process.execPath,["--check",file],{stdio:"pipe"});
  for(const [,arquivo] of fs.readFileSync("index.html","utf8").matchAll(/(?:href|src)="([^"]+)"/g))assert(fs.existsSync(arquivo),arquivo);
  for(const f of ["ilhas","porto"])assert(fs.statSync("mar/"+f+".png").size>4000);
  const m=criar(),p=m.jogador("Ana"),q=m.navios[0];
  const atirar=(x,y)=>m.acao(p,{op:"tiro",x,y});
  assert.equal(m.porto(p).nome,"Porto da Bruma");
  assert.equal(atirar(0,200),false);assert.equal(atirar(0,-200),false);
  assert.equal(atirar(850,0),false);
  q.x=92;q.y=0;q.hp=3;
  assert(atirar(92,0));assert.equal(atirar(92,0),false);
  assert(atirar(-100,0));
  for(let i=0;i<50;i++)m.avancar(1/60);
  assert.equal(p.abates,1);assert.equal(p.xp,25);
  const lote=m.barris[0];
  assert(lote);
  const valor=lote.items[0].n;
  const pegar=()=>m.acao(p,{op:"mover",origem:"l",alvo:"b",i:0,j:3,lote:lote.id});
  pegar();pegar();assert.equal(m.qtd(p.bolsa,"ouro"),valor);
  p.hp=13;m.acao(p,{op:"usar",i:0});assert.equal(p.hp,23);
  m.acao(p,{op:"atracar"});assert(!atirar(100,0));
  m.acao(p,{op:"depositar"});assert.equal(p.cofre,valor);
  m.acao(p,{op:"mover",origem:"b",alvo:"c",i:0,j:2});assert.equal(p.bau[2].n,2);
  p.cofre=100;m.acao(p,{op:"melhorar"});assert.equal(p.nivel,1);assert.equal(p.hp,48);
  const novo=criar(),rest=novo.jogador("Ana",JSON.parse(JSON.stringify(m.salvar(p))));
  assert.deepEqual(novo.salvar(rest),m.salvar(p));
  assert(novo.acao(rest,{op:"tiro",x:200,y:0}));assert.equal(novo.tiros.length,2);
  novo.acao(rest,{op:"leme",v:1,s:3});novo.avancar(.1);assert(rest.a>0&&rest.v>0);
}
async function navegador(){
  const libs=path.join(require("node:os").homedir(),".cache","codex-runtimes","codex-primary-runtime","dependencies","node","node_modules");
  const {chromium}=require(require.resolve("playwright",{paths:[__dirname,libs]}));
  const b=await chromium.launch({headless:true,...(process.platform==="win32"?{channel:"msedge"}:{})});
  try{
    const p=await b.newPage({viewport:{width:1366,height:768}}),erros=[];
    p.on("pageerror",err=>erros.push(err.message));p.setDefaultTimeout(12000);
    await p.goto(require("node:url").pathToFileURL(path.resolve("index.html")).href);
    await p.fill("#nome","Marujo");await p.click("#entrar");
    await p.waitForFunction(()=>eu&&tempo>0);
    assert.equal(await p.locator("#quickSlots button").count(),10);
    const r=await p.locator("#universe").boundingBox(),cx=r.x+r.width/2,cy=r.y+r.height/2;
    await p.mouse.click(cx,cy-150);assert.equal(await p.evaluate(()=>eu.rec[1]+eu.rec[0]),0);
    await p.mouse.click(cx+165,cy);assert(await p.evaluate(()=>eu.rec[1]>0));
    await p.keyboard.press("i");await p.waitForSelector("#cargo[open]");
    const slots=p.locator("#slots button");await slots.nth(0).dragTo(slots.nth(7));
    await p.waitForFunction(()=>eu.bolsa[7]?.n===3);await p.keyboard.press("i");
    await p.keyboard.press("h");await p.click("#bau");await slots.nth(7).click();
    await p.waitForFunction(()=>eu.bau[0]?.n===3);await p.keyboard.press("i");await p.keyboard.press("h");
    await p.keyboard.press("m");await p.click("#atlas",{position:{x:140,y:180}});
    assert(await p.evaluate(()=>!!rota));
    await p.keyboard.press("w");await p.waitForFunction(()=>eu.v>5);
    await p.evaluate(()=>{eu.x=1530;eu.y=900;eu.velas=eu.v=0;gravar()});
    await p.waitForFunction(()=>forca>1);
    await p.reload();await p.waitForFunction(()=>eu&&eu.bau[0]?.n===3);
    assert.equal(await p.evaluate(()=>eu.nome),"Marujo");
    assert.deepEqual(erros,[]);
  }finally{await b.close()}
}
(async()=>{testar();const browser=process.argv.includes("--navegador");if(browser)await navegador();
console.log("OK · Sintaxe, arquivos, canhões laterais, dano, saque, reparo, estaleiro e salvamento"+(browser?", navegação, mapa e inventário no Edge":""))})().catch(e=>{console.error(e.stack.slice(0,650));process.exitCode=1});
