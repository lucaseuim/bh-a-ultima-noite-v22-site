// Isolamento da identidade anônima RTC por aba; somente chaves bh:rtc-auth:.
// Sem Web Locks ou sessionStorage confiável, identidade efêmera (não compartilhada).
(() => {
 const proto=Storage.prototype,get=proto.getItem,set=proto.setItem,remove=proto.removeItem;
 const prefix='bh:rtc-auth:', own='bh:rtc-auth-aba:', tabKey='bh:rtc-aba-id-v2', roleKey='bh:rtc-aba-role-v2';
 const memory=new Map(), ehAuth=k=>typeof k==='string'&&k.startsWith(prefix), abaKey=k=>own+k.slice(prefix.length);
 let ls,ss;try{ls=window.localStorage}catch{} try{ss=window.sessionStorage}catch{}
 let dona=false,persist=false;
 const sget=k=>{try{return ss?get.call(ss,k):null}catch{return null}};
 const sset=(k,v)=>{try{if(!ss)return false;set.call(ss,k,v);return true}catch{return false}};
 const sremove=k=>{try{if(ss)remove.call(ss,k)}catch{}};
 const clearCopies=()=>{try{for(let i=ss.length-1;i>=0;i--){const k=ss.key(i);if(k?.startsWith(own))sremove(k)}}catch{}};
 proto.getItem=function(k){
  if(this!==ls||!ehAuth(k)||dona)return get.call(this,k);
  if(memory.has(k))return memory.get(k);
  if(!persist)return null;
  const v=sget(abaKey(k));let original=null;try{original=get.call(ls,k)}catch{}
  if(v&&v!==original)return v;
  if(v)sremove(abaKey(k));return null;
 };
 proto.setItem=function(k,v){
  if(this!==ls||!ehAuth(k)||dona)return set.call(this,k,v);
  const val=String(v);memory.set(k,val);if(persist)sset(abaKey(k),val);
 };
 proto.removeItem=function(k){
  if(this!==ls||!ehAuth(k)||dona)return remove.call(this,k);
  memory.delete(k);if(persist)sremove(abaKey(k));
 };
 const hold=name=>new Promise((resolve,reject)=>{
  let expired=false;
  const timer=setTimeout(()=>{expired=true;reject(new Error("Web Locks timeout"))},4000);
  const finish=ok=>{clearTimeout(timer);resolve(ok)};
  try{navigator.locks.request(name,{ifAvailable:true},lock=>{
   if(expired)return;
   finish(!!lock);if(lock)return new Promise(()=>{});
  }).catch(()=>finish(false))}catch{finish(false)}
 });
 const randomId=()=>crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 window.bhIdentidadePronta=(async()=>{
  if(!navigator.locks?.request||!ss||!ls)return;
  let id=sget(tabKey),role=sget(roleKey);
  if(!id||!(await hold('bh:rtc-aba:'+id))){
   clearCopies();id=randomId();role=null;
   if(!sset(tabKey,id)||!(await hold('bh:rtc-aba:'+id)))return;
  }
  if(role!=='guest'&&await hold('bh:rtc-identidade-aba')){
   dona=true;persist=true;sset(roleKey,'owner');
  }else{
   persist=true;sset(roleKey,'guest');
  }
 })().catch(()=>{}).finally(()=>{window.bhIdentidadeDona=dona});
})();
