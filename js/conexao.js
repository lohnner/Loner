"use strict";
const publicRoom="loner-e90-playtest-890e72f1d5c4-pvp";
if(typeof module!=="undefined")module.exports=publicRoom;
function gameConnection(){
  const peer=new Peer({secure:true});
  peer.on("connection",incoming=>incoming.close());
  let link;
  const socket={
    readyState:0,
    get bufferedAmount(){return link?.dataChannel?.bufferedAmount||0},
    async roundTrip(){
      const stats=await link.peerConnection.getStats();
      for(const entry of stats.values()){
        if(entry.type!=="transport" || !entry.selectedCandidatePairId)continue;
        const pair=stats.get(entry.selectedCandidatePairId);
        if(Number.isFinite(pair?.currentRoundTripTime))return pair.currentRoundTripTime*1000;
      }
      return null;
    },
    send(data){if(link?.open)link.send(data)},
    close(reason=""){
      if(socket.readyState===3)return;
      socket.readyState=3;
      peer.destroy();
      socket.onclose?.({reason});
    }
  };
  peer.on("open",()=>{
    if(link)return;
    link=peer.connect(publicRoom,{serialization:"json",reliable:true,label:"loner-v1"});
    link.on("open",()=>{socket.readyState=1;socket.onopen()});
    link.on("data",data=>{
      if(typeof data!=="string")return;
      let parsed;
      try{parsed=JSON.parse(data)}catch{return}
      if(parsed?.rejected)return socket.close(parsed.rejected);
      socket.onmessage({data});
    });
    link.on("close",()=>socket.close());
    link.on("error",()=>socket.close());
  });
  peer.on("error",()=>{if(!link?.open)socket.close("Sala de teste indisponível. Tente novamente.")});
  return socket;
}
