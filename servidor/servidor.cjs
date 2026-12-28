"use strict";
const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const crypto=require("node:crypto");
const dir=path.join(process.env.LOCALAPPDATA||require("node:os").homedir(),"LonerServer");
fs.mkdirSync(dir,{recursive:true});
const {WebSocketServer}=require(fs.existsSync(path.join(dir,"package","package.json"))?path.join(dir,"package"):"ws");
// Durante uma atualização, a sala anterior pode permanecer ativa até esvaziar.
const port=process.argv.includes("--alternate")?8791:8789;
const previousRoom=process.env.LONER_ROOM;
const prefix=/^\/[a-f0-9]{40}\/$/.test(previousRoom) ? previousRoom : "/"+crypto.randomBytes(20).toString("hex")+"/";
const files=new Set(("vendor/peerjs/peerjs.min.js js/conexao.js css/mercado.css css/painel.css js/mercado.js js/atlas.js js/niveis.js js/painel.js imagens/itens/creditos.svg "+
 "imagens/cenarios/plataforma.png "+
 "audio/wav/tiro-nave.wav audio/wav/tiro-pirata.wav audio/wav/explosao-nave.wav "+
 "imagens/cenarios/rota-sul-portas.png imagens/cenarios/rota-sul-cargas.png "+
 "js/destrocos.js js/frota.js imagens/naves/garra-r1.png imagens/naves/vesta-m1.png imagens/naves/destroco.png "+
 "js/transporte.js imagens/naves/transporte.png imagens/naves/rota-sul-c1.png imagens/cenarios/transporte.png "+
 "js/raspagem.js imagens/naves/raspagem.png imagens/cenarios/raspagem.png "+
 "js/empresas.js imagens/naves/sentinela-p1.png js/policia.js imagens/naves/policia.png imagens/cenarios/policia.png "+
 "js/forja.js imagens/naves/forja.png imagens/cenarios/vesta-conves.png imagens/naves/nave-mae-hangares.png "+
 "index.html css/style.css audio/loops.js js/oris.js js/cargas.js js/script.js js/rede.js js/batalha.js js/combate.js imagens/naves/pirata.png imagens/naves/vibora.png imagens/naves/base-pirata.png "+
 "imagens/cenarios/asteroides.png imagens/itens/bomba.png imagens/cenarios/cabine.png imagens/personagens/luma.png imagens/naves/nave-inicial-corrigida.png imagens/naves/nave-mae.png imagens/cenarios/oris-mercado.png imagens/itens/microrrobos.png imagens/itens/mesa-caixas.png imagens/personagens/piloto.png imagens/cenarios/universo.png "+
 "audio/wav/escotilha.wav audio/wav/escotilha-hidraulica.wav audio/wav/pouso.wav audio/wav/partida.wav audio/wav/viagem.wav audio/wav/batalha.wav audio/wav/mineracao.wav").split(" "));
