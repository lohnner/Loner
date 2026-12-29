"use strict";
// Mesma superfície em coordenadas de mundo para a malha e os pontos de apoio do barco.
const passoY=.8;
function mare(x,y,t,forca){
  return forca*(Math.sin(.022*x+.042*y-1.95*t)*5+Math.sin(-.041*x+.025*y-1.54*t)*3.8+
    Math.sin(.009*x+.077*y-2.45*t)*2.2+Math.sin(.068*x+.072*y-2.9*t)*1.5);
}
function oceano(canvas){
  const gl=canvas.getContext("webgl2",{alpha:false,antialias:false});
  if(!gl){
    const c=canvas.getContext("2d");
    return (p,w,h,z,t,k)=>{
      const grad=c.createLinearGradient(0,0,w,h);
      grad.addColorStop(0,"#179995");grad.addColorStop(1,"#034166");
      c.fillStyle=grad;c.fillRect(0,0,w,h);
      for(let y=-24;y<h+32;y+=10){
        c.beginPath();
        for(let x=0;x<w+10;x+=9)c.lineTo(x,y+mare(x/z+p.x,y/z+p.y,t,k));
        c.strokeStyle="rgba(187,255,254,"+(.12+.09*Math.sin(y+t))+")";c.stroke();
      }
    };
  }
  const program=gl.createProgram();
  function shader(type,src){
    const s=gl.createShader(type);gl.shaderSource(s,"#version 300 es\nprecision highp float;\n"+src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(program,s);
  }
  shader(gl.VERTEX_SHADER,`
    layout(location=0) in vec2 coord;
    uniform vec2 pos,size;
    uniform float time,strength;
    out vec2 world;
    out vec3 slope;
    void main(){
      vec2 delta=coord*(size*.5+vec2(0.,22.));
      world=pos+delta*vec2(1.,1.25);
      vec4 ax=vec4(.022,-.041,.009,.068),ay=vec4(.042,.025,.077,.072);
      vec4 angle=world.x*ax+world.y*ay-time*vec4(1.95,1.54,2.45,2.9);
      vec4 amp=vec4(5.,3.8,2.2,1.5)*strength;
      vec4 grad=cos(angle)*amp;
      slope=vec3(dot(grad,ax),dot(grad,ay),dot(sin(angle),amp));
      gl_Position=vec4(2.*delta.x/size.x,-2.*(delta.y-.6*slope.z)/size.y,0.,1.);
    }`);
  shader(gl.FRAGMENT_SHADER,`
    in vec2 world;
    in vec3 slope;
    uniform sampler2D grain;
    uniform vec3 islands[8];
    uniform float time,strength;
    out vec4 result;
    vec3 noiseAt(vec2 v){return texture(grain,v).rgb-.5;}
    void main(){
      vec2 uv=world*vec2(.003,.005);
      vec2 flow=vec2(.022,-.046)*time;
      vec3 a=noiseAt(uv*.73+flow*.3);
      vec3 b=noiseAt(uv*1.8-flow*.5+a.xy*.13);
      vec3 c=noiseAt(uv*5.4+flow+a.yz*.2+b.xy*.18);
      vec3 d=noiseAt(uv*12.-flow+c.xy*.15);
      vec2 small=a.xy*.41+b.xy*.35+c.xy*.24+d.xy*.13;
      float coast=500.;
      for(int i=0;i<8;i++)coast=min(coast,length(world-islands[i].xy)-islands[i].z);
      float dep=coast+45.*a.z+26.*b.z+12.*c.z;
      float shoal=1.-smoothstep(-18.,195.,dep);
      vec3 base=mix(vec3(.011,.18,.31),vec3(.008,.36,.48),.85-.53*strength+a.z*.43);
      base=mix(base,vec3(.025,.77,.71),shoal);
      base=mix(base,vec3(.50,.89,.71),1.-smoothstep(-32.,24.,dep));
      vec3 normal=normalize(vec3(-slope.xy-small*(.8+.45*strength),1.));
      vec3 eye=vec3(0.,.6,.8),sun=normalize(vec3(-.53,-.83,1.));
      float light=max(0.,dot(normal,sun));
      float sky=pow(1.-max(dot(eye,normal),0.),2.);
      float shine=max(0.,dot(normal,normalize(eye+sun)));
      vec3 col=base*(.68+.5*light+.018*slope.z)+vec3(.32,.64,.75)*sky;
      col+=vec3(1.,.96,.76)*(.085*pow(shine,18.)+.76*pow(shine,210.))*(.48+.38*strength);
      float surf=sin(.26*dep+time*2.+c.z*2.)*.22+.75;
      float foam=smoothstep(.27,.58,b.z*.6+c.z*.6+d.z*.55+surf*.55)*(1.-smoothstep(0.,41.,dep));
      foam+=smoothstep(8.,14.,slope.z+6.*b.z+5.*c.x+4.*d.z);
      result=vec4(mix(col,vec3(.85,1.,.98),min(.95,foam)),1.);
    }`);
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const vertices=[],indices=[],n=180,m=136;
  for(let i=0;i<=m;i++)for(let j=0;j<=n;j++){
    vertices.push(2*j/n-1,2*i/m-1);
    const l=i*(n+1)+j;
    if(i<m&&j<n)indices.push(l,l+1,l+n+1,l+1,l+n+2,l+n+1);
  }
  function buffer(type,a){gl.bindBuffer(type,gl.createBuffer());gl.bufferData(type,a,gl.STATIC_DRAW)}
  buffer(gl.ARRAY_BUFFER,new Float32Array(vertices));gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices));
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  const noise=new Uint8Array(64*64*4);crypto.getRandomValues(noise);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,64,64,0,gl.RGBA,gl.UNSIGNED_BYTE,noise);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  const u=Object.fromEntries(["size","pos","time","strength","islands"].map(key=>[key,gl.getUniformLocation(program,key)]));
  return (p,w,h,z,t,k,terra)=>{
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform2f(u.size,w/z,h/z);gl.uniform2f(u.pos,p.x,p.y);gl.uniform1f(u.time,t);gl.uniform1f(u.strength,k);
    const coords=[];
    for(let i=0;i<8;i++){const b=terra[i];coords.push(...(b?[b.x,b.y,b.r]:[9999,9999,0]))}
    gl.uniform3fv(u.islands,coords);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
  };
}
