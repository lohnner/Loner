"use strict";
const crypto=require("node:crypto"),fs=require("node:fs"),path=require("node:path");
const derive=require("node:util").promisify(crypto.scrypt);

module.exports=function pilotFiles(root){
  const dir=path.join(root,"pilotos");
  fs.mkdirSync(dir,{recursive:true});
  const failures=new Map();
  const fileFor=key=>path.join(dir,crypto.createHash("sha256").update(key).digest("hex")+".json");
  function read(key){
    try{return JSON.parse(fs.readFileSync(fileFor(key),"utf8"))}
    catch(err){if(err.code==="ENOENT")return null;throw err}
  }
  function save(key,record){
    const file=fileFor(key),temp=file+"."+process.pid+".tmp";
    fs.writeFileSync(temp,JSON.stringify(record),{mode:0o600});
    fs.renameSync(temp,file);
  }
  async function authenticate(ws,key,pin){
    const now=Date.now();
    const tries=failures.get(key);
    if(tries?.until>now && tries.count>=5)return {error:"Muitas tentativas. Aguarde um minuto."};
    const record=read(key);
    if(!record && ws.registration?.key!==key){
      const code=String(crypto.randomInt(10000)).padStart(4,"0");
      ws.registration={key,code};
      return {prompt:{newPin:code}};
    }
    if(typeof pin!=="string" || !/^\d{4}$/.test(pin))return {prompt:{needPin:true}};
    const attempt=tries?.until>now?tries:{count:0,until:now+60000};
    attempt.count++;
    failures.set(key,attempt);
    const salt=record?.salt || crypto.randomBytes(16).toString("hex");
    const hash=await derive(pin,salt,32);
    if(record?!crypto.timingSafeEqual(hash,Buffer.from(record.hash,"hex")):pin!==ws.registration.code){
      return {prompt:{needPin:true,incorrect:true}};
    }
    failures.delete(key);
    if(record)return {record};
    if(read(key))return {error:"Apelido já cadastrado. Entre novamente."};
    const created={salt,hash:hash.toString("hex")};
    save(key,created);
    return {record:created};
  }
  setInterval(()=>{for(const [key,t] of failures)if(t.until<=Date.now())failures.delete(key)},60000).unref();
  return {authenticate,save};
};
