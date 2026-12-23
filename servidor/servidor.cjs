"use strict";
const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const crypto=require("node:crypto");
const dir=path.join(process.env.LOCALAPPDATA||require("node:os").homedir(),"LonerServer");
fs.mkdirSync(dir,{recursive:true});
const {WebSocketServer}=require(fs.existsSync(path.join(dir,"package","package.json"))?path.join(dir,"package"):"ws");
const previousRoom=process.env.LONER_ROOM;
const prefix=/^\/[a-f0-9]{40}\/$/.test(previousRoom) ? previousRoom : "/"+crypto.randomBytes(20).toString("hex")+"/";
const files=new Set(("index.html css/style.css audio/loops.js js/oris.js js/cargas.js js/script.js js/rede.js js/batalha.js js/combate.js imagens/naves/pirata.png imagens/naves/base-pirata.png "+
 "imagens/cenarios/asteroides.png imagens/itens/bomba.png imagens/cenarios/cabine.png imagens/itens/cargas.png imagens/itens/cobre.png imagens/itens/microrrobos.svg imagens/personagens/luma.png imagens/naves/nave-inicial-corrigida.png imagens/naves/nave-mae.png imagens/cenarios/oris.png imagens/personagens/piloto.png imagens/cenarios/universo.png "+
 "audio/wav/torre.wav audio/wav/pouso.wav audio/wav/partida.wav audio/wav/viagem.wav audio/wav/batalha.wav audio/wav/mineracao.wav").split(" "));
const types={".svg":"image/svg+xml",".js":"application/javascript",".html":"text/html; charset=utf-8",".css":"text/css",".png":"image/png",".wav":"audio/wav"};
const epoch=Date.now();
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
const players=new Map();
const battle=require("../js/batalha.js")();
let previous=performance.now();
setInterval(()=>{
  const now=performance.now(),dt=Math.min(0.2,(now-previous)/1000);
  previous=now;
  if(!players.size) return;
  battle.tick(dt);
  for(const [ws,p] of players){
    const fight=battle.snapshot(p.id);
    if(fight) send(ws,{fight});
  }
},33);
server.on("upgrade",(req,socket,head)=>{
  const origin=req.headers.origin;
  if(req.url!==prefix+"voo" || !["https://"+req.headers.host,"http://127.0.0.1:8789"].includes(origin) || wss.clients.size>=10) return socket.destroy();
  wss.handleUpgrade(req,socket,head,ws=>wss.emit("connection",ws));
});
function send(ws,data){
  if(ws.readyState===1&&ws.bufferedAmount<8192) ws.send(JSON.stringify(data));
}
wss.on("connection",ws=>{
  let player,windowStart=Date.now(),messages=0;
  ws.alive=true;
  ws.on("pong",()=>ws.alive=true);
  ws.on("error",()=>ws.terminate());
  const timeout=setTimeout(()=>{if(!player) ws.terminate()},10000);
  ws.on("message",raw=>{
    if(Date.now()-windowStart>=1000){windowStart=Date.now();messages=0}
    if(++messages>70) return ws.close(1008);
    let m;
    try{m=JSON.parse(raw)}catch{return ws.close(1007)}
    if(!player){
      const name=typeof m?.name==="string"?m.name.trim().normalize("NFC"):"";
      if(!name||name.length>20||/[\x00-\x1f]/.test(name)) return ws.close(4001,"Apelido inválido");
      if(players.size>=2) return ws.close(4002,"Sala cheia. Já há dois pilotos.");
      if([...players.values()].some(p=>p.name.toLowerCase()===name.toLowerCase()))return ws.close(4003,"Esse apelido já está em uso.");
      player={id:[...players.values()].some(p=>p.id===1)?2:1,name};
      players.set(ws,player);
      send(ws,{join:player.id});
      for(const [other,p] of players) if(other!==ws){send(ws,{peer:p});send(other,{peer:player})}
      return;
    }
    if(m?.repair===true){
      const repairStarted=battle.repair(player.id,m.emergency===true);
      ws.send(JSON.stringify({repairStarted,fight:battle.snapshot(player.id)}));
      return;
    }
    if(!Array.isArray(m)||![6,9].includes(m.length)||!m.every(v=>Number.isFinite(v)&&Math.abs(v)<1e8)) return;
    player.state=m.slice(0,6);
    if(m.length===9) battle.input(player.id,m);
    player.repairTime=battle.repairTime(player.id);
    for(const other of players.keys()) if(other!==ws)send(other,{peer:player});
  });
  ws.on("close",()=>{
    clearTimeout(timeout);
    if(players.delete(ws)){
      battle.remove(player.id);
      for(const other of players.keys()) send(other,{peer:null});
    }
  });
});
setInterval(()=>{for(const ws of wss.clients){
  if(!ws.alive) ws.terminate();
  else {ws.alive=false;ws.ping()}
}},15000);
server.listen(8789,"127.0.0.1",()=>{
  console.log("http://127.0.0.1:8789"+prefix);
  fs.writeFileSync(path.join(dir,"sala.txt"),prefix);
  fs.writeFileSync(path.join(dir,"server.pid"),String(process.pid));
});
