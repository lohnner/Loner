"use strict";
const {EventEmitter}=require("node:events");
const path=require("node:path");
const publicRoom=require("../mar/conexao.js");
const modules=path.join(require("node:os").homedir(),".cache","codex-runtimes","codex-primary-runtime","dependencies","node","node_modules");
const {chromium}=require(require.resolve("playwright",{paths:[__dirname,modules]}));

// O Edge mantém os canais de dados WebRTC. A simulação e os pilotos ficam em memória no Node.
module.exports=async function host(join,capacity){
  const clients=new Map();
  let browser;
  try{
    browser=await chromium.launch({channel:"msedge",headless:true,args:["--disable-gpu"]});
    const page=await browser.newPage();
    const emit=(id,event,data)=>page.evaluate(([id,event,data])=>{
      const link=window.links.get(id);
      if(!link)return;
      if(event==="close"){
        if(link.open && data)link.send(JSON.stringify({rejected:data}));
        setTimeout(()=>link.close(),120);
      }else if(link.open && link.dataChannel.bufferedAmount<16384)link.send(data);
    },[id,event,data]).catch(()=>{});
    await page.exposeFunction("gameEvent",(id,event,data)=>{
      if(!Number.isSafeInteger(id))return;
      const client=clients.get(id);
      if(event==="join" && !client){
        if(clients.size>=capacity+4)return emit(id,"close","Sala cheia.");
        const pilot=new EventEmitter();
        pilot.readyState=1;
        pilot.bufferedAmount=0;
        pilot.send=msg=>{
          pilot.bufferedAmount+=msg.length;
          emit(id,"state",msg).finally(()=>pilot.bufferedAmount-=msg.length);
        };
        pilot.close=(_,reason)=>{
          if(!clients.delete(id))return;
          pilot.readyState=3;
          pilot.emit("close");
          emit(id,"close",reason);
        };
        pilot.terminate=pilot.close;
        clients.set(id,pilot);
        join(pilot);
      }else if(event==="play" && client)client.emit("message",data);
      else if(event==="leave" && client)client.close();
    });
    page.on("console",msg=>{if(msg.text()==="Sala WebRTC ativa")console.error(msg.text())});
    await page.addScriptTag({path:path.resolve(__dirname,"../vendor/peerjs/peerjs.min.js")});
    await page.evaluate(({id,capacity})=>{
      window.links=new Map();
      let serial=0;
      const host=new Peer(id,{secure:true});
      host.on("open",()=>console.log("Sala WebRTC ativa"));
      host.on("connection",link=>{
        if(link.label!=="loner-v1" || link.serialization!=="json" || links.size>=capacity+5){link.close();return}
        const key=++serial;
        links.set(key,link);
        const leave=()=>{if(links.delete(key))gameEvent(key,"leave")};
        link.on("open",()=>gameEvent(key,"join"));
        link.on("close",leave);
        link.peerConnection?.addEventListener("connectionstatechange",()=>{
          if(["closed","failed"].includes(link.peerConnection?.connectionState))leave();
        });
        link.on("error",()=>{leave();link.close()});
        link.on("data",data=>{
          if(typeof data!=="string" || data.length>1024){leave();link.close();return}
          gameEvent(key,"play",data);
        });
        setTimeout(()=>{if(!link.open){leave();link.close()}},12000);
      });
      host.on("disconnected",()=>setTimeout(()=>{if(!host.destroyed && host.disconnected)host.reconnect()},4000));
      host.on("error",()=>{if(host.destroyed)window.close()});
    },{id:publicRoom,capacity});
    await new Promise(resolve=>{
      page.once("close",resolve);
      page.once("crash",resolve);
      browser.once("disconnected",resolve);
    });
  }catch(error){console.error("WebRTC:",error.message)}
  finally{
    for(const client of clients.values())client.close();
    if(browser)await browser.close().catch(()=>{});
    setTimeout(()=>host(join,capacity),6000);
  }
};
