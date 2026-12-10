(function(root){
'use strict';
const months=[3,4,5,6,7,8,9,10,11,12,1,2];
const catalog=[['한자','월',32000,0,'book'],['음악줄넘기','월',32000,0,''],['컴퓨터1','월',32000,0,'book'],['미술','월',32000,8000,''],['로봇발명','월',32000,0,'kit'],['바둑','월',32000,0,'book'],['바이올린','화',27000,0,''],['컴퓨터2','화',27000,0,'book'],['배드민턴','화',27000,7000,''],['체스','화',27000,0,''],['방송댄스','화',27000,0,''],['놀이체육','화',27000,0,'']].map(([name,day,rate,material,event])=>({name,day,rate,material,event}));
const emptyMonth=(c={})=>({active:false,rate:c.rate||0,count:0,book:0,material:c.material||0,kit:0,extrasConfirmed:!c.event,sourceAmount:null});
function amounts(p,m){const tuition=p.mode==='session'?m.rate*m.count:m.rate;return {tuition,book:m.book,material:m.material,kit:m.kit,gross:tuition+m.book+m.material+m.kit,base:Math.min(3000,tuition)}}
function calculate(s,start=0){
 const issues=[],active=s.programs.flatMap(p=>p.months.map((m,i)=>({p,m,i}))).filter(x=>x.m.active&&x.i>=start);
 if(active.length&&!s.identityConfirmed)issues.push('학생 정보 확인 필요');
 if(active.some(x=>!x.m.extrasConfirmed))issues.push('교재·재료·교구비 확인 필요');
 const g3=s.grade===3,opening=s.opening;
 if(active.length&&g3&&start>0&&start<5&&opening.grade1===null)issues.push('3~7월 기존 초3 사용액 입력 필요');
 if(active.length&&g3&&start>5&&opening.grade2===null)issues.push('8월 이후 기존 초3 사용액 입력 필요');
 if(active.length&&s.voucher&&start>0&&opening.voucher===null)issues.push('기존 자유수강권 사용액 입력 필요');
 const remaining={grade1:250000-(g3&&start>0&&start<5?(opening.grade1||0):0),grade2:250000-(g3&&start>5?(opening.grade2||0):0),voucher:800000-(s.voucher&&start>0?(opening.voucher||0):0)};
 const rows=[],total={tuition:0,book:0,material:0,kit:0,gross:0,base:0,grade:0,voucher:0,personal:0};
 for(let i=start;i<12;i++)for(const p of s.programs){const m=p.months[i];if(!m.active)continue;const a=amounts(p,m),bucket=i<5?'grade1':'grade2';let charge=a.gross-a.base,g=0,v=0;if(!issues.length){g=g3?Math.min(charge,remaining[bucket]):0;remaining[bucket]-=g;charge-=g;v=s.voucher?Math.min(charge,remaining.voucher):0;remaining.voucher-=v;charge-=v;}const row={...a,month:i,programId:p.id,programName:p.name,grade:issues.length?null:g,voucher:issues.length?null:v,personal:issues.length?null:charge,sourceAmount:m.sourceAmount};rows.push(row);for(const k of Object.keys(total))total[k]+=row[k]||0;}
 if(issues.length)for(const k of ['grade','voucher','personal'])total[k]=null;
 return {rows,total,remaining:issues.length?null:remaining,issues};
}
function subsidyBalances(s,start=0,view='all'){
 const end=view==='all'?11:+view;
 const scoped={...s,programs:s.programs.map(p=>({...p,months:p.months.map((m,i)=>i>end?{...m,active:false}:m)}))};
 const r=calculate(scoped,start),b=r.remaining;
 return {gradeEligible:s.grade===3,voucherEligible:s.voucher,
 grade1:s.grade!==3||start>=5||!b||(start>0&&start<5&&s.opening.grade1===null)?null:b.grade1,
 grade2:s.grade!==3||!b||(start>5&&s.opening.grade2===null)?null:b.grade2,
 voucher:!s.voucher||!b||(start>0&&s.opening.voucher===null)?null:b.voucher};
}
function migrate(raw){
 if(raw.version===2)return validate(raw);
 if(raw.version!==1)throw Error('지원하지 않는 백업 형식입니다.');
 const d={version:2,years:raw.years,settings:{}};
 for(const [y,students] of Object.entries(d.years)){d.settings[y]={start:0};for(const s of students){const [grade,room,number]=s.group.split(/\D+/).filter(Boolean).map(Number);Object.assign(s,{grade:grade||1,room:room||1,number:number||1,voucher:false,identityConfirmed:!!(grade&&room&&number),opening:{grade1:null,grade2:null,voucher:null}});delete s.group;for(const p of s.programs){p.day='';for(const m of p.months)Object.assign(m,{book:0,kit:0,extrasConfirmed:true,sourceAmount:null});}}}return validate(d);
}
function validate(d){
 const fail=msg=>{throw Error(msg)},int=(v,max=10000000)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
 if(!d||d.version!==2||!d.years||Array.isArray(d.years)||!d.settings||Array.isArray(d.settings))fail('백업 구조가 올바르지 않습니다.');
 const ids=new Set(),checkId=v=>{if(typeof v!=='string'||!/^[A-Za-z0-9-]{1,100}$/.test(v)||ids.has(v))fail('중복 또는 잘못된 식별자입니다.');ids.add(v)};
 for(const [year,ss] of Object.entries(d.years)){
 if(!/^(20\d{2}|2100)$/.test(year)||!Array.isArray(ss)||ss.length>10000||!d.settings[year]||!int(d.settings[year].start,11))fail('학년도 또는 계산 시작 월을 확인하세요.');
 for(const s of ss){checkId(s.id);if(typeof s.name!=='string'||!s.name.trim()||s.name.length>80||!int(s.grade,6)||s.grade<1||!int(s.room,99)||s.room<1||!int(s.number,999)||s.number<1||typeof s.voucher!=='boolean'||typeof s.identityConfirmed!=='boolean'||!Array.isArray(s.programs)||!s.opening)fail('학생 정보 형식 오류');
 for(const [k,max] of [['grade1',250000],['grade2',250000],['voucher',800000]])if(s.opening[k]!==null&&!int(s.opening[k],max))fail('기존 지원금 사용액이 한도를 벗어났습니다.');
 for(const p of s.programs){checkId(p.id);if(typeof p.name!=='string'||!p.name.trim()||p.name.length>80||!['monthly','session'].includes(p.mode)||!Array.isArray(p.months)||p.months.length!==12)fail('프로그램 정보 형식 오류');for(const m of p.months){if(typeof m.active!=='boolean'||typeof m.extrasConfirmed!=='boolean'||!['rate','book','material','kit'].every(k=>int(m[k]))||!int(m.count,1000)||!(m.sourceAmount===null||int(m.sourceAmount)))fail('월별 금액 형식 오류');}}
 }}return d;
}
const API={months,catalog,emptyMonth,amounts,calculate,subsidyBalances,migrate,validate};if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.Ledger=API;
})(globalThis);
