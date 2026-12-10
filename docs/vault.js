(function(root){
'use strict';
const KEY='afterschool-encrypted-v1',ITERATIONS=600000,AAD='afterschool-vault-v1:';
const enc=new TextEncoder(),dec=new TextDecoder(),random=n=>crypto.getRandomValues(new Uint8Array(n));
const b64=a=>btoa(Array.from(a,b=>String.fromCharCode(b)).join(''));
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function aes(raw){return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);}
async function derive(secret,salt){const base=await crypto.subtle.importKey('raw',enc.encode(secret),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITERATIONS,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function seal(key,value,purpose){const iv=random(12),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(AAD+purpose)},key,value);return {iv:b64(iv),ciphertext:b64(new Uint8Array(cipher))};}
async function unseal(key,block,purpose){return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(block.iv),additionalData:enc.encode(AAD+purpose)},key,bytes(block.ciphertext)));}
async function wrap(raw,secret,purpose){const salt=random(16);return {salt:b64(salt),...await seal(await derive(secret,salt),raw,purpose)};}
async function unwrap(block,secret,purpose){return unseal(await derive(secret,bytes(block.salt)),block,purpose);}
function checkEnvelope(v){if(!v||v.version!==1||v.iterations!==ITERATIONS||!['password','recovery','data'].every(k=>v[k]&&typeof v[k].iv==='string'&&typeof v[k].ciphertext==='string')||typeof v.password.salt!=='string'||typeof v.recovery.salt!=='string')throw Error('암호화 자료 형식을 확인할 수 없습니다. 기존 자료를 보존합니다.');return v;}
function recoveryText(raw){return Array.from(raw,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase().match(/.{8}/g).join('-');}
function normalizeRecovery(s){const n=s.replace(/[\s-]/g,'').toUpperCase();if(!/^[A-F0-9]{64}$/.test(n))throw Error('복구키 형식이 올바르지 않습니다.');return n;}
function passwordCheck(password){if(typeof password!=='string'||password.length<10||password.length>256)throw Error('비밀번호는 10~256자로 설정하세요.');}
function session(key,envelope,storage){let current=envelope,chain=Promise.resolve(),pending=0,closed=false;
 return {get pending(){return pending;},async read(){if(closed)throw Error('잠긴 상태입니다.');return JSON.parse(dec.decode(await unseal(key,current.data,'data')));},save(data){if(closed)return Promise.reject(Error('잠긴 상태입니다.'));const snapshot=JSON.stringify(data);pending++;const job=chain.catch(()=>{}).then(async()=>{const next={...current,data:await seal(key,enc.encode(snapshot),'data')};storage.setItem(KEY,JSON.stringify(next));current=next;});chain=job;return job.finally(()=>pending--);},flush(){return chain;},async backup(){await chain;return {backupType:KEY,envelope:structuredClone(current)};},async close(){await chain;closed=true;key=null;},commit(){storage.setItem(KEY,JSON.stringify(current));}};
}
async function create(password,data,storage=localStorage){passwordCheck(password);const raw=random(32),key=await aes(raw),recoveryKey=recoveryText(random(32));const envelope={version:1,iterations:ITERATIONS,password:await wrap(raw,password,'password'),recovery:await wrap(raw,normalizeRecovery(recoveryKey),'recovery'),data:await seal(key,enc.encode(JSON.stringify(data)),'data')};raw.fill(0);return {session:session(key,envelope,storage),recoveryKey};}
async function open(password,storage=localStorage){const envelope=checkEnvelope(JSON.parse(storage.getItem(KEY)));let raw;try{raw=await unwrap(envelope.password,password,'password');const s=session(await aes(raw),envelope,storage);await s.read();return s;}catch{throw Error('비밀번호가 맞지 않거나 암호화 자료가 손상되었습니다.');}finally{raw?.fill(0);}}
async function recover(recoveryKey,password,storage=localStorage){passwordCheck(password);const envelope=checkEnvelope(JSON.parse(storage.getItem(KEY)));let raw,data;try{raw=await unwrap(envelope.recovery,normalizeRecovery(recoveryKey),'recovery');data=JSON.parse(dec.decode(await unseal(await aes(raw),envelope.data,'data')));}catch{throw Error('복구키가 맞지 않거나 암호화 자료가 손상되었습니다.');}finally{raw?.fill(0);}return create(password,data,storage);}
async function readBackup(envelope,secret,useRecovery=false){checkEnvelope(envelope);let raw;try{raw=await unwrap(useRecovery?envelope.recovery:envelope.password,useRecovery?normalizeRecovery(secret):secret,useRecovery?'recovery':'password');return JSON.parse(dec.decode(await unseal(await aes(raw),envelope.data,'data')));}catch{throw Error('백업 비밀번호 또는 복구키가 맞지 않습니다.');}finally{raw?.fill(0);}}
const api={KEY,create,open,recover,checkEnvelope,readBackup};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Vault=api;
})(globalThis);