const types={".svg":"image/svg+xml",".js":"application/javascript",".html":"text/html; charset=utf-8",".css":"text/css",".png":"image/png",".wav":"audio/wav"};
const epoch=20261226,capacity=16;
const server=http.createServer((req,res)=>{
  res.setHeader("Referrer-Policy","no-referrer");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("X-Frame-Options","DENY");
  res.setHeader("X-Robots-Tag","noindex, nofollow");
  const file=req.url.startsWith(prefix) ? req.url.slice(prefix.length)||"index.html" : "";
  if (!files.has(file)||!["GET","HEAD"].includes(req.method)) return res.writeHead(404).end();
  const ext=path.extname(file);
  res.setHeader("Content-Type",types[ext]);
  res.setHeader("Cache-Control",[".png",".wav"].includes(ext)?"private,max-age=86400":"no-store");
  const src=path.join(__dirname,"..",file);
  if(file==="index.html") return res.end(fs.readFileSync(src,"utf8").replace("<html ","<html data-room='"+epoch+"' "));
  const stream=fs.createReadStream(src);
  stream.on("error",()=>res.writeHead(404).end());
  stream.pipe(res);
});
const wss=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false});
const players=new Map(),rejoins=new Map();
function refreshMarket(sender,receipt){
  for(const [socket,pilot] of players){
    const stock=battle.stock(pilot.id);
    if(stock && socket.readyState===1)socket.send(JSON.stringify({stock,receipt:socket===sender?receipt:undefined}));
  }
}
let serial=0,groupSerial=0;
const invites=new Map();
function setGroup(p,group){
  p.group=group;
  battle.team(p.id,group);
  invites.delete(p.id);
}
function leaveGroup(p){
  const old=p.group;
  setGroup(p,0);
  if(!old)return;
  const rest=[...players.values()].filter(q=>q.group===old);
  if(rest.length===1)setGroup(rest[0],0);
}
function groupAction(ws,p,{party,id}){
  if(party==="leave")return leaveGroup(p);
  const entry=[...players].find(([,q])=>q.id===id);
  if(!entry || id===p.id)return;
  const [link,q]=entry;
  if(party==="invite"){
    if(q.group || Date.now()<(p.nextInvite||0))return;
    p.nextInvite=Date.now()+1500;
    invites.set(id,{from:p.id,group:p.group,until:Date.now()+20000});
    send(link,{invite:p.id,name:p.name});
    return;
  }
  const pending=invites.get(p.id);
  if(!pending || pending.from!==id || pending.group!==q.group || pending.until<Date.now() || p.group)return;
  invites.delete(p.id);
  if(party==="accept"){
    if(!q.group)setGroup(q,++groupSerial);
    setGroup(p,q.group);
  }
}
const battle=require("../js/batalha.js")();
let previous=performance.now();
setInterval(()=>{
  const now=performance.now(),dt=Math.min(0.2,(now-previous)/1000);
  previous=now;
  if(!players.size) return;
  battle.tick(dt);
  const peers=Array.from(players.values());
  for(const p of peers){p.hp=battle.hp(p.id);p.maxHp=battle.maxHp(p.id);p.roll=battle.roll(p.id);p.repairLeft=battle.repairLeft(p.id)}
  for(const [ws,p] of players){
    const fight=battle.snapshot(p.id);
    send(ws,{fight,peers});
  }
},50);
function accept(req,socket,head){
  if(wss.clients.size>=capacity+6)return socket.destroy();
  wss.handleUpgrade(req,socket,head,ws=>wss.emit("connection",ws));
}
server.on("upgrade",(req,socket,head)=>{
  if(req.url!==prefix+"voo" || req.headers.origin!=="http://127.0.0.1:"+port) return socket.destroy();
  accept(req,socket,head);
});
function send(ws,data){
  if(ws.readyState===1&&ws.bufferedAmount<8192) ws.send(JSON.stringify(data));
}
wss.on("connection",ws=>{
  let player,windowStart=Date.now(),messages=0,lastInput=Date.now();
  ws.alive=true;
  ws.on("pong",()=>ws.alive=true);
  ws.on("error",()=>ws.terminate());
  const timeout=setTimeout(()=>{if(!player) ws.terminate()},10000);
  const idle=setInterval(()=>{if(Date.now()-lastInput>45000)ws.terminate()},10000);
  ws.on("message",raw=>{
    lastInput=Date.now();
    if(Date.now()-windowStart>=1000){windowStart=Date.now();messages=0}
    if(++messages>70) return ws.close(1008);
    if(typeof raw!=="string" && !Buffer.isBuffer(raw) || raw.length>1024)return ws.close(1009);
    let m;
    try{m=JSON.parse(raw)}catch{return ws.close(1007)}
    if(!player){
      const name=typeof m?.name==="string"?m.name.trim().normalize("NFC"):"";
      if(!name||name.length>20||/[\x00-\x1f]/.test(name)) return ws.close(4001,"Apelido inválido");
      if(players.size>=capacity) return ws.close(4002,"Sala cheia. Limite de "+capacity+" pilotos.");
      if([...players.values()].some(p=>p.name.toLowerCase()===name.toLowerCase()))return ws.close(4003,"Esse apelido já está em uso.");
      const occupied=new Set(Array.from(players.values(),p=>p.pad));
      let pad=0;
      while(occupied.has(pad))pad++;
      player={id:++serial,pad,name,group:0};
      players.set(ws,player);
      const saved=rejoins.get(m.resume);
      if(saved && saved.name===name){
        ws.saved=saved.values;rejoins.delete(m.resume);
      }
      ws.ticket=crypto.randomUUID();
      send(ws,{join:player.id,pad,capacity,ticket:ws.ticket});
      return;
    }
    if(m?.fit){
      const ok=battle.fit(player.id,m.fit.index,m.fit.part);
      ws.send(JSON.stringify({fit:ok,stock:battle.stock(player.id),fight:battle.snapshot(player.id)}));
      return;
    }
    if(Number.isSafeInteger(m?.pull)){
      battle.pull(player.id,m.pull);
      return;
    }
    if(m?.trade){
      const receipt=battle.trade(player.id,player.name,m.trade);
      refreshMarket(ws,receipt);
      return;
    }
    if(m?.claim){
      const {wreck,index,amount,slot}=m.claim;
      const taken=battle.claim(player.id,wreck,index,amount);
      ws.send(JSON.stringify({loot:{wreck,index,slot,taken},stock:wreck==="container" || typeof taken==="string"?battle.stock(player.id):undefined,fight:battle.snapshot(player.id)}));
      return;
    }
    if(m?.store){
      battle.store(player.id,m.store.amount,m.store.chest===true,m.store.cost);
      ws.send(JSON.stringify({stock:battle.stock(player.id)}));
      return;
    }
    if(m?.party)return groupAction(ws,player,m);
    if(m?.repair===true){
      const repairStarted=battle.repair(player.id,m.emergency===true);
      ws.send(JSON.stringify({repairStarted,fight:battle.snapshot(player.id),stock:battle.stock(player.id)}));
      return;
    }
    const dock=m?.dock;
    const engine=m?.engine===2?2:m?.engine===1?1:0;
    if(dock){
      if(!Array.isArray(dock)||dock.length!==4||!dock.every(Number.isFinite))return;
      const [site,index,opened,time]=dock;
      if(!Number.isInteger(site)||site<0||site>4||!Number.isInteger(index)||index<0||
         index>=(site===0?6:2)||opened<0||opened>1||time< -1||time>10)return;
    }
    if(dock || engine)m=m.controls;
    if(!Array.isArray(m)||![9,10,11,12,13].includes(m.length)||!m.every(v=>Number.isFinite(v)&&Math.abs(v)<1e8)) return;
    if(![0,1].includes(m[4]) || m[3]<0 || m[3]>1 || !Number.isInteger(m[7]) || m[7]<-1 || (m[7]>serial+3 && !battle.hasPirate(m[7])))return;
    // As rajadas extras não alteram a reserva. A primeira solicitação tem prioridade.
    if(m.length!==11 && m.length!==13){
      player.engine=m[4]?0:engine;
      if(dock && !m[4] && [...players.values()].some(p=>p!==player && p.dock?.[0]===dock[0] && p.dock[1]===dock[1])){
        send(ws,{occupied:dock.slice(0,2)});
        player.dock=null;
      }else player.dock=m[4]?null:dock||null;
    }
    player.state=m.slice(0,6);
    player.scraper=m[9]===1 || m[9]===4;
    player.model=player.scraper?1:m[9]===5?4:[2,3].includes(m[9])?m[9]:0;
    battle.input(player.id,m);
    if(ws.saved){
      battle.restore(player.id,ws.saved);
      ws.send(JSON.stringify({stock:battle.stock(player.id),restored:ws.saved.hold}));
      ws.saved=null;
    }
  });
  ws.on("close",()=>{
    clearTimeout(timeout);
    clearInterval(idle);
    if(players.delete(ws)){
      leaveGroup(player);
      const values=battle.remove(player.id)||ws.saved;
      if(values){
        const ticket=ws.ticket;
        rejoins.set(ticket,{name:player.name,values});
        setTimeout(()=>rejoins.delete(ticket),120000).unref();
        refreshMarket();
      }
    }
  });
});
setInterval(()=>{for(const ws of wss.clients){
  if(!ws.alive) ws.terminate();
  else {ws.alive=false;ws.ping()}
}},15000);
server.listen(port,"127.0.0.1",()=>{
  console.log("http://127.0.0.1:"+port+prefix);
  fs.writeFileSync(path.join(dir,"porta.txt"),String(port));
  if(process.argv.includes("--online"))require("./online.cjs")(client=>wss.emit("connection",client),capacity);
  fs.writeFileSync(path.join(dir,"sala.txt"),prefix);
  fs.writeFileSync(path.join(dir,"server.pid"),String(process.pid));
});
