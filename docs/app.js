'use strict';
window.startLedger=async function(initialData,vaultSession){
const {months,catalog,emptyMonth,calculate,validate,migrate}=Ledger;
const KEY='afterschool-ledger-v2',OLD='afterschool-ledger-v1';
const $=s=>document.querySelector(s),uid=()=>crypto.randomUUID(),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const won=n=>n===null?'<span class="pending">확인 필요</span>':n.toLocaleString('ko-KR')+'원';
const group=s=>`${s.grade}-${s.room}-${s.number}`,labelMonth=i=>`${+year+(i>9?1:0)}년 ${months[i]}월`;
let editSnapshot=null,committing=false;
let db=initialData,year='2026',selected=null,view=String(initialData.settings?.[2026]?.start??0),onSave,results=new Map(),loadFailed=false,page=1;

function students(){return db.years[year]||[]}
function start(){return db.settings[year]?.start??0}
function current(){return students().find(s=>s.id===selected)}
async function save(force=false){try{validate(db);if(editSnapshot&&!force){$('#saveState').textContent='수정 중 · 저장 버튼을 눌러 완료하세요';return true;}$('#saveState').textContent='암호화 저장 중…';await vaultSession.save(db);$('#saveState').textContent='암호화 저장 완료';return true;}catch(e){$('#saveState').textContent='저장 실패 · 창을 닫지 마세요';alert('저장 실패: '+e.message);return false;}}
function toast(text){$('#notice').textContent=text;$('#notice').style.display='block';setTimeout(()=>$('#notice').style.display='none',3500)}
function selectOptions(list,value){return list.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(l)}</option>`).join('')}
function summarize(rows){const t={gross:0,base:0,grade:0,voucher:0,personal:0,tuition:0,book:0,material:0,kit:0};for(const row of rows)for(const k of Object.keys(t))t[k]=t[k]===null||row[k]===null?null:t[k]+row[k];return t;}
function visibleRows(result){return result.rows.filter(r=>view==='all'||r.month===+view)}
function balanceHTML(s,key){
 const b=Ledger.subsidyBalances(s,start(),view);
 if(key==='voucher')return b.voucherEligible?won(b.voucher):'<span class="muted">해당없음</span>';
 if(!b.gradeEligible)return '<span class="muted">해당없음</span>';
 if(view!=='all')return won(+view<5?b.grade1:b.grade2);
 if(start()>=5)return won(b.grade2);
 return '<span class="balance-period">3~7월 '+won(b.grade1)+'</span><span class="balance-period">8~2월 '+won(b.grade2)+'</span>';
}
function field(name,label,type='text',value='',options=''){return `<label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" value="${esc(value??'')}" ${options}>`}
function numberField(name,label,value,max=10000000,required=true){return field(name,label,'number',value,`min="0" max="${max}" step="1" ${required?'required':''}`)}
function modal(title,html,fn){$('#dialogTitle').textContent=title;$('#fields').innerHTML=html;onSave=fn;$('#dialog').showModal()}
$('#cancel').onclick=()=>$('#dialog').close();
$('#form').onsubmit=async e=>{e.preventDefault();try{if(await onSave(Object.fromEntries(new FormData(e.target)))===false)return;if(!await save())return;$('#dialog').close();render();}catch(err){alert(err.message)}};
function render(){
 results=new Map(students().map(s=>[s.id,calculate(s,start())]));
 $('#year').value=year;$('#start').innerHTML=selectOptions(months.map((m,i)=>[i,`${i>9?'다음 해 ':''}${m}월`]),start());
 if(view==='all'||+view<start())view=String(start());
 $('#view').innerHTML=selectOptions(months.map((m,i)=>[i,labelMonth(i)]).slice(start()),view);
 $('#statsTitle').textContent=labelMonth(+view)+' 통계결과';
 $('#period').textContent=`${year}학년도 · ${labelMonth(start())}부터 계산`;
 const allRows=[...results.values()].flatMap(visibleRows),t=summarize(allRows),pending=students().filter(s=>visibleRows(results.get(s.id)).some(r=>r.personal===null)).length;
 $('#studentCount').textContent=`${students().filter(s=>visibleRows(results.get(s.id)).length).length} / ${students().length}명`;
 $('#grossTotal').innerHTML=won(t.gross);$('#supportTotal').innerHTML=won(t.grade===null||t.voucher===null?null:t.base+t.grade+t.voucher);$('#personalTotal').innerHTML=won(t.personal);
 $('#status').className='status '+(pending?'warning':'good');$('#status').textContent=pending?`${pending}명의 입력을 확인해야 합니다. 확인되지 않은 지원금과 개인 부담금은 합계에서 임의로 0원 처리하지 않습니다.`:allRows.length?'현재 조회 범위의 입력이 완료되었습니다. 계산 시작 월 이후의 모든 실제 수강 내역이 빠짐없이 입력되었는지 확인하세요.':'명단·백업 불러오기에서 엑셀(.xls·.xlsx) 또는 JSON 백업을 선택하거나 학생을 등록하세요.';
 const listing=StudentList.select(students(),results,{query:$('#search').value,grade:$('#gradeFilter').value,course:$('#courseFilter').value,status:$('#filter').value,start:start(),month:view,page});
 page=listing.page;const list=listing.items;
 $('#shown').textContent=`검색 결과 ${listing.total}명 · ${listing.from}–${listing.to}명 표시`;
 const first=Math.max(1,Math.min(page-2,listing.pages-4)),numbers=Array.from({length:Math.min(5,listing.pages)},(_,i)=>first+i);
 $('#pagination').innerHTML=`<button data-page="1" ${page===1?'disabled':''} aria-label="첫 페이지">처음</button><button data-page="${page-1}" ${page===1?'disabled':''}>이전</button>${numbers.map(n=>`<button data-page="${n}" ${page===n?'aria-current="page"':''} aria-label="${n}페이지">${n}</button>`).join('')}<button data-page="${page+1}" ${page===listing.pages?'disabled':''}>다음</button><button data-page="${listing.pages}" ${page===listing.pages?'disabled':''} aria-label="마지막 페이지">마지막</button><span>${page} / ${listing.pages} 페이지</span>`;
 $('#students').innerHTML=list.length?`<div class="scroll"><table><thead><tr><th>학생 / 학년-반-번호</th><th class="course-column">수강 과목</th><th>지원 대상</th><th>납부할 금액</th><th>초3 지원금 잔액</th><th>자유수강권 잔액</th><th>확인 상태</th></tr></thead><tbody>${list.map(s=>{const r=results.get(s.id),t=summarize(visibleRows(r));return `<tr class="${selected===s.id?'selected':''}"><td><button class="student-name" data-student="${s.id}">${esc(s.name)}</button><small class="sub">${group(s)}</small></td><td class="course-column"><div class="course-tags">${[...new Set(visibleRows(r).map(row=>row.programName))].map(name=>`<span class="course-tag">${esc(name)}</span>`).join('')||'<span class="muted">수강 없음</span>'}</div></td><td>${s.grade===3?'<span class="badge">초3</span>':''} ${s.voucher?'<span class="badge blue">자유수강권</span>':''}${s.grade!==3&&!s.voucher?'일반':''}</td>${['personal','grade','voucher'].map(k=>`<td class="${k==='personal'?'personal':''}">${k==='grade'||k==='voucher'?balanceHTML(s,k):won(t[k])}</td>`).join('')}<td><span class="${r.issues.length?'pending':'muted'}">${r.issues.length?'확인 필요':r.rows.length?'입력 완료':'수강 없음'}</span></td></tr>`}).join('')}</tbody></table></div>`:'<div class="empty">해당하는 학생이 없습니다.</div>';
 renderDetail();
 syncEditControls();
}

function syncEditControls(){
 const editing=!!editSnapshot;
 document.querySelectorAll('#detail input, #detail select, #detail button[data-action], #openingForm button').forEach(el=>{
  const action=el.dataset.action;
  el.disabled=committing||(action==='enable-edit'?editing:['save-edit','cancel-edit'].includes(action)?!editing:['delete','merge'].includes(action)?editing:!editing);
 });
 document.querySelectorAll('#searchPanel input, #searchPanel select, #searchPanel button, #pagination button, [data-student], #year, #view, .management button, .management input, .management select').forEach(el=>{
  if(editing){if(!el.hasAttribute('data-edit-lock'))el.dataset.editLock=el.disabled?'1':'0';el.disabled=true;}
  else if(el.hasAttribute('data-edit-lock')){el.disabled=el.dataset.editLock==='1';delete el.dataset.editLock;}
 });
}
function collectDetail(){
 const invalid=$('#detail').querySelector('input:invalid');if(invalid){invalid.reportValidity();return false;}if(!collectOpening())return false;
 const changed=new Set();document.querySelectorAll('#detail [data-field]').forEach(el=>{const p=current().programs.find(p=>p.id===el.dataset.p),m=p.months[+el.dataset.i],key=el.dataset.field,value=el.type==='checkbox'?el.checked:+el.value;if(['rate','count','book','material','kit'].includes(key)&&m[key]!==value)changed.add(m);m[key]=value;});
 for(const m of changed)m.extrasConfirmed=false;return true;
}
// Keep the focused field intact until the action collects its current value.
$('#detail').addEventListener('pointerdown',e=>{if(e.target.closest('button[data-action]'))e.preventDefault();});
function collectOpening(){const f=$('#openingForm');if(!f)return true;if(!f.reportValidity())return false;for(const [k,v] of new FormData(f))if(['grade1','grade2','voucher'].includes(k))current().opening[k]=v===''?null:+v;return true;}
window.prepareLedgerLogout=async()=>{
 if(committing)return false;
 if(editSnapshot){if(!confirm('수정 중인 내용을 저장하고 로그아웃할까요? 취소하면 수정 화면으로 돌아갑니다.'))return false;if(!collectDetail())return false;committing=true;syncEditControls();const ok=await save(true);committing=false;if(!ok){syncEditControls();return false;}editSnapshot=null;}
 return true;
};
window.addEventListener('beforeunload',e=>{if(editSnapshot){e.preventDefault();e.returnValue='';}});

function renderDetail(){const s=current();$('#detail').hidden=false;if(!s){$('#detail').innerHTML='<div class="payment-placeholder"><h2>학생별 납부금액 산출 결과</h2><p>위 목록에서 학생 이름을 선택해 주세요.</p></div>';return;}const r=results.get(s.id),st=start();
 const openingFields=s.grade===3&&st>0&&st<5?numberField('grade1','3월~계산 시작 월 직전까지 초3 사용액',s.opening.grade1,250000,false):s.grade===3&&st>5?numberField('grade2','8월~계산 시작 월 직전까지 초3 사용액',s.opening.grade2,250000,false):'';
 const vf=s.voucher&&st>0?numberField('voucher','3월~계산 시작 월 직전까지 자유수강권 사용액',s.opening.voucher,800000,false):'';

 $('#detail').innerHTML=`<div class="payment-result"><div><span>${labelMonth(+view)} 납부할 금액</span><h2>${esc(s.name)} <small>${group(s)}</small></h2></div><strong>${won(summarize(visibleRows(r)).personal)}</strong></div><div class="edit-toolbar"><div><strong>${editSnapshot?'수정 중 · 아직 저장되지 않았습니다':'조회 모드'}</strong><p>${editSnapshot?'강좌와 비용을 수정한 뒤 저장을 눌러 주세요. 금액은 미리 계산됩니다.':'수정 활성화를 누르면 학생 정보와 수강 내역을 변경할 수 있습니다.'}</p></div><div class="button-group"><button data-action="enable-edit" class="primary">수정 활성화</button><button data-action="add">+ 방과후 강좌 추가</button><button data-action="save-edit" class="primary">저장</button><button data-action="cancel-edit">취소</button></div></div><div class="section-title"><div><span class="eyebrow">STUDENT LEDGER</span><h2>${esc(s.name)} <small>${group(s)}</small></h2><p>${s.grade===3?'초3 지원 대상 · ':''}${s.voucher?'자유수강권 대상':'자유수강권 비대상'}</p></div><div class="button-group"><button data-action="edit">학생 정보</button><button data-action="merge">중복 학생 병합</button><button data-action="delete" class="danger">삭제</button></div></div>
 <div class="student-totals">${Object.entries({gross:'총비용',base:'기본지원',grade:'초3 지원금 잔액',voucher:'자유수강권 잔액',personal:'개인 부담'}).map(([k,title])=>`<div class="${k==='personal'?'personal':''}"><span>${title}</span><strong>${k==='grade'||k==='voucher'?balanceHTML(s,k):won(summarize(visibleRows(r))[k])}</strong></div>`).join('')}</div>
 ${r.issues.length?`<div class="warning-box">${r.issues.map(esc).join(' · ')}</div>`:''}${s.sourceNote?`<p class="source-note">원본 확인: ${esc(s.sourceNote)}</p>`:''}
 ${openingFields||vf?`<form id="openingForm" class="opening"><div><h3>기존 지원금 사용액</h3><p>${labelMonth(st)} 이전 사용액만 입력하세요. 사용한 적이 없다면 <b>0</b>을 입력하세요. 빈칸은 미확인 상태입니다.</p></div><div class="opening-fields">${openingFields}${vf}<button class="primary" type="submit">사용액 반영</button></div></form>`:''}
 <div class="balances"><span>잔액 기준: ${view==='all'?'입력된 마지막 수강 내역까지':labelMonth(+view)+'까지'} 기존 사용액과 수강 비용을 차감합니다. 초3 지원금은 3~7월·8~2월 각각 25만원이며 이월하지 않습니다. 사용액 0원은 전액, 빈칸은 확인 필요로 표시합니다.</span></div>
 <p class="footnote">교재비·재료비·교구비를 입력한 후 ‘비용 확인’을 체크하세요. 교재·단계 종료가 없는 달은 0원으로 확인합니다. 원본 대상금액은 비교용이며 새 계산에 더하지 않습니다.</p>
 ${s.programs.length?s.programs.map((p,pi)=>programHTML(p,pi,r)).join(''):'<div class="empty">수강 프로그램이 없습니다. 수강하는 프로그램을 추가하세요.</div>'}`;
 const f=$('#openingForm');if(f)f.onsubmit=async e=>{e.preventDefault();const vals=Object.fromEntries(new FormData(f));for(const k of ['grade1','grade2','voucher'])if(k in vals)s.opening[k]=vals[k]===''?null:+vals[k];if(!await save())return;render();toast('기존 사용액을 반영했습니다. 저장 버튼으로 완료하세요.');};
}
function programHTML(p,pi,result){const relevant=p.months.map((m,i)=>({m,i})).filter(x=>x.i>=start()&&(view==='all'||x.i===+view)),c=catalog.find(c=>c.name===p.name);
 return `<div class="program"><div class="program-head"><div><strong>${esc(p.name)} ${p.day?`(${esc(p.day)})`:''}</strong><small>${p.mode==='session'?'회당 단가 × 횟수':'월 정액'}${c?.material?` · 매월 재료비 ${c.material.toLocaleString()}원`:''}${c?.event==='book'?' · 교재 종료 월에 교재비 입력':c?.event==='kit'?' · 단계 종료 월에 교구비 110,000원':''}</small></div><div class="button-group">${pi?`<button data-action="up" data-p="${p.id}">지원 순서 앞당김</button>`:''}<button data-action="fill" data-p="${p.id}">기간 일괄 입력</button><button data-action="remove" data-p="${p.id}" class="danger">삭제</button></div></div><div class="scroll"><table class="month-table"><thead><tr><th>월</th><th>수강</th><th>${p.mode==='session'?'회당 단가':'수강료'}</th>${p.mode==='session'?'<th>횟수</th>':''}<th>교재비</th><th>재료비</th><th>교구비</th><th>비용 확인</th><th>기본지원</th><th>초3 사용액</th><th>자유수강권 사용액</th><th>개인 부담</th><th>원본 대상금액</th></tr></thead><tbody>${relevant.map(({m,i})=>{const row=result.rows.find(r=>r.programId===p.id&&r.month===i);return `<tr class="${m.active?'':'inactive'}"><td>${labelMonth(i)}</td><td><input aria-label="${months[i]}월 수강" type="checkbox" data-p="${p.id}" data-i="${i}" data-field="active" ${m.active?'checked':''}></td><td>${numberInput(p,m,i,'rate')}</td>${p.mode==='session'?`<td>${numberInput(p,m,i,'count')}</td>`:''}<td>${numberInput(p,m,i,'book')}</td><td>${numberInput(p,m,i,'material')}</td><td>${numberInput(p,m,i,'kit')}${c?.event==='kit'?`<button class="mini" data-action="kit" data-p="${p.id}" data-i="${i}">11만원 입력</button>`:''}</td><td><input aria-label="${months[i]}월 추가 비용 확인" type="checkbox" data-p="${p.id}" data-i="${i}" data-field="extrasConfirmed" ${m.extrasConfirmed?'checked':''}></td>${['base','grade','voucher','personal'].map(k=>`<td class="${k==='personal'?'personal':''}">${k==='grade'&&current().grade!==3||k==='voucher'&&!current().voucher?'<span class="muted">해당없음</span>':row?won(row[k]):'—'}</td>`).join('')}<td>${m.sourceAmount===null?'—':won(m.sourceAmount)}</td></tr>`}).join('')}</tbody></table></div></div>`;
}
function numberInput(p,m,i,k){const names={rate:'수강료',count:'횟수',book:'교재비',material:'재료비',kit:'교구비'};return `<input type="number" min="0" max="${k==='count'?1000:10000000}" step="1" required aria-label="${months[i]}월 ${names[k]}" value="${m[k]}" data-p="${p.id}" data-i="${i}" data-field="${k}">`;}
function studentForm(s={name:'',grade:1,room:1,number:1,voucher:false,identityConfirmed:true}){return field('name','학생 이름','text',s.name,'required maxlength="80"')+field('grade','학년','number',s.grade,'required min="1" max="6" step="1"')+field('room','반','number',s.room,'required min="1" max="99" step="1"')+field('number','번호','number',s.number,'required min="1" max="999" step="1"')+`<label class="check"><input name="voucher" type="checkbox" ${s.voucher?'checked':''}> 자유수강권 대상</label><label class="check"><input name="identityConfirmed" type="checkbox" ${s.identityConfirmed?'checked':''}> 학년·반·번호·이름 확인 완료</label>`;}
function studentValues(v){if(!v.name.trim())throw Error('이름을 입력하세요.');return {name:v.name.trim(),grade:+v.grade,room:+v.room,number:+v.number,voucher:!!v.voucher,identityConfirmed:!!v.identityConfirmed};}
function checkDuplicate(v,exclude){if(students().some(s=>s.id!==exclude&&s.grade===v.grade&&s.room===v.room&&s.number===v.number))throw Error('같은 학년·반·번호의 학생이 있습니다. 정보를 확인하거나 중복 학생 병합을 사용하세요.');}
$('#addStudent').onclick=()=>modal('학생 1명 등록',studentForm(),v=>{const values=studentValues(v);checkDuplicate(values);const s={id:uid(),...values,opening:{grade1:null,grade2:null,voucher:null},programs:[]};(db.years[year]??=[]).push(s);db.settings[year]??={start:0};selected=s.id;resetFilters();});
$('#students').onclick=e=>{const b=e.target.closest('[data-student]');if(b){selected=b.dataset.student;render();$('#detail').scrollIntoView({behavior:'smooth',block:'start'});}};
$('#detail').onchange=async e=>{const t=e.target;if(!editSnapshot||committing)return;if(t.closest('#openingForm')){if(!collectOpening())return;await save();render();return;}if(!t.dataset.field)return;if(!collectOpening())return;if(!t.checkValidity()){t.reportValidity();return;}const p=current().programs.find(x=>x.id===t.dataset.p),m=p.months[+t.dataset.i];m[t.dataset.field]=t.type==='checkbox'?t.checked:+t.value;if(['rate','count','book','material','kit'].includes(t.dataset.field))m.extrasConfirmed=false;if(!await save())return;render();};
$('#detail').onclick=async e=>{const b=e.target.closest('[data-action]');if(!b)return;if(b.disabled||committing)return;if(editSnapshot&&!['cancel-edit','save-edit'].includes(b.dataset.action)&&!collectDetail())return;const s=current(),p=s.programs.find(x=>x.id===b.dataset.p);switch(b.dataset.action){
case 'enable-edit':editSnapshot=structuredClone(db);render();break;
case 'cancel-edit':if(confirm('저장하지 않은 수정을 취소할까요?')){db=editSnapshot;editSnapshot=null;render();$('#saveState').textContent='변경 취소 · 기존 저장 자료 유지';}break;
case 'save-edit':{
 if(!collectDetail())return;
 committing=true;syncEditControls();const ok=await save(true);committing=false;if(ok)editSnapshot=null;render();if(ok)toast('수정 내용을 저장했습니다. 검색 결과와 납부금액에 반영되었습니다.');break;
}

case 'edit':modal('학생 정보 확인',studentForm(s),v=>{const values=studentValues(v);checkDuplicate(values,s.id);Object.assign(s,values);});break;
case 'delete':if(confirm(`${s.name} 학생의 모든 수강 내역을 삭제할까요? 백업이 없으면 복구할 수 없습니다.`)){db.years[year]=students().filter(x=>x.id!==s.id);selected=null;if(!await save())return;render();}break;
case 'add':modal('프로그램 등록',`<label for="program">프로그램</label><select id="program" name="program">${selectOptions(catalog.map((c,i)=>[i,`${c.name} (${c.day}) · ${c.rate.toLocaleString()}원`]),0)}</select><p>수강료와 정기 재료비가 자동으로 설정됩니다. 현재 선택한 월에 수강 등록됩니다. 교재·교구비가 있는 강좌는 추가 비용을 확인하세요.</p>`,v=>{const c=catalog[+v.program];if(s.programs.some(p=>p.name===c.name))throw Error('이미 등록된 프로그램입니다. 해당 프로그램의 수강 월을 선택하세요.');s.programs.push({id:uid(),name:c.name,day:c.day,mode:'monthly',months:months.map((_,i)=>({...emptyMonth(c),active:i===+view}))});});break;
case 'remove':if(confirm(`${p.name} 수강 내역을 삭제할까요?`)){s.programs=s.programs.filter(x=>x.id!==p.id);if(!await save())return;render();}break;
case 'up':{const i=s.programs.indexOf(p);if(i>0)[s.programs[i-1],s.programs[i]]=[s.programs[i],s.programs[i-1]];if(!await save())return;render();break;}
case 'kit':{const m=p.months[+b.dataset.i];m.kit=110000;m.extrasConfirmed=false;if(!await save())return;render();break;}
case 'fill':{const c=catalog.find(c=>c.name===p.name),first=view==='all'?start():+view;modal('기간별 비용 입력',`<p>선택 기간의 기존 비용을 덮어씁니다. 비정기 교재비·교구비는 부과되는 달만 선택하세요.</p><label>시작 월</label><select name="from">${selectOptions(months.map((m,i)=>[i,labelMonth(i)]).slice(start()),first)}</select><label>종료 월</label><select name="to">${selectOptions(months.map((m,i)=>[i,labelMonth(i)]).slice(start()),first)}</select>`+numberField('rate',p.mode==='session'?'회당 단가':'월 수강료',c?.rate??p.months[first].rate)+(p.mode==='session'?numberField('count','월 횟수',p.months[first].count,1000):'')+numberField('book','매월 교재비',0)+numberField('material','매월 재료비',c?.material??0)+numberField('kit','매월 교구비',0)+`<label class="check"><input name="confirmed" type="checkbox" required> 선택 기간의 비용을 확인했고 수강 상태로 변경합니다.</label>`,v=>{if(+v.from>+v.to)throw Error('시작 월이 종료 월보다 늦습니다.');for(let i=+v.from;i<=+v.to;i++)Object.assign(p.months[i],{active:true,rate:+v.rate,count:+v.count||0,book:+v.book,material:+v.material,kit:+v.kit,extrasConfirmed:true});});break;}
case 'merge':{const targets=students().filter(x=>x.id!==s.id&&x.grade===s.grade&&x.room===s.room&&x.number===s.number);if(!targets.length){alert('동일 학년·반·번호로 등록된 다른 학생이 없습니다.');break;}modal('같은 학생으로 병합',`<p>${esc(s.name)}의 프로그램을 아래 학생에게 합칩니다. 동일인임을 확인한 경우에만 저장하세요.</p><label>남길 학생</label><select name="target">${selectOptions(targets.map(t=>[t.id,t.name+' '+group(t)]),targets[0].id)}</select><label class="check"><input type="checkbox" required> 같은 학생임을 확인했습니다.</label>`,v=>{const target=students().find(x=>x.id===v.target);const merged=structuredClone(target);for(const k of ['grade1','grade2','voucher']){if(s.opening[k]!==null&&merged.opening[k]!==null&&s.opening[k]!==merged.opening[k])throw Error('기존 사용액이 서로 다릅니다. 먼저 확인하세요.');merged.opening[k]??=s.opening[k];}for(const incoming of s.programs){const existing=merged.programs.find(p=>p.name===incoming.name);if(!existing){merged.programs.push(structuredClone(incoming));continue;}for(let i=0;i<12;i++){if(existing.months[i].active&&incoming.months[i].active)throw Error('같은 프로그램·월의 수강 내역이 겹칩니다. 중복 내역을 먼저 확인하세요.');if(incoming.months[i].active)existing.months[i]=structuredClone(incoming.months[i]);}}merged.voucher=merged.voucher||s.voucher;merged.identityConfirmed=true;merged.sourceNote='동일인 확인 후 병합: '+[target.name,s.name].join(', ');db.years[year]=students().filter(x=>x.id!==s.id).map(x=>x.id===target.id?merged:x);selected=merged.id;});break;}
}};
function resetFilters(){page=1;$('#filter').value='all';$('#search').value='';$('#gradeFilter').value='';$('#courseFilter').value='';}
$('#courseFilter').innerHTML=selectOptions([['','전체 강좌'],...catalog.map(c=>[c.name,c.name])],'');
function filterChanged(){page=1;selected=null;render();}
$('#search').oninput=filterChanged;for(const id of ['filter','gradeFilter','courseFilter'])$('#'+id).onchange=filterChanged;
$('#resetFilters').onclick=()=>{resetFilters();selected=null;render();};
$('#pagination').onclick=e=>{const b=e.target.closest('[data-page]');if(!b||b.disabled)return;page=+b.dataset.page;selected=null;render();$('#studentPanel').scrollIntoView({behavior:'smooth',block:'start'});};$('#view').onchange=e=>{view=e.target.value;page=1;selected=null;render();};$('#year').onchange=e=>{if(!e.target.checkValidity()||!e.target.value){e.target.value=year;return;}year=e.target.value;selected=null;view=String(start());resetFilters();render();};
$('#start').onchange=e=>{const n=+e.target.value;if(n===start())return;e.target.value=String(start());modal('계산 시작 월 변경',`<p>${labelMonth(n)}부터 계산합니다.</p><p>기존 사용액의 기준일이 달라지므로 모든 학생의 기존 사용액을 미확인으로 되돌립니다. 수강 내역과 비용은 보존됩니다.</p><label class="check"><input type="checkbox" required> 새 기준일에 맞춰 기존 사용액을 다시 입력하겠습니다.</label>`,()=>{(db.settings[year]??={}).start=n;db.years[year]??=[];for(const s of students())s.opening={grade1:null,grade2:null,voucher:null};view=String(n);});};
$('#navStudents').onclick=()=>{$('#searchPanel').scrollIntoView({behavior:'smooth'});$('#search').focus({preventScroll:true});};
$('#navRules').onclick=$('#openRules').onclick=()=>$('#rulesDialog').showModal();
$('#closeRules').onclick=()=>$('#rulesDialog').close();
$('#openStats').onclick=()=>$('#statsDialog').showModal();
$('#closeStats').onclick=()=>$('#statsDialog').close();
function download(name,data,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('#backup').onclick=async()=>{if(!await save())return;download('방과후수강료계산-암호화백업.json',JSON.stringify(await vaultSession.backup()),'application/json');};
async function applyImported(next,importYear,importMonth){validate(next);await vaultSession.save(next);db=next;loadFailed=false;year=String(importYear);selected=null;view=String(importMonth??start());resetFilters();toast('자료를 불러왔습니다.');}
function showExcelImport(file,parsed){
 const foundYear=file.name.match(/(20\d{2}|2100)학년도/),foundMonth=file.name.match(/(?:^|[^\d])(1[0-2]|[1-9])월/);
 const initialYear=foundYear?foundYear[1]:year,initialMonth=foundMonth?months.indexOf(+foundMonth[1]):view==='all'?start():+view;
 const initialKind=/자유수강/.test(file.name)||parsed.sheets.some(s=>/자유수강|선정명단/.test(s))?'voucher':parsed.records.some(r=>r.program)?'roster':'students';
 modal('엑셀 명단 가져오기',`<p><strong>${esc(file.name)}</strong></p><p>${parsed.sheets.length}개 명단 시트 · ${parsed.records.length}개 행을 읽었습니다.</p><label for="importKind">명단 종류</label><select id="importKind" name="kind">${selectOptions([['roster','프로그램별 수강생 명단'],['voucher','자유수강권 대상자 명단'],['students','학생 기본 명단 (수강 등록 없음)']],initialKind)}</select>`+field('importYear','적용 학년도','number',initialYear,'min="2000" max="2100" step="1" required')+`<label for="importMonth">수강 내역 적용 월 (프로그램별 명단만 적용)</label><select id="importMonth" name="month">${selectOptions(months.map((m,i)=>[i,`${i>9?'다음 해 ':''}${m}월`]),initialMonth)}</select><label for="importOverwrite">기존 수강 내역 처리</label><select id="importOverwrite" name="overwrite"><option value="keep">같은 학생·프로그램·월이 있으면 기존 비용 보존</option><option value="replace">같은 학생·프로그램·월의 비용을 엑셀 기준으로 변경</option></select><p>다른 달의 비용, 기존 지원금 사용액은 보존합니다. 자유수강권 명단은 대상자를 추가하며 기존 대상자를 해제하지 않습니다.</p>${parsed.warnings.length?`<div class="warning-box">${parsed.warnings.map(esc).join('<br>')}</div>`:''}${parsed.errors.length?`<div class="warning-box"><strong>${parsed.errors.length}개 오류를 수정한 뒤 다시 불러오세요.</strong><ul>${parsed.errors.slice(0,10).map(s=>`<li>${esc(s)}</li>`).join('')}</ul></div>`:''}`,v=>{
 if(parsed.errors.length)throw Error('엑셀의 오류 행을 수정한 뒤 다시 불러오세요.');
 const imported=ExcelImport.merge(db,parsed,{year:v.importYear,month:+v.month,kind:v.kind,overwrite:v.overwrite==='replace'}),s=imported.stats;
 const sample=parsed.records.slice(0,6).map(r=>`<tr><td>${esc(r.name)}</td><td>${r.grade}-${r.room}-${r.number}</td><td>${esc(v.kind==='roster'?r.program:v.kind==='voucher'?'자유수강권 대상':'학생 등록')}</td></tr>`).join('');
 modal('가져오기 내용 확인',`<p><strong>${v.importYear}학년도${v.kind==='roster'?` · ${months[+v.month]}월`:''}</strong></p><div class="import-summary"><span>새 학생 <b>${s.added}명</b></span><span>새 수강 내역 <b>${s.enrollments}건</b></span><span>비용 변경 <b>${s.updated}건</b></span><span>기존 비용 보존 <b>${s.kept}건</b></span><span>자유수강권 새 지정 <b>${s.vouchers}명</b></span></div><p>${s.duplicates?`파일 안의 동일 중복 ${s.duplicates}건은 한 번만 반영합니다.`:''}</p>${s.identityConflicts||s.pendingCosts?`<div class="warning-box">이름이 다른 같은 학년·반·번호 ${s.identityConflicts}건 · 추가 비용 확인이 필요한 수강 내역 ${s.pendingCosts}건<br>지원금 사용액이 없는 학생은 별도로 입력해야 합니다.</div>`:''}<div class="scroll"><table><thead><tr><th>이름 (미리보기)</th><th>학년-반-번호</th><th>등록 내용</th></tr></thead><tbody>${sample}</tbody></table></div><p>기존 자료를 보관하려면 취소 후 전체 백업을 저장하세요. 엑셀 파일은 이 브라우저에서만 처리됩니다.</p><label class="check"><input type="checkbox" required> 학년도·적용 월과 변경 내용을 확인했습니다.</label>`,()=>applyImported(imported.next,v.importYear,v.kind==='roster'?+v.month:imported.next.settings[v.importYear].start));return false;
 });
}
let excelRegistrationOnly=false;
$('#restore').onclick=()=>{excelRegistrationOnly=false;$('#file').accept='.xls,.xlsx,.json';$('#file').click();};
$('#bulkStudents').onclick=()=>{excelRegistrationOnly=true;$('#file').accept='.xls,.xlsx';$('#file').click();};
$('#file').onchange=async e=>{const file=e.target.files[0];if(!file)return;const trigger=$('#restore');trigger.disabled=true;$('#bulkStudents').disabled=true;try{
 if(excelRegistrationOnly&&!/\.xlsx?$/i.test(file.name))throw Error('엑셀 일괄 등록에서는 .xls 또는 .xlsx 파일을 선택하세요. JSON 백업은 상단 명단·백업 불러오기를 사용하세요.');
 if(file.size>15000000)throw Error('15MB 이하 파일을 선택하세요.');
 if(/\.xlsx?$/i.test(file.name)){
 if(typeof XLSX==='undefined')throw Error('엑셀 읽기 도구가 로드되지 않았습니다. 페이지를 새로고침해 주세요.');
 const bytes=await file.arrayBuffer();let workbook;try{workbook=XLSX.read(bytes,{type:'array',cellFormula:true,cellHTML:false,cellStyles:false});}catch(err){throw Error('엑셀 파일을 읽지 못했습니다. 암호를 해제하고 정상적인 .xls 또는 .xlsx 파일로 저장하세요.');}
 showExcelImport(file,ExcelImport.parse(workbook,XLSX));
 }else if(/\.json$/i.test(file.name)){
 const raw=JSON.parse(await file.text());if(raw.backupType===Vault.KEY){modal('암호화 백업 열기','<p>백업을 만들 때 사용한 비밀번호 또는 당시의 복구키를 입력하세요. 이 브라우저의 관리자 비밀번호는 변경하지 않습니다.</p><label for="backupMethod">확인 방법</label><select id="backupMethod" name="method"><option value="password">백업 비밀번호</option><option value="recovery">백업 복구키</option></select>'+field('backupSecret','비밀번호 또는 복구키','password','','required autocomplete="off"'),async v=>{showJSONImport(await Vault.readBackup(raw.envelope,v.backupSecret,v.method==='recovery'),file.name);return false;});}else showJSONImport(raw,file.name);
 }else throw Error('.xls, .xlsx 또는 .json 파일을 선택하세요.');
 }catch(err){alert('불러오기 실패: '+err.message);}finally{trigger.disabled=false;$('#bulkStudents').disabled=false;e.target.value='';}};

function showJSONImport(raw,fileName){ const next=migrate(raw);modal('명단·백업 불러오기',`<p>${esc(fileName)}</p><p>${Object.entries(next.years).map(([y,ss])=>`${y}학년도 ${ss.length}명`).join(' · ')}</p><label>불러오기 방식</label><select name="mode"><option value="year">파일에 포함된 학년도만 교체 (다른 학년도 보존)</option><option value="all">전체 자료 교체</option></select><p>교체 대상 학년도의 기존 수강 내역과 사용액은 파일 내용으로 바뀝니다. 필요한 자료는 먼저 백업하세요.</p><label class="check"><input type="checkbox" required> 교체 범위를 확인했습니다.</label>`,v=>{const combined=v.mode==='all'?next:{version:2,years:{...db.years,...next.years},settings:{...db.settings,...next.settings}};return applyImported(combined,Object.keys(next.years)[0]||year);});}
$('#csv').onclick=()=>{const rows=[['학년도','계산시작월','학년','반','번호','학생','자유수강권대상','프로그램','연월','수강료','교재비','재료비','교구비','총비용','기본지원','초3지원','자유수강권','개인부담','확인상태','원본대상금액']];for(const s of students()){const r=results.get(s.id);for(const row of visibleRows(r))rows.push([year,labelMonth(start()),s.grade,s.room,s.number,s.name,s.voucher?'대상':'비대상',row.programName,labelMonth(row.month),row.tuition,row.book,row.material,row.kit,row.gross,row.base,row.grade??'',row.voucher??'',row.personal??'',r.issues.join(' / ')||'입력 완료',row.sourceAmount??'']);}const cell=v=>'"'+String(typeof v==='string'&&/^[=+@\-\t\r]/.test(v)?"'"+v:v).replace(/"/g,'""')+'"';download(`방과후정산-${year}-${view==='all'?'전체':months[+view]+'월'}.csv`,'\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');};
render();

};
