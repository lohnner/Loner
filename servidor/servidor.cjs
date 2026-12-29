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
const files=new Set("index.html vendor/peerjs/peerjs.min.js css/painel.css mar/conexao.js mar/deque.css mar/mundo.js mar/barco.js mar/jogo.js mar/ondas.js mar/porto.png mar/ilhas.png".split(" "));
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
const mundo=require("../mar/mundo.js")();
const contas=require("./pilotos.cjs")(path.join(dir,"Mare"));
const players=new Map();
function salvar(socket,p){
  const values=mundo.salvar(p);
  const json=JSON.stringify(values);
  if(socket.saved===json)return;
  try{
    contas.save(socket.key,{...socket.auth,values});
    socket.saved=json;
  }catch{send(socket,{saveError:true})}
}
setInterval(()=>{for(const [s,p] of players)salvar(s,p)},3000).unref();
wss.on("connection",socket=>{
  let p,janela=Date.now(),count=0;
  const timeout=setTimeout(()=>{if(!p)socket.terminate()},180000);
  socket.alive=true;
  socket.on("pong",()=>socket.alive=true);
  socket.on("error",()=>socket.terminate());
  socket.on("message",async raw=>{
    if(Date.now()-janela>1000){count=0;janela=Date.now()}
    if(++count>70||raw.length>1024)return socket.close(1008);
    let req;
    try{req=JSON.parse(raw)}catch{return socket.close(1007)}
    if(!req||typeof req!=="object")return;
    if(p){mundo.acao(p,req);return}
    if(socket.checking)return;
    const name=typeof req.name==="string"?req.name.trim().normalize("NFC"):"";
    if(!name||name.length>20||/[\x00-\x1f]/.test(name))return socket.close(4001,"Nome inválido");
    const key=name.toLowerCase().normalize("NFC");
    const ocupado=()=>players.size>=capacity||[...players.keys()].some(s=>s.key===key);
    if(ocupado())return socket.close(4003,"Sala cheia ou capitão a bordo.");
    socket.checking=true;
    try{
      const auth=await contas.authenticate(socket,key,req.pin);
      if(socket.readyState!==1)return;
      if(auth.prompt)return send(socket,auth.prompt);
      if(auth.error)return socket.close(4004,auth.error);
      if(ocupado())return socket.close(4003,"Sala cheia ou capitão a bordo.");
      clearTimeout(timeout);socket.registration=null;socket.key=key;
      const {salt,hash,values}=auth.record;
      socket.auth={salt,hash};
      p=mundo.jogador(name,values);
      players.set(socket,p);
    }catch{return socket.close(4005,"Falha ao acessar a conta.")}
    finally{socket.checking=false}
  });
  socket.on("close",()=>{
    clearTimeout(timeout);
    if(!players.delete(socket))return;
    salvar(socket,p);mundo.navios.splice(mundo.navios.indexOf(p),1);
  });
});
let ultimo=performance.now();
setInterval(()=>{
  const agora=performance.now(),dt=Math.min(.2,(agora-ultimo)/1000);ultimo=agora;
  if(!players.size)return;
  for(let t=dt;t>0;t-=1/60)mundo.avancar(Math.min(t,1/60));
  const eventos=mundo.eventos.splice(0);
  const navios=mundo.navios.map(({x,y,v,a,id,nome,nivel,npc,hp,max})=>({x,y,v,a,id,nome,nivel,npc,hp,max}));
  for(const [s,eu] of players){
    const perto=b=>mundo.dist(eu,b)<1450;
    send(s,{eu,navios,tiros:mundo.tiros.filter(perto),barris:mundo.barris.filter(perto),eventos:eventos.filter(e=>perto(e)||e.id===eu.id)});
  }
},50);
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
