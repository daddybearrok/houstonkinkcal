export function safePublicUrl(value,httpsOnly=false) {
  if(typeof value!=='string'||!value)return null;
  try {
    const u=new URL(value);
    return (httpsOnly?u.protocol==='https:':['https:','http:'].includes(u.protocol))&&!u.username&&!u.password?u.href:null;
  } catch{return null;}
}
