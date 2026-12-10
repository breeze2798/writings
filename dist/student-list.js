(function(root){
'use strict';
function select(students,results,{query='',grade='',course='',status='all',start=0,month='all',page=1}={}){
 const q=query.trim().toLowerCase(),parts=q.replace(/[학년반번호]/g,' ').split(/[\s-]+/).filter(Boolean);
 const numeric=parts.length>0&&parts.length<=3&&parts.every(x=>/^\d+$/.test(x));
 const list=students.filter(s=>{
  const identity=[s.grade,s.room,s.number],r=results.get(s.id);
  const matches=!q||s.name.toLowerCase().includes(q)||(numeric?parts.every((v,i)=>+v===identity[i]):identity.join('-').includes(q));
  const active=p=>p.months.some((m,i)=>m.active&&i>=start&&(month==='all'||i===+month));
  return matches&&(!grade||s.grade===+grade)&&(!course||s.programs.some(p=>p.name===course&&active(p)))&&(status==='all'||status==='active'&&s.programs.some(active)||status==='voucher'&&s.voucher||status==='grade3'&&s.grade===3||status==='pending'&&r.issues.length);
 }).sort((a,b)=>a.grade-b.grade||a.room-b.room||a.number-b.number||a.name.localeCompare(b.name,'ko'));
 const total=list.length,pages=Math.max(1,Math.ceil(total/20)),current=Math.min(pages,Math.max(1,Math.floor(page)||1));
 return {total,pages,page:current,from:total?(current-1)*20+1:0,to:Math.min(current*20,total),items:list.slice((current-1)*20,current*20)};
}
const api={select};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.StudentList=api;
})(globalThis);
