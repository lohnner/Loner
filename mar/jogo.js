"use strict";
const $=id=>document.getElementById(id),m=arquipelago(),tela=$("universe"),c=tela.getContext("2d"),agua=oceano($("ocean"));
const online=!!document.documentElement.dataset.room||location.hostname==="lohnner.github.io";
const arte=["porto","ilhas"].map(nome=>{const img=new Image();img.src="mar/"+nome+".png";return img});
let eu,ws,tempo=0,anterior=performance.now(),inicio=0,xp0=0,abates0=0,w,h,z,forca,ponteiro,rota,zoom=1,combate=true,cache="",lote,drag,aba=0;
const teclas=new Set(),efeitos=[],diario=[];
const pausa=()=>!online&&document.querySelector("dialog[open]");
function gravar(){
  if(!online&&eu)try{localStorage.setItem(chave(eu.nome),JSON.stringify(m.salvar(eu)))}catch{$("coords").textContent="Falha ao salvar"}
}
const chave=nome=>"mare.v1."+nome.toLowerCase().normalize("NFC");
function acao(op,dados={}){
  if(!eu)return;
  if(online){if(ws?.readyState===1)ws.send(JSON.stringify({op,...dados}))}
  else m.acao(eu,{op,...dados});
}
function leme(s){
  acao("leme",{s,v:Number(teclas.has("d"))-Number(teclas.has("a"))});
}
function escrever(texto,tipo=0){
  diario.unshift([new Date().toLocaleTimeString("pt-BR"),texto,tipo]);diario.length=Math.min(diario.length,60);listar();
}
function listar(){
  $("events").replaceChildren();
  for(const [hora,txt,tipo] of diario){
    if(aba&&tipo!==aba)continue;
    const d=document.createElement("div"),stamp=document.createElement("time");
    d.className="event"+tipo;stamp.textContent=hora;d.append(stamp,txt);$("events").append(d);
  }
}
document.querySelectorAll(".logTabs button").forEach((b,i,lista)=>b.onclick=()=>{
  aba=i;lista.forEach(el=>el.setAttribute("aria-pressed",el===b));listar()
});
let audio,ruido,vento,ligado=true;
function iniciarSom(){
  if(!ligado||audio)return;
  audio=new AudioContext();ruido=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate);
  const d=ruido.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const fonte=audio.createBufferSource(),f=audio.createBiquadFilter();vento=audio.createGain();vento.gain.value=.03;
  fonte.buffer=ruido;fonte.loop=true;f.frequency.value=680;fonte.connect(f).connect(vento).connect(audio.destination);fonte.start();
}
addEventListener("pointerdown",iniciarSom);addEventListener("keydown",iniciarSom);
$("som").onclick=()=>{ligado=!ligado;$("som").textContent=ligado?"Som ligado":"Sem som";if(ligado){iniciarSom();audio.resume()}else audio?.suspend()};
function som(tipo){
  if(!audio||!ligado)return;
  const t=audio.currentTime,grave=["fogo","explosao"].includes(tipo);
  const f=audio.createBiquadFilter(),g=audio.createGain(),s=audio.createBufferSource();s.buffer=ruido;
  const dur=grave?.95:.4;
  f.frequency.setValueAtTime(grave?2300:3800,t);f.frequency.exponentialRampToValueAtTime(grave?65:360,t+dur*.55);
  g.gain.setValueAtTime(grave?.72:.18,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);
  s.connect(f).connect(g).connect(audio.destination);s.start();s.stop(t+dur);
  if(grave){
    const osc=audio.createOscillator(),amp=audio.createGain();osc.frequency.setValueAtTime(135,t);osc.frequency.exponentialRampToValueAtTime(34,t+.29);
    amp.gain.setValueAtTime(.42,t);amp.gain.exponentialRampToValueAtTime(.001,t+.5);osc.connect(amp).connect(audio.destination);osc.start();osc.stop(t+.52);
  }
}
function efeitosDoMundo(){
  for(const e of m.eventos.splice(0)){
    if(m.dist(e,eu)<800){
      if(["acerto","fogo","agua","explosao"].includes(e.tipo)){
        efeitos.push({...e,t:tempo});som(e.tipo);
      }
      if(e.tipo==="acerto"&&e.autor===eu.id)escrever("Acerto no casco inimigo · "+e.dano+" de dano.",2);
    }
    if(e.id!==eu.id)continue;
    if(e.tipo==="vitoria")escrever("Navio afundado! +"+e.ganho+" XP. Aproxime-se do saque e pressione F.",1);
    if(e.tipo==="acerto")escrever("Seu casco perdeu "+e.dano+" PV.",2);
    if(e.tipo==="resgate"){document.querySelectorAll("dialog[open]").forEach(d=>d.close());escrever("Resgatado. Sua carga ficou nos destroços.",2)}
    if(e.tipo==="melhoria")escrever("Você assumiu o comando do "+m.frota(eu)[0]+"!",1);
    if(e.tipo==="usar")escrever("Suprimento utilizado.");
  }
}
function iniciar(p){
  eu=p;inicio=tempo;xp0=p.xp;abates0=p.abates;
  $("entrada").close();$("callsign").textContent=eu.nome;modo(true);
  escrever(eu.nome+" a bordo. Use W para abrir as velas e A / D para virar.");
  escrever("Mire pelo costado e clique para disparar. A faixa dourada indica o lado escolhido.",2);
  atualizar();
}
function solo(nome){
  let salvo;try{salvo=JSON.parse(localStorage.getItem(chave(nome)));localStorage.setItem("mare.ultimo",nome)}catch{}
  iniciar(m.jogador(nome,salvo));
}
function conectar(nome){
  ws=location.hostname==="lohnner.github.io"?gameConnection():new WebSocket(new URL("voo",location.href).href.replace("http:","ws:"));
  ws.onopen=()=>ws.send(JSON.stringify({name:nome}));
  ws.onmessage=e=>{
    const msg=JSON.parse(e.data);
    if(msg.saveError)escrever('Não foi possível salvar o progresso.',2);
    if(msg.needPin||msg.newPin){
      $("nome").hidden=true;$("pin").hidden=false;$("pin").readOnly=!!msg.newPin;
      $("pin").type=msg.newPin?"text":"password";$("pin").value=msg.newPin||"";
      $("convite").textContent=msg.newPin?"Anote seu PIN de quatro dígitos para retomar a viagem.":msg.incorrect?"PIN incorreto. Tente novamente.":"Digite seu PIN para continuar.";
      $("entrar").disabled=false;$("pin").focus();return;
    }
    if(msg.eu){
      m.navios=msg.navios;m.tiros=msg.tiros;m.barris=msg.barris;m.eventos.push(...msg.eventos);
      if(!eu)iniciar(msg.eu);else Object.assign(eu,msg.eu);
    }
  };
  ws.onclose=e=>{
    eu=null;document.querySelectorAll("dialog[open]").forEach(d=>d.close());
    $("nome").hidden=false;$("pin").hidden=true;$("pin").value="";$("entrar").disabled=false;
    $("convite").textContent=e.reason||"Conexão encerrada. Entre novamente.";$("entrada").showModal();
  };
}
$("entrada").oncancel=e=>e.preventDefault();
$("entrada").querySelector("form").onsubmit=e=>{
  e.preventDefault();const nome=$("nome").value.trim();if(!nome)return;
  if(!online)return solo(nome);
  $("entrar").disabled=true;
  if($("pin").hidden)conectar(nome);else ws.send(JSON.stringify({name:nome,pin:$("pin").value}));
};
$("trocar").onclick=()=>{gravar();if(!online)try{localStorage.removeItem("mare.ultimo")}catch{}location.reload()};
addEventListener("pagehide",()=>{gravar();ws?.close()});setInterval(gravar,3000);
function modo(b){
  combate=b;$("viajar").setAttribute("aria-pressed",!b);$("batalha").setAttribute("aria-pressed",b);
  tela.style.cursor=b?"crosshair":"pointer";
}
function abrir(id){
  teclas.clear();leme();$(id).showModal();
}
function mapa(){
  if($("mapa").open)return $("mapa").close();
  abrir("mapa");carta(true);
}
function cais(){
  if($("cais").open)return $("cais").close();
  if(!m.porto(eu))return;
  acao("atracar");abrir("cais");atualizar();
}
$("cais").onclose=()=>acao("sair");
$("viajar").onclick=()=>modo(false);$("batalha").onclick=()=>modo(true);
$("painel").onclick=()=>document.body.classList.toggle("compacto");
$("ajuda").onclick=()=>abrir("info");$("atracar").onclick=cais;
$("worldMap").onclick=$("radar").onclick=$("mapMobile").onclick=mapa;
$("zoomIn").onclick=()=>zoom=Math.min(zoom*1.5,3);$("zoomOut").onclick=()=>zoom=Math.max(zoom/1.5,.35);
$("limpar").onclick=()=>{rota=null;$("mapa").close()};
$("tracar").onclick=()=>{rota=maisProximo(m.portos);escrever("Rota marcada para "+rota.nome+".")};
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>b.closest("dialog").close());
function maisProximo(lista){return lista.reduce((a,b)=>!a||m.dist(eu,b)<m.dist(eu,a)?b:a,null)}
function saque(){const b=maisProximo(m.barris);return b&&m.dist(eu,b)<125?b:null}
function saquear(){const b=saque();if(b){leme(0);inventario("l",b.id)}}
$("prompt").onclick=()=>saque()?saquear():cais();
function tecla(k){
  if(k==="i")inventario();if(k==="m")mapa();if(k==="h")cais();if(k==="f")saquear();
  if(k==="1"||k==="2")modo(k==="2");
  if(k===" ")leme(0);
  if(k==="w"||k==="s")leme(Math.max(0,Math.min(3,eu.velas+(k==="w"?1:-1))));
  if(k==="a"||k==="d"){teclas.add(k);leme()}
}
addEventListener("keydown",e=>{
  if(!eu||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
  const k=e.key.toLowerCase(),dlg=document.querySelector("dialog[open]");
  if(dlg){if(k==="i"&&$("cargo").open||k==="m"&&$("mapa").open||k==="h"&&$("cais").open)dlg.close();return}
  if("wasd 12imhf".includes(k)){e.preventDefault();tecla(k)}
});
addEventListener("keyup",e=>{if(teclas.delete(e.key.toLowerCase()))leme()});
addEventListener("blur",()=>{teclas.clear();leme();gravar()});
$("velas").onclick=()=>leme((eu.velas+1)%4);
document.querySelectorAll("[data-dir]").forEach(b=>{
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);tecla(+b.dataset.dir===1?"d":"a")};
  b.onlostpointercapture=()=>{teclas.clear();leme()};
});
function apontar(e){
  const r=tela.getBoundingClientRect();
  ponteiro={x:e.clientX-r.left,y:e.clientY-r.top};
}
function alvo(){return {x:eu.x+(ponteiro.x-w/2)/z,y:eu.y+(ponteiro.y-h/2)/z/passoY}}
tela.onpointermove=apontar;tela.onpointerleave=()=>ponteiro=null;
tela.onclick=e=>{
  if(!eu)return;
  if(!combate){apontar(e);rota=alvo();return}
  apontar(e);const a=alvo(),r=m.mira(eu,a.x,a.y);
  if(r.motivo)return escrever(r.motivo+".",2);
  acao("tiro",a);
};
const icones={
  ouro:'<g fill="#ed9c19" stroke="#733a12" stroke-width="2">'+[41,34,27,20].map(y=>'<ellipse cx="25" cy="'+y+'" rx="19" ry="9"/>').join("")+'</g><circle cx="42" cy="37" r="16" stroke="#b86a14" stroke-width="3" fill="#ffcf44"/><path fill="#a75713" d="M42 26l7 11-7 11-7-11z"/>',
  madeira:'<g transform="rotate(-32 32 32)" stroke="#532511" stroke-width="2">'+[11,24,37].map(y=>'<rect x="7" y="'+y+'" width="50" height="14" rx="2" fill="#c17939"/><path stroke="#f5c482" d="M10 '+(y+3)+'h44"/><path d="M13 '+(y+8)+'h3m31 0h3"/>').join("")+'</g>',
  rum:'<g transform="rotate(22 32 32)"><path fill="#964224" stroke="#ffc480" stroke-width="3" d="M26 5h12v14q11 6 11 16v20H15V35q0-10 11-16z"/><path stroke="#edab4e" stroke-width="7" d="M23 9h18"/><path stroke="#ecd7a1" stroke-width="16" d="M16 39h32"/><path d="M32 32l6 7-6 7-6-7z" fill="#9b3821"/></g>',
  seda:'<path fill="#a45fb2" stroke="#fad1f6" stroke-width="3" d="M7 24l37-14 13 16-8 24-39 5z"/><path fill="#eeb74b" d="M18 20l8-3 13 34-9 1z"/>',
  rubi:'<path fill="#dc223a" stroke="#ffb576" stroke-width="3" d="M6 24l13-14h26l13 14-26 32z"/><path fill="#ff8782" d="M6 24l26-14-9 14 9 32z"/><path fill="#910f32" d="M32 56l10-32h16z"/>'
};
function slots(el,lista,origem){
  el.replaceChildren();
  lista.forEach((s,i)=>{
    const b=document.createElement("button");b.className="item";
    if(s){
      b.draggable=true;b.title=m.tipos[s.k][0]+" × "+s.n;
      b.innerHTML='<svg viewBox="0 0 64 64">'+icones[s.k]+'</svg><b>'+s.n+'</b>';
      b.ondragstart=e=>{drag={i,origem};e.dataTransfer.setData("text/plain",s.k)};
      b.ondragend=()=>drag=null;
      b.onclick=()=>{
        if(origem!=="b"||cache==="c")acao("mover",{origem,alvo:origem==="b"?"c":"b",i,j:-1,lote});
        else if(el.id==="quickSlots")inventario();
        else acao("usar",{i});
      };
      b.oncontextmenu=e=>{e.preventDefault();if(origem==="b")acao("usar",{i})};
    }else b.innerHTML="<small>"+(i+1)+"</small>";
    b.ondragover=e=>e.preventDefault();
    b.ondrop=e=>{e.preventDefault();if(drag)acao("mover",{...drag,alvo:origem,j:i,lote});drag=null};
    el.append(b);
  });
}
let ultima="",arteNivel=-1;
function inventario(tipo="",id){
  cache=tipo;lote=id;ultima="";
  $("cachePanel").hidden=!tipo;document.querySelector(".profile").hidden=!!tipo;
  $("cacheName").textContent=tipo==="c"?"Baú do porto":"Destroços";
  $("lootHint").textContent=tipo?"Clique ou arraste para transferir itens.":"Arraste para organizar. Clique nas tábuas para reparar 10 PV ou no rum para ganhar velocidade. No porto, clique no ouro para depositar.";
  abrir("cargo");atualizar();
}
$("cargo").onclose=()=>{cache="";ultima="";gravar()};
$("openHold").onclick=$("bagMobile").onclick=()=>inventario();
$("bau").onclick=()=>inventario("c");
for(const id of ["depositar","comprar","melhorar","vender"])$(id).onclick=()=>acao(id);
$("sacar").onclick=()=>{const i=Number(prompt("Quantos dobrões deseja sacar?",eu.cofre));if(i>0)acao("sacar",{i})};
function atualizar(){
  if(!eu)return;
  const [nome,classe,hp,n,min,max]=m.frota(eu),base=m.porto(eu),ouro=m.qtd(eu.bolsa,"ouro"),ocup=eu.bolsa.filter(Boolean).length;
  const texto=(id,valor)=>{if($(id).textContent!==String(valor))$(id).textContent=valor};
  const lot=cache==="l"?m.barris.find(b=>b.id===lote&&b.vida>0&&m.dist(b,eu)<125):null;
  if(cache==="l"&&!lot)$("cargo").close();
  const chave=JSON.stringify([eu.bolsa,eu.bau,lot?.items,eu.cofre]);
  if(chave!==ultima){
    ultima=chave;slots($("quickSlots"),eu.bolsa,"b");slots($("slots"),eu.bolsa,"b");
    if(cache)slots($("cacheSlots"),lot?.items||eu.bau,cache);
    texto("occupied",ocup+"/10");texto("count",ocup+" / 10");$("cargoFill").style.width=ocup*10+"%";
    texto("balance",ouro+" dobrões no porão · "+eu.cofre+" no cofre");
  }
  if(arteNivel!==eu.nivel){
    arteNivel=eu.nivel;
    for(const id of ["shipArt","retrato"]){
      const g=$(id).getContext("2d");g.clearRect(0,0,260,260);g.save();g.translate(126,148);g.scale(2.25-eu.nivel*.3,2.25-eu.nivel*.3);barco(g,{...eu,a:.63},0);g.restore();
    }
    texto("modelName",nome);texto("classe",classe);texto("shipDamage",n+" × "+min+" – "+max);texto("nomeBarco",nome);
  }
  texto("ficha",classe+" · "+Math.ceil(eu.hp)+" de "+hp+" PV · "+n+(n>1?" canhões":" canhão")+" por lado");
  texto("hpTxt",Math.ceil(eu.hp)+" / "+hp);$("hp").style.width=100*eu.hp/hp+"%";
  texto("carteira","Porão · "+ouro+" dobrões");texto("conta",eu.cofre+" dobrões");
  texto("shipMode",base?"Em porto":combate?"Combate":"Viagem");
  texto("vela",eu.impulso?"RUM "+Math.ceil(eu.impulso)+" s":"VELAS "+eu.velas+"/3");texto("speed",(eu.v*.1).toFixed(1).replace(".",",")+" nós");
  $("bar").style.width=eu.velas*100/3+"%";texto("earnedXP","+"+(eu.xp-xp0)+" XP");texto("kills",eu.abates-abates0);
  texto("elapsedFlight",new Date((tempo-inicio)*1000).toISOString().slice(11,19));
  const mar=base?.nome||(forca>.83?"Mar das Tormentas":"Costa do Âmbar");
  texto("currentRegion",mar);texto("sector",quadrante(eu));
  texto("coords",Math.round(eu.x)+" E · "+Math.round(-eu.y)+" N");
  $("atracar").disabled=!base;
  texto("missao",rota?"Destino · "+(rota.nome||quadrante(rota)):eu.nivel===2?"Mestre dos mares":eu.abates?"Rumo ao brigue":"Batismo de fogo");
  texto("hint",rota?Math.round(m.dist(rota,eu))+" m até a marca. Siga a bússola dourada.":!combate?"Clique no mar ou abra o mapa com M para marcar um destino.":eu.abates?"Saqueie os destroços com F. Deposite dobrões no cais para melhorar seu barco.":"Afunde um corsário. Mire pelo lado do barco e clique um pouco à frente do alvo.");
  if(rota&&m.dist(rota,eu)<(rota.r||0)+80){rota=null;escrever("Destino alcançado.")}
  const perto=saque();$("prompt").hidden=!perto&&!base;texto("prompt",perto?"F · Recolher saque":"H · Atracar em "+mar);
  document.querySelectorAll("#guns b").forEach((b,i)=>b.textContent=eu.rec[i]?eu.rec[i].toFixed(1)+" s":"Pronto");
  const progresso=[["Capitão",eu.xp,100,"#f7c76b"],["Artilharia",eu.abates,5,"#75d7c9"],["Estaleiro",eu.nivel,2,"#ff8976"]];
  const xp=JSON.stringify(progresso);
  if($("xpRows").dataset.xp!==xp){
    $("xpRows").dataset.xp=xp;$("xpRows").innerHTML=progresso.map(([rot,v,max,cor],i)=>'<div style="--xp:'+cor+'"><strong>'+rot+'</strong><b>Nv. '+(1+(i===2?v:Math.floor(v/max)))+'</b><span>'+(i===2?v:v%max)+' / '+max+'</span><progress max="'+max+'" value="'+(i===2?v:v%max)+'"></progress></div>').join("");
  }
  if($("cais").open){
    texto("portoNome",base?.nome||"Cais");texto("saldo","Cofre · "+eu.cofre+" dobrões");
    const custo=eu.nivel?380:100;
    texto("melhorar",eu.nivel===2?"Brigue equipado":m.modelos[eu.nivel+1][1]+" · "+custo+" dobrões");
    $("melhorar").disabled=eu.nivel===2||eu.cofre<custo;$("comprar").disabled=eu.cofre<6||!eu.bolsa.some(s=>!s||s.k==="madeira"&&s.n<10);
    $("depositar").disabled=!ouro;$("sacar").disabled=!eu.cofre;$("vender").disabled=!eu.bolsa.some(s=>s&&["seda","rubi"].includes(s.k));
  }
  carta(false);if($("mapa").open)carta(true);
}
function quadrante(p){return String.fromCharCode(65+Math.min(7,Math.floor((p.x+3400)/850)))+(1+Math.min(7,Math.floor((p.y+3400)/850)))}
function carta(grande){
  const el=$(grande?"atlas":"radar"),g=el.getContext("2d"),W=el.width,H=el.height,k=grande?W/6800:W*zoom/1940;
  const X=x=>W/2+(x-(grande?0:eu.x))*k,Y=y=>H/2+(y-(grande?0:eu.y))*k;
  g.fillStyle=grande?"#143540":"#0b2933";g.fillRect(0,0,W,H);
  g.lineWidth=1;g.strokeStyle="#82c4b94a";
  for(let i=-3400;i<=3400;i+=850){g.beginPath();g.moveTo(X(i),0);g.lineTo(X(i),H);g.moveTo(0,Y(i));g.lineTo(W,Y(i));g.stroke()}
  const ponto=(b,r,cor)=>{g.beginPath();g.arc(X(b.x),Y(b.y),r,0,7);g.fillStyle=cor;g.fill()};
  for(const b of m.ilhas){
    const base=m.portos.includes(b);
    ponto(b,Math.max(5,b.r*k),"#eac281");ponto(b,Math.max(3,b.r*k-3),base?"#cb822e":"#418571");
    if(base||grande&&b.nome){
      g.fillStyle="#ffdf94";g.textAlign="center";g.font=grande?"bold 20px Georgia":"bold 17px Segoe UI";
      g.fillText(b.nome,X(b.x),Y(b.y)-b.r*k-7);
    }
  }
  for(const b of m.navios)if(b.id!==eu.id)ponto(b,grande?4:6,b.npc?"#ff7050":"#99e6ff");
  for(const b of m.barris)ponto(b,7,"#ffe04d");
  if(rota){g.strokeStyle="#ffdc75";g.setLineDash([8,6]);g.beginPath();g.moveTo(X(eu.x),Y(eu.y));g.lineTo(X(rota.x),Y(rota.y));g.stroke();g.setLineDash([]);ponto(rota,8,"#ffde60")}
  g.save();g.translate(X(eu.x),Y(eu.y));g.rotate(eu.a);g.fillStyle="white";g.strokeStyle="#003544";g.lineWidth=2;g.beginPath();
  g.moveTo(0,-17);g.lineTo(10,11);g.lineTo(0,6);g.lineTo(-10,11);g.closePath();g.fill();g.stroke();g.restore();
  g.textAlign="center";g.fillStyle="#eac881";g.font="bold 23px Georgia";g.fillText("N",W/2,26);
}
$("atlas").onclick=e=>{
  const r=$("atlas").getBoundingClientRect();
  rota={x:((e.clientX-r.left)/r.width-.5)*6800,y:((e.clientY-r.top)/r.height-.5)*6800};
  rota=m.ilhas.find(b=>m.dist(b,rota)<b.r+45)||rota;$("mapa").close();escrever("Rota marcada na carta.");
};
function tamanho(){
  w=tela.clientWidth;h=tela.clientHeight;z=Math.min(1.42,w/770,h/516);
  const d=Math.min(1.6,devicePixelRatio);
  tela.width=w*d;tela.height=h*d;c.setTransform(d,0,0,d,0,0);
  $("ocean").width=w;$("ocean").height=h;
}
new ResizeObserver(tamanho).observe(tela);tamanho();
const X=x=>w*.5+(x-eu.x)*z,Y=y=>h*.5+(y-eu.y)*z*passoY;
function textoTela(txt,x,y,cor="#fff4ca",f=12){
  c.textAlign="center";c.font="bold "+f+"px Segoe UI";c.lineWidth=3;c.strokeStyle="#06202bbb";c.strokeText(txt,x,y);c.fillStyle=cor;c.fillText(txt,x,y)
}
function circulo(x,y,r,cor){c.fillStyle=cor;c.beginPath();c.arc(x,y,r,0,7);c.fill()}
function terra(b){
  const img=arte[b.t?1:0];if(!img.naturalWidth)return;
  const x=X(b.x),y=Y(b.y),r=b.r*z;
  const l=b.t?img.naturalWidth/2:img.naturalWidth,a=b.t?img.naturalHeight/2:img.naturalHeight;
  const i=b.t?b.t-1:0;
  c.drawImage(img,i%2*l,Math.floor(i/2)*a,l,a,x-r*1.14,y-r*1.25,r*(b.t?2.28:2.68),r*2.18);
  if(b.nome)textoTela(b.nome,x,Math.max(21,y-r*1.28),"#ffdf94",14);
}
function desenharMira(reticulo=false){
  const a=ponteiro&&alvo(),v=a&&m.mira(eu,a.x,a.y);
  if(!reticulo){
  c.save();c.translate(w/2,h/2);c.scale(z,z*passoY);
  for(let i=0;i<2;i++){
    const ang=eu.a+(i?0:Math.PI),ativo=v&&v.lado===i&&!v.motivo;
    const cor=eu.rec[i]?"255,104,72":ativo?"255,220,110":"172,255,242";
    const gr=c.createRadialGradient(0,0,27,0,0,m.alcance);
    gr.addColorStop(0,"rgba("+cor+",.15)");gr.addColorStop(1,"rgba("+cor+",.04)");
    c.beginPath();c.arc(0,0,34,ang+m.arco,ang-m.arco,true);c.arc(0,0,m.alcance,ang-m.arco,ang+m.arco);c.closePath();
    c.fillStyle=gr;c.fill();c.setLineDash([7,7]);c.strokeStyle="rgba("+cor+",.68)";c.lineWidth=1.2;c.stroke();
  }
  c.restore();return;
  }
  if(!v)return;
  const {x,y}=ponteiro,cor=v.motivo?"#ff956b":"#ffed9f";
  c.save();c.shadowColor='#00141d';c.shadowBlur=4;c.strokeStyle=cor;c.lineWidth=2;
  if(!v.motivo){c.setLineDash([4,6]);c.beginPath();c.moveTo(w/2,h/2);c.lineTo(x,y);c.stroke();c.setLineDash([])}
  c.translate(x,y);c.beginPath();c.arc(0,0,16,0,7);
  for(let i=0;i<4;i++){c.rotate(Math.PI/2);c.moveTo(0,10);c.lineTo(0,23)}
  c.stroke();c.restore();
  textoTela(v.motivo||(v.lado?"Estibordo":"Bombordo")+" · "+Math.round(v.d)+" m",Math.max(78,Math.min(w-78,x)),Math.min(h-8,y+39),cor);
}
function rastro(p){
  const f=p.v/134;if(f<.02)return;
  c.save();c.translate(X(p.x),Y(p.y));c.scale(z,z*passoY);c.rotate(p.a);
  for(const lado of [-1,1]){
    for(let j=0;j<3;j++){
      c.beginPath();
      for(let i=0;i<42;i++){
        const u=i/41;
        c.lineTo(lado*(9+u*(22+j*6)+5*Math.sin(4*u)+Math.sin(28*u-4*tempo+j)), -28+u*(92+f*64));
      }
      const grad=c.createLinearGradient(0,-23,0,120);
      grad.addColorStop(0,"rgba(218,255,250,"+Math.min(.68,f)+")");grad.addColorStop(1,"rgba(208,255,249,0)");
      c.strokeStyle=grad;c.lineWidth=2+j;c.stroke();
    }
  }
  for(let i=0;i<105;i++){
    const u=(i*.037+tempo*.75)%1;
    const y=-22+u*(83+f*105),x=(i%2?1:-1)*(12+u*26+Math.sin(i*479+tempo*3)*u*15);
    circulo(x,y,(1.5+Math.sin(i)*.9)*Math.min(1,f*3),"rgba(217,255,252,"+(.86*(1-u))+")");
  }
  c.restore();
}
function desenhar(){
  forca=Math.min(1.2,.22+Math.max(0,m.dist(eu,maisProximo(m.portos))-285)/750);
  if(vento)vento.gain.value=(.035+forca*.075+eu.v*.0004)*(1+.24*Math.sin(tempo*1.55));
  const local=m.ilhas.filter(b=>Math.abs(X(b.x)-w/2)<w/2+450&&Math.abs(Y(b.y)-h/2)<h/2+450).sort((a,b)=>m.dist(a,eu)-m.dist(b,eu));
  agua(eu,w,h,z,tempo,forca,local);c.clearRect(0,0,w,h);
  c.lineWidth=3;c.strokeStyle="#ffbc6eaa";c.strokeRect(X(-3400),Y(-3400),6800*z,6800*z*passoY);
  if(combate)desenharMira();
  for(const b of local)terra(b);
  for(const b of m.barris){
    const x=X(b.x),y=Y(b.y)+Math.sin(tempo*3)*3;
    circulo(x,y,19,"#ffd45a42");c.fillStyle="#7b3f16";c.fillRect(x-12,y-9,24,18);c.strokeStyle="#ffda61";c.lineWidth=2;c.strokeRect(x-12,y-9,24,18);c.fillStyle="#ffcb40";c.fillRect(x-12,y-3,24,4);textoTela("Saque",x,y-16);
  }
  for(const p of m.navios){
    const x=X(p.x),y=Y(p.y);
    if(x< -140||x>w+140||y< -140||y>h+140)continue;
    rastro(p);c.save();c.translate(x,y);c.scale(z,z);barco(c,p,tempo,forca);c.restore();
    if(p.id!==eu.id||eu.hp<m.frota(eu)[2]){
      const yy=y-(79+p.nivel*12)*z;
      textoTela(p.nome,x,yy-6,p.npc?"#ffd1aa":"#deffff");c.fillStyle="#142126";c.fillRect(x-31,yy-1,62,6);
      c.fillStyle=p.npc?"#ff684e":"#64ecc4";c.fillRect(x-30,yy,60*p.hp/(p.max||m.frota(p)[2]),4);
    }
  }
  for(const s of m.tiros){
    const x=X(s.x),y=Y(s.y);
    circulo(x,y,4,"#00182577");circulo(x,y-22*Math.sin(Math.PI*s.t/s.dur),5,"#ffdc78");circulo(x,y-22*Math.sin(Math.PI*s.t/s.dur),3.8,"#241813");
  }
  for(let i=efeitos.length-1;i>=0;i--){
    const e=efeitos[i],u=tempo-e.t,x=X(e.x),y=Y(e.y);
    if(u>1){efeitos.splice(i,1);continue}
    c.globalAlpha=1-u;
    const tam=e.tipo==="explosao"?68:24;
    for(let j=0;j<17;j++){
      const r=tam*u*(.7+Math.sin(j)*.4);
      circulo(x+Math.cos(j*13)*r,y+Math.sin(j*13)*r-u*25,tam*(.12+u*.09),e.tipo==="agua"?"#cdffff":u>.33?"#c0b396":j%2?"#ff7c20":"#fff199");
    }
    if(e.dano)textoTela("−"+e.dano,x,y-48-40*u,"#ffe68b",20);
    c.globalAlpha=1;
  }
  if(combate)desenharMira(true);
  if(rota){
    const dx=X(rota.x)-w/2,dy=Y(rota.y)-h/2,s=Math.min(1,(w/2-32)/Math.abs(dx),(h/2-36)/Math.abs(dy));
    c.save();c.translate(w/2+dx*s,h/2+dy*s);c.rotate(Math.atan2(dy,dx));c.fillStyle="#ffcb58";c.strokeStyle="#66381a";c.lineWidth=2;
    c.beginPath();c.moveTo(14,0);c.lineTo(-11,-10);c.lineTo(-6,0);c.lineTo(-11,10);c.closePath();c.stroke();c.fill();c.restore();
  }
}
let hud=0;
function frame(now){
  const dt=Math.min(.15,(now-anterior)/1000);anterior=now;
  if(eu){
    if(!pausa()){
      tempo+=dt;
      if(!online)for(let s=dt;s>0;s-=1/60)m.avancar(Math.min(1/60,s));
      efeitosDoMundo();
    }
    if(now>hud){atualizar();hud=now+100}
    desenhar();
  }
  requestAnimationFrame(frame);
}
let anteriorNome;
try{anteriorNome=localStorage.getItem("mare.ultimo")}catch{}
if(!online&&anteriorNome)solo(anteriorNome);
else{
  function previa(){
    if(eu)return;
    eu=m.jogador("Capitão");atualizar();desenhar();m.navios.pop();eu=null;
  }
  previa();$("entrada").showModal();for(const img of arte)img.onload=previa;
}
requestAnimationFrame(frame);
