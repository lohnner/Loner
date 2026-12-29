"use strict";
// Casco em cavernas transversais, convés de tábuas, mastros, enxárcias e pano enfunado.
function barco(c,p,t,mar=0){
  const C=Math.cos(p.a),S=Math.sin(p.a),esc=.99+p.nivel*.19;
  const altura=(x,y)=>mare(p.x+x*C-y*S,p.y+x*S+y*C,t,mar);
  const rolar=(altura(15,0)-altura(-15,0))/30*.62;
  const arfagem=(altura(0,32)-altura(0,-32))/64*.8;
  const heave=altura(0,0);
  function proj([x,y,z=0]){
    const u=x-rolar*z,v=y-arfagem*z;
    return [(u*C-v*S)*esc,((u*S+v*C)*.8-(z+x*rolar+y*arfagem)*.6)*esc-heave*.6];
  }
  function linha(cor,l,...pontos){
    c.beginPath();for(const b of pontos)c.lineTo(...proj(b));c.strokeStyle=cor;c.lineWidth=l;c.stroke();
  }
  function placa(cor,pontos,borda){
    c.beginPath();for(const b of pontos)c.lineTo(...proj(b));c.closePath();c.fillStyle=cor;c.fill();
    if(borda){c.strokeStyle=borda;c.lineWidth=.8;c.stroke()}
  }
  function ponto(pt,r,color){c.beginPath();c.arc(...proj(pt),r,0,7);c.fillStyle=color;c.fill()}
  c.save();c.lineJoin=c.lineCap="round";
  const formas=[[0,-52],[8,-39],[14,-23],[16,-8],[16,12],[13,33],[10,43]];
  const contorno=[...formas,...formas.slice(1).reverse().map(([x,y])=>[-x,y])];
  const faixa=(r,z)=>contorno.map(([x,y])=>[x*r,y*r,z]);
  c.translate(5,6);placa("#00273188",faixa(1.07,-1));c.translate(-5,-6);
  placa("#1b1011",faixa(1.05,0));
  placa("#823e22",faixa(1.05,3),"#190f0a");placa("#ffb849",faixa(1.03,5));
  placa(p.npc?"#8e1921":"#104353",faixa(1.05,7));placa("#603520",faixa(1,10),"#ffd878");
  placa("#c88846",faixa(.87,10));
  for(let i=-12;i<=12;i+=3)linha("#72401fc2",.75,[i,-39+Math.abs(i)*2,10],[i,35-Math.max(0,Math.abs(i)-8)*4,10]);
  for(const lado of [-1,1]){
    for(let i=0;i<=p.nivel;i++){
      const y=(i-p.nivel/2)*13;
      linha("#291811",8,[lado*9,y,11],[lado*16,y,11]);
      linha("#16151b",5,[lado*11,y,14],[lado*21,y,14]);
      linha("#889098",1,[lado*12,y,16],[lado*20,y,16]);
      ponto([lado*21,y,14],2.7,"#231d1a");
    }
    for(const y of [24,34])ponto([lado*10,y,13],2,"#ffe0a3");
    linha("#75401f",3,[lado*12,30,13],[lado*10,40,13]);
    linha("#f6c96f",1,[lado*12,30,15],[lado*10,40,15]);
  }
  placa("#774325",[[-12,24,14],[12,24,14],[10,41,14],[-10,41,14]],"#efae4c");
  for(let i=0;i<5;i++)linha("#dd9956",1,[-10,26+i*3,14],[10,26+i*3,14]);
  linha("#46261b",4,[0,-36,10],[0,-65,18]);linha("#ebbd70",1,[0,-36,13],[0,-65,20]);
  const trim=p.npc?"#db3927":"#1e8388";
  function mastro(y,h,w){
    linha("#402115",4,[0,y,10],[0,y,h+8]);linha("#ffc671",1,[-1,y,10],[-1,y,h+8]);
    for(const s of [-1,1]){
      linha("#251813",.85,[s*13,y+12,11],[0,y,h+4],[s*10,y-18,10]);
      linha("#352121",.8,[s*13,y+14,11],[s*w,y+s*5,h]);
    }
    linha("#3d271e",1,[0,-64,19],[0,y,h+5],[0,40,14]);
    const pt=(u,v)=>[w*u*(.9+.1*v),y+u*5-4+v*8*C-(1-u*u)*(3+7*Math.sin(v*Math.PI)+Math.sin(t*3+u)*1.2),h-v*h*.68+u*u*2];
    for(let i=0;i<12;i++){
      const u=i/6-1;
      for(let j=0;j<8;j++){
        const v=j/8;
        const luz=(p.npc?39:89)-u*7+Math.cos(v*4)*9+(i%2)*3;
        const cor=p.npc?"hsl(6,67%,"+luz+"%)":"hsl(41,75%,"+luz+"%)";
        placa(j===7||i===0||i===11?trim:cor,[pt(u,v),pt(u+.167,v),pt(u+.167,v+.125),pt(u,v+.125)],j===7||i===0||i===11?trim:cor);
      }
    }
    for(let i=-5;i<=5;i+=2)linha("#533c292e",.7,...Array.from({length:9},(_,j)=>pt(i/6,j/8)));
    linha("#522e1a",3,pt(-1.12,0),pt(1.12,0));linha("#ffcf76",1,pt(-1.12,0),pt(1.12,0));
    for(const lado of [-1,1]){
      linha("#271d15",.9,pt(lado*1.1,0),[lado*12,y+16,12]);
      linha("#ffe0a0",.65,pt(lado,.99),[lado*10,y+21,14]);
    }
    const logo=p.npc?"#260f14":"#13545b";
    placa(logo,[pt(0,.17),pt(.24,.42),pt(0,.63),pt(-.24,.42)]);
    linha("#41261a",2,[0,y,h+2],[0,y,h+18]);
    ponto([0,y,h+17],2,"#ffce70");
    const flag=(i,z)=>[i*4,y+Math.sin(i*1.2+t*5)*2,h+z+9-i*.55];
    placa(p.npc?"#16171d":"#e33d24",[flag(0,7),flag(2,8),flag(5,7),flag(4,1),flag(6,-5),flag(2,-4),flag(0,-4)]);
  }
  mastro(-8,69,30);
  if(p.nivel)mastro(23,47,19);
  else{
    linha("#331912",2,[0,40,14],[0,40,36]);
    placa(trim,[[0,40,35],[14,39,32],[0,40,25]]);
    ponto([0,23,19],4,"#26181a");ponto([0,23,22],2.6,"#f2ab69");linha("#2e1c14",3,[-3,23,25],[3,23,25]);
  }
  c.restore();
}
