"use strict";
function arquipelago(){
  const limite=3400, alcance=410, arco=.64, navios=[],tiros=[],barris=[],eventos=[],ilhas=[];
  const tipos={
    ouro:["Dobrões",100],madeira:["Tábuas",10],rum:["Rum",10],seda:["Seda",10],rubi:["Rubis",10]
  };
  const modelos=[["Andorinha","Bote",32,1,3,6,134],["Albatroz","Chalupa",48,2,3,6,157],["Tempestade","Brigue",68,3,4,7,171]];
  let tempo=0,serial=0,seed=12515;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  function ilha(x,y,r,t,nome=""){ilhas.push({x,y,r,t,nome})}
  ilha(-302,0,165,0,"Porto da Bruma");
  ilha(1980,-2110,160,4,"Cais do Sol");
  ilha(-2170,2060,156,4,"Porto das Pérolas");
  ilha(2510,2060,185,2,"Caveira Negra");
  ilha(-2050,-2130,170,3,"Ruínas de Jade");
  ilha(393,342,75,1);ilha(236,-514,94,1);ilha(-490,-710,107,2);
  for(let i=0;i<105;i++){
    const x=random()*6340-3170,y=random()*6340-3170,r=45+random()*105;
    if(Math.hypot(x,y)>780 && ilhas.every(b=>dist(b,{x,y})>r+b.r+335))ilha(x,y,r,1+Math.floor(random()*3));
  }
  const portos=ilhas.filter(b=>b.t===0||b.t===4);
  const porto=p=>portos.find(b=>dist(p,b)<b.r+186);
  const frota=p=>modelos[p.nivel];
  function emitir(tipo,p,extras={}){eventos.push({tipo,x:p.x,y:p.y,id:p.id,...extras})}
  function guardar(slots,k,q,destino){
    const max=tipos[k][1];
    for(const i of [destino,...slots.map((s,i)=>s?.k===k?i:-1),...slots.keys()]){
      if(!Number.isInteger(i)||i<0||i>=slots.length||q<=0)continue;
      const s=slots[i]??={k,n:0};
      if(s.k===k){const n=Math.min(max-s.n,q);s.n+=n;q-=n}
    }
    return q;
  }
  const qtd=(slots,k)=>slots.reduce((n,s)=>n+(s?.k===k?s.n:0),0);
  function tirar(slots,k,n){
    if(qtd(slots,k)<n)return false;
    for(let i=slots.length-1;i>=0 && n;i--)if(slots[i]?.k===k){
      const v=Math.min(n,slots[i].n);slots[i].n-=v;n-=v;
      if(!slots[i].n)slots[i]=null;
    }
    return true;
  }
  function jogador(nome,salvo){
    const p={x:0,y:0,a:0,hp:32,nivel:0,xp:0,abates:0,cofre:0,bolsa:Array(10).fill(null),bau:Array(25).fill(null),...salvo,
      id:++serial,nome,v:0,velas:0,virar:0,rec:[0,0],protecao:0};
    if(!salvo){
      guardar(p.bolsa,"madeira",3);guardar(p.bolsa,"rum",1);
      const ocupados=navios.filter(b=>!b.npc);
      for(let i=1;i<=16 && ocupados.some(b=>dist(p,b)<72);i++){
        const a=Math.ceil(i/2)*(i%2?1:-1)*.32;
        p.x=portos[0].x+285*Math.cos(a);p.y=285*Math.sin(a);
      }
    }
    navios.push(p);return p;
  }
  function salvar(p){
    const {x,y,a,hp,nivel,xp,abates,cofre,bolsa,bau}=p;
    return {x,y,a,hp,nivel,xp,abates,cofre,bolsa,bau};
  }
  function pirata(i){
    let b;
    do{b={x:random()*6260-3130,y:random()*6260-3130}}
    while(ilhas.some(j=>dist(j,b)<j.r+160)||navios.some(j=>dist(b,j)<370)||Math.hypot(b.x,b.y)<650);
    if(!i)b={x:265,y:-95};
    const nivel=Math.hypot(b.x,b.y)>3300?2:Math.hypot(b.x,b.y)>1650?1:0;
    const hp=[12,25,42][nivel];
    navios.push({...b,id:++serial,nome:["Corsário","Saqueador","Barão Negro"][nivel],npc:true,nivel,hp,max:hp,
      a:Math.PI,v:20,rec:[3,3],casa:b,rumo:Math.PI,virar:0});
  }
  for(let i=0;i<68;i++)pirata(i);
  function mira(p,x,y){
    const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);
    const lado=dx*Math.cos(p.a)+dy*Math.sin(p.a)>0?1:0;
    const lateral=Math.abs(dx*Math.sin(p.a)-dy*Math.cos(p.a))<=Math.sin(arco)*d;
    const motivo=!lateral?"Vire o costado para o alvo":d>alcance?"Fora de alcance":d<34?"Alvo muito perto":p.rec[lado]>0?"Recarregando":"";
    return {lado,motivo,d};
  }
  function disparar(p,x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y)||p.atracado)return false;
    const {lado,motivo,d}=mira(p,x,y);
    if(motivo)return false;
    const s=lado?1:-1,n=frota(p)[3],t=d/395;
    p.rec[lado]=p.npc?5.5:2.6;
    for(let i=0;i<n;i++){
      const off=(i-(n-1)/2)*12;
      const ox=p.x+Math.cos(p.a)*17*s+off*Math.sin(p.a),oy=p.y+Math.sin(p.a)*17*s-off*Math.cos(p.a);
      tiros.push({x:ox,y:oy,ox,oy,tx:x+off*.5,ty:y-off*.5,t:0,dur:t,id:p.id,npc:!!p.npc,
        dano:p.npc?2+Math.floor(Math.random()*2):frota(p)[4]+Math.floor(Math.random()*4)});
      emitir("fogo",p,{x:ox,y:oy});
    }
    return true;
  }
  function destroco(p,items){barris.push({x:p.x,y:p.y,id:++serial,items,vida:150})}
  function afundar(p,autor){
    emitir("explosao",p);
    if(p.npc){
      const items=Array(8).fill(null);
      guardar(items,"ouro",20+p.nivel*25+Math.floor(Math.random()*18));
      guardar(items,"madeira",1+Math.floor(Math.random()*3));
      guardar(items,["rum","seda","rubi"][p.nivel],1+p.nivel);
      destroco(p,items);
      if(autor){autor.abates++;autor.xp+=25*(1+p.nivel);emitir("vitoria",autor,{ganho:25*(1+p.nivel)})}
      navios.splice(navios.indexOf(p),1);pirata(1);
    }else{
      if(p.bolsa.some(Boolean))destroco(p,p.bolsa);
      Object.assign(p,{x:0,y:0,a:0,v:0,velas:0,hp:frota(p)[2],bolsa:Array(10).fill(null),protecao:8});
      emitir("resgate",p);
    }
  }
  function acao(p,cmd){
    const {op,i,j,origem,alvo}=cmd;
    const perto=porto(p),b=p.bolsa;
    if(op==="leme"){p.virar=[-1,1].includes(cmd.v)?cmd.v:0;if(!p.atracado && [0,1,2,3].includes(cmd.s))p.velas=cmd.s;return}
    if(op==="tiro")return disparar(p,cmd.x,cmd.y);
    if(op==="sair"){p.atracado=false;return}
    if(op==="atracar" && perto){p.atracado=true;p.v=p.velas=0;return}
    if(op==="usar"){
      const item=b[i];if(!item)return;
      if(item.k==="madeira" && p.hp<frota(p)[2])p.hp=Math.min(p.hp+10,frota(p)[2]);
      else if(item.k==="rum" && !p.impulso)p.impulso=10;
      else if(item.k==="ouro" && perto){p.cofre+=item.n;b[i]=null;return}
      else return;
      if(!--item.n)b[i]=null;emitir("usar",p);return;
    }
    if(op==="mover"){
      const lote=barris.find(l=>l.id===cmd.lote&&dist(l,p)<125);
      const caixa=k=>k==="b"?b:k==="c"&&perto?p.bau:k==="l"?lote?.items:null;
      const de=caixa(origem),para=caixa(alvo);
      if(!de||!para||alvo==="l"||!Number.isInteger(i)||!de[i]||de===para&&i===j)return;
      const item=de[i];
      if(j===-1 && de!==para){
        item.n=guardar(para,item.k,item.n);
        if(!item.n)de[i]=null;
      }else if(Number.isInteger(j)&&j>=0&&j<para.length){
        if(para[j]?.k===item.k){
          const n=Math.min(item.n,tipos[item.k][1]-para[j].n);
          item.n-=n;para[j].n+=n;if(!item.n)de[i]=null;
        }else if(!para[j]||origem!=="l")[de[i],para[j]]=[para[j],item];
      }
      if(lote&&!lote.items.some(Boolean))lote.vida=0;
      return;
    }
    if(!perto||!p.atracado)return;
    if(op==="depositar"){p.cofre+=qtd(b,"ouro");tirar(b,"ouro",qtd(b,"ouro"))}
    if(op==="sacar"&&Number.isInteger(i)&&i>0&&i<=p.cofre)p.cofre+=guardar(b,"ouro",i)-i;
    if(op==="vender")for(const [k,v] of [["seda",15],["rubi",35]]){const n=qtd(b,k);p.cofre+=v*n;tirar(b,k,n)}
    if(op==="comprar"&&p.cofre>=6&&!guardar(b,"madeira",1))p.cofre-=6;
    if(op==="melhorar"&&p.nivel<2){
      const preco=p.nivel?380:100;
      if(p.cofre>=preco){p.cofre-=preco;p.nivel++;p.hp=frota(p)[2];emitir("melhoria",p)}
    }
  }
  function avancar(dt){
    tempo+=dt;
    for(const b of barris)b.vida-=dt;
    for(let i=barris.length-1;i>=0;i--)if(barris[i].vida<=0)barris.splice(i,1);
    const jogadores=navios.filter(p=>!p.npc);
    for(const p of navios){
      for(let i=0;i<2;i++)p.rec[i]=Math.max(0,p.rec[i]-dt);
      let alvo;
      if(p.npc){
        const q=jogadores.reduce((a,b)=>!a||dist(p,b)<dist(p,a)?b:a,null);
        if(!q||dist(p,q)>1150)continue;
        const d=dist(p,q);
        const caçar=d<490 && !q.atracado && !porto(q) && !q.protecao;
        const rumo=caçar?Math.atan2(q.x-p.x,p.y-q.y)+(d<310?Math.PI/2:.28):Math.atan2(p.casa.x-p.x,p.y-p.casa.y)+1.25;
        p.virar=clamp(Math.sin(rumo-p.a)*4,-1,1);
        alvo=caçar?(d<310?32:77):24;
        if(caçar && d<365)disparar(p,q.x,q.y);
      }else{
        p.protecao=Math.max(0,p.protecao-dt);p.impulso=Math.max(0,(p.impulso||0)-dt);
        if(porto(p))p.hp=Math.min(frota(p)[2],p.hp+dt*(p.atracado?5:.45));
        if(p.atracado)continue;
        alvo=frota(p)[6]*p.velas/3*(p.impulso?1.35:1);
      }
      p.a+=p.virar*dt*(p.npc?.95:1.59);
      p.v+=(alvo-p.v)*(1-Math.exp(-dt*(alvo?1.1:2.4)));
      p.x+=Math.sin(p.a)*p.v*dt;p.y-=Math.cos(p.a)*p.v*dt;
      for(const b of ilhas){
        const d=dist(p,b),raio=b.r+27;
        if(d<raio){const a=Math.atan2(p.y-b.y,p.x-b.x);p.x=b.x+raio*Math.cos(a);p.y=b.y+raio*Math.sin(a);p.v*=.8}
      }
      p.x=clamp(p.x,-limite,limite);p.y=clamp(p.y,-limite,limite);
    }
    for(let i=tiros.length-1;i>=0;i--){
      const s=tiros[i],u=Math.min(1,(s.t+=dt)/s.dur);
      s.x=s.ox+(s.tx-s.ox)*u;s.y=s.oy+(s.ty-s.oy)*u;
      const vitima=navios.find(p=>!!p.npc!==s.npc&&!p.atracado&&!p.protecao&&(!s.npc||!porto(p))&&dist(p,s)<26+p.nivel*5);
      if(vitima||ilhas.some(b=>dist(b,s)<b.r*.88)||u>=1){
        tiros.splice(i,1);
        if(vitima){
          vitima.hp-=s.dano;emitir("acerto",vitima,{dano:s.dano,autor:s.id});
          if(vitima.hp<=0)afundar(vitima,navios.find(p=>p.id===s.id));
        }else emitir("agua",s);
      }
    }
  }
  return {navios,tiros,barris,eventos,ilhas,portos,porto,tipos,modelos,limite,alcance,arco,dist,frota,qtd,jogador,salvar,acao,mira,avancar};
}
if(typeof module!=="undefined")module.exports=arquipelago;
