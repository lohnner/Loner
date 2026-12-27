"use strict";
const fleet=(()=>{
  const loner=new Image(),tug=new Image(),miner=new Image(),hauler=new Image();
  loner.src="imagens/naves/nave-inicial-corrigida.png";
  tug.src="imagens/naves/garra-r1.png";
  miner.src="imagens/naves/vesta-m1.png";
  hauler.src="imagens/naves/rota-sul-c1.png";
  const fighter=new Image();
  fighter.src="imagens/naves/sentinela-p1.png";
  // A ordem também identifica o modelo na rede.
  const models=[
    {title:"Loner E90",image:loner,limits:[440,300],skill:"Viagem",owned:true,description:"Nave dos Oris com dois modos de voo, viagem e batalha."},
    {title:"Garra R1",image:tug,limits:[440,300,200],skill:"Raspagem",price:0,key:"garra.r1",description:"Garras de corte para recuperar metal de naves destruídas. Inclui canhões leves."},
    {title:"Vesta M1",image:miner,limits:[440,300,200],skill:"Mineração",price:0,key:"vesta.m1",scale:.88,description:"Mineradora leve da Forja Vesta. Use o modo 3 para localizar veios de cobre e fazer o corte térmico."},
    {title:"Rota Sul C1",image:hauler,limits:[520,300,200],skill:"Coleta de carga",price:0,key:"rotasul.c1",scale:.88,slots:15,description:"15 espaços no porão e 2 suportes para cargas pequenas. Pressione 3 para puxar uma carga perdida com o raio trator."}
  ];
  models.push({title:"Sentinela P1",image:fighter,limits:[440,300],skill:"Patrulha",price:0,key:"sentinela.p1",scale:.9,description:"Caça leve da Sentinela. Ative a batalha com 2 e use Tab para selecionar um pirata."});
  const titan=new Image();
  titan.src="imagens/naves/garra-tita.png";
  models.push({title:"Garra Titã",image:titan,limits:[440,300],skill:"Canhão",price:0,key:"garra.tita",scale:3,hp:1000,description:"Protótipo secreto. Ataque automático de 1 a 3. Tecla 1 dispara o canhão de 100 de dano. V ativa viagem."});
  const dealer=document.querySelector("#dealer");
  const find=selector=>dealer.querySelector(selector);
  const buttons=dealer.querySelectorAll(".models button");
  const buy=find("#buyShip"),rent=find("#rentShip");
  let selected=0,current=0;
  const key=model=>"loner."+model.key+"."+nickname.toLowerCase()+career.scope();
  const brandOf=model=>model.title.slice(0,model.title.lastIndexOf(" "));
  const fits=model=>salvage.used()<=(model.slots||10);
  function restore(){
    if(!testMode)for(const model of models){
      if(model.key)try{model.owned=pilotStore.getItem(key(model))==="1"}catch{}
    }
  }
  function equip(index){
    current=index;
    const model=models[current];
    const brand=brandOf(model),code=model.title.slice(brand.length+1);
    capacity=model.slots||10;
    ship=model.image;
    outlines.length=0;
    scanning=false;
    modeButtons[2].hidden=model.limits.length<3;
    modeButtons[0].querySelector("b").textContent=index>=4?"V":"1";
    if(mode>model.limits.length)selectMode(1);
    modeButtons[2].lastChild.textContent=" "+model.skill;
    document.querySelector("#damageMin").textContent=index===5?1:2;
    document.querySelector("#damageMax").textContent=index===5?3:6;
    const skill=document.querySelector("#burstSkill");
    skill.title=index===5?"Canhão · 100 de dano · Recarga de 1 s":"Rajada tripla · 1 a 2 de dano por tiro · Recarga de 60 s";
    skill.setAttribute("aria-label",index===5?"Canhão":"Rajada tripla");
    const profile=document.querySelector(".blueprint img");
    profile.src=ship.src;profile.alt=model.title;
    document.querySelector(".shipName").textContent=model.title.toUpperCase();
    document.querySelector(".tiers div").firstChild.textContent=model.skill+" ";
    document.querySelector(".tiers div b").textContent=index?"Nv. 1":"Tier E";
    document.querySelector(".profile dd:last-child").textContent=!index?"Aluguel · Oris":model.owned?"Própria · "+brand:"Empréstimo";
    cargo.setAttribute("aria-label","Inventário da "+model.title);
    const header=document.querySelector("h1");
    header.querySelector("svg").nextSibling.textContent=brand.toUpperCase()+" ";
    header.querySelector("small").textContent=code;
    redraw=true;
  }
  function display(index){
    selected=index;
    const model=models[index],sale=!model.owned;
    buttons.forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.model)===index)));
    find("#shipFunds").textContent=station.credits()+" CR";
    find(".shipStage img").src=model.image.src;
    find(".shipStage img").alt=model.title;
    find("h2").textContent=model.title;
    find("p").textContent=model.description;
    find("#specialty").textContent=model.limits.length===3?model.skill:"Modos";
    dealer.querySelectorAll("dd").forEach((el,i)=>{if(i<3)el.textContent=model.limits[i]??"Viagem e batalha"});
    find(".specs small").textContent=index===5?"PROTÓTIPO SECRETO":"NÍVEL 1";
    const stats=dealer.querySelectorAll("dd");
    stats[3].textContent=index===5?"1 – 3":"2 – 6";
    stats[4].textContent=model.hp||22;
    const free=career.offered(index);
    buy.textContent=free || (sale && model.price===0)?"Retirar nave grátis":sale?"Comprar · "+model.price+" CR":current===index?"Equipada":"Equipar nave";
    buy.disabled=!fits(model) || (!free && (sale?station.credits()<model.price:current===index));
    rent.hidden=free || !sale || index!==1 || current===1;
    rent.disabled=!fits(model);
    if(!fits(model)){
      find("#shipNote").textContent="Reduza a carga para 10 espaços antes de trocar de nave.";
      return;
    }
    find("#shipNote").textContent=free?"Sua primeira nave e missão estão disponíveis aqui.":sale && !model.price?"Grátis durante o teste. Retire a nave para usá-la em todos os hangares.":sale?"A compra libera a nave em todos os hangares.":"A carga acompanha você. Cada nave mantém o próprio casco.";
  }
  let taps=0;
  function open(index){
    taps=0;
    const model=models[index],brand=brandOf(model);
    market.portrait(dealer,["","raspagem","vesta-conves","rota-sul-portas","policia"][index],"seller");
    dealer.setAttribute("aria-label","Estaleiro "+brand);
    find(".salvageHead b").textContent=brand.toUpperCase()+" / ESTALEIRO";
    buttons[0].dataset.model=index;
    buttons[0].querySelector("img").src=model.image.src;
    buttons[0].lastChild.textContent=model.title;
    buttons[1].dataset.model=0;
    display(index);
    dealer.showModal();
  }
  buttons.forEach(b=>b.onclick=()=>{
    const index=Number(b.dataset.model);
    taps=index===1?taps+1:0;
    if(taps===3){taps=0;display(5)}
    else display(index);
  });
  buy.onclick=()=>{
    const model=models[selected];
    if(!fits(model))return;
    const free=career.offered(selected);
    if(!model.owned){
      if(!free && station.credits()<model.price)return;
      if(!free && model.price)station.reward(-model.price);
      model.owned=true;
      if(!testMode)try{pilotStore.setItem(key(model),"1")}catch{}
    }
    equip(selected);
    if(free)career.claim();
    display(selected);
    find("#shipNote").textContent=free?career.description():model.title+" pronta para decolar.";
  };
  rent.onclick=()=>{equip(1);display(1)};
  find("#closeDealer").onclick=()=>dealer.close();
  return {titan,boost:()=>current===5?1000:100,maxHp:()=>models[current].hp||22,flightScale:(model,lift)=>model===models[5]?1+2*lift:model.scale||1,tug,loner,miner,hauler,fighter,restore,open,name:()=>models[current].title,
    id:()=>current,model:(index=current)=>models[index]||models[0],
    hullId:()=>current===1 && !models[1].owned?4:current>=4?current+1:current,
    canMine:()=>current===2,
    scraper:()=>current===1,limit:mode=>models[current].limits[mode-1],
    busy:()=>dealer.open,
    alternatives(action,refresh){
      models.forEach((model,i)=>{
        if(model.owned && i!==current)action("Trocar para "+model.title+(fits(model)?"":" · máximo 10 espaços"),()=>{
          if(!fits(model))return;
          equip(i);
          refresh(model.title+" selecionada.");
        },!fits(model)).prepend(model.image.cloneNode());
      });
    },
    arrive(){if(!models[current].owned)equip(0)},
    resume(index){if(models[index].owned)equip(index)},
    test(index=1){models[index].owned=true;equip(index)}};
})();
