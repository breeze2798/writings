(function(root){
'use strict';
const E=typeof module!=='undefined'&&module.exports?require('./engine.js'):root.Ledger;
const norm=v=>String(v??'').replace(/[\s*＊]/g,'').trim();
const programName=v=>norm(v).replace(/[（(][월화수목금토일][요일]*[）)]/g,'').replace(/[-–]/g,'').replace(/부$/,'');
const aliases={grade:['학년'],room:['반'],number:['번호','출석번호'],name:['성명','이름','학생명'],program:['프로그램','프로그램명','강좌명','강좌'],sourceAmount:['대상금액'],rate:['수강료','월수강료'],book:['교재비'],material:['재료비'],kit:['교구비']};
const studentKey=s=>[s.grade,s.room,s.number,s.name].join('|');
function columns(row){const found={};for(const [key,names] of Object.entries(aliases)){const i=row.findIndex(v=>names.includes(norm(v)));if(i>=0)found[key]=i;}return ['grade','room','number','name'].every(k=>k in found)?found:null;}
function numeric(v,max,label){if(typeof v==='string')v=v.trim().replace(/,/g,'').replace(/원$/,'');if(v===''||v===null||v===undefined||!/^\d+$/.test(String(v))||!Number.isSafeInteger(Number(v))||Number(v)>max)throw Error(`${label}: 올바른 0 이상의 정수를 입력하세요.`);return Number(v);}

function parseClassSheet(sheetName,sheet,rows,XLSX){
 const gradeMatch=norm(sheetName).match(/^([1-6])학년$/);if(!gradeMatch)return null;
 const isHeader=r=>r.some(v=>['이름','성명'].includes(norm(v)))&&r.some(v=>norm(v).replace(/[,·]/g,'')==='월수금')&&r.some(v=>norm(v).replace(/[,·]/g,'')==='화목');
 if(!rows.some(isHeader))return null;
 const records=[],errors=[];let room=null,map=null,examinedStudents=0,excludedCustom=0,excludedCare=0;
 for(let i=0;i<rows.length;i++){const row=rows[i],classMatch=norm(row[0]).match(/^(\d+)반$/);if(classMatch){room=Number(classMatch[1]);map=null;continue;}
 if(isHeader(row)){map={number:row.findIndex(v=>['순','번호','출석번호'].includes(norm(v))),name:row.findIndex(v=>['이름','성명'].includes(norm(v))),courses:row.map((v,c)=>({v:norm(v).replace(/[,·]/g,''),c})).filter(o=>['월수금','화목'].includes(o.v)).map(o=>o.c),care:row.findIndex(v=>norm(v)==='돌봄')};continue;}
 if(row.every(v=>v===null||v===undefined||String(v).trim()===''))continue;
 const location=sheetName+' '+(i+1)+'행';
 try{if(!map||!room||map.number<0)throw Error('반 또는 명단 머리글을 확인하세요.');
 if(row.every((v,c)=>c===map.number||v===null||v===undefined||String(v).trim()===''))continue;
 for(const c of [map.number,map.name,...map.courses]){const cell=sheet[XLSX.utils.encode_cell({r:i,c})];if(cell?.f||cell?.t==='e')throw Error('수식 또는 오류 셀이 있습니다. 값으로 저장해 주세요.');}
 const number=numeric(row[map.number],999,'번호'),name=String(row[map.name]??'').trim();if(!number||!name)throw Error('번호와 이름을 확인하세요.');examinedStudents++;
 if(map.care>=0&&row[map.care])excludedCare++;
 for(const col of map.courses)for(const raw of String(row[col]??'').split(/[\n\r;,/]+/)){const course=raw.trim();if(!course)continue;if(/^[（(]\s*맞\s*[）)]/.test(course)){excludedCustom++;continue;}
 const nameOnly=programName(course).replace(/[A-Za-z]$/,'');const found=E.catalog.find(c=>c.name===nameOnly);if(!found)throw Error('알 수 없는 수강과목: '+course);
 records.push({grade:Number(gradeMatch[1]),room,number,name,program:found.name,rawProgram:course,rawCourse:course,location,values:{}});
 }
 }catch(err){errors.push(location+': '+err.message);}
 }
 return {records,errors,examinedStudents,excludedCustom,excludedCare};
}

function parse(workbook,XLSX){
 if(workbook.SheetNames.length>100)throw Error('시트가 너무 많습니다. 100개 이하로 나눠 주세요.');
 const records=[],warnings=[],errors=[],sheets=[],skipped=[];let readRows=0;const classSummary={sheets:0,examinedStudents:0,excludedCustom:0,excludedCare:0};
 for(const sheetName of workbook.SheetNames){const sheet=workbook.Sheets[sheetName];if(!sheet?.['!ref']){skipped.push(sheetName);continue;}
 const range=XLSX.utils.decode_range(sheet['!ref']);if(range.e.r>20000||range.e.c>100)throw Error(`${sheetName}: 읽기 범위가 너무 큽니다. 빈 서식을 정리하거나 명단만 새 파일에 저장하세요.`);
 const rows=XLSX.utils.sheet_to_json(sheet,{header:1,defval:null,blankrows:true,range:0});let header=-1,map;
 const matrix=parseClassSheet(sheetName,sheet,rows,XLSX);if(matrix){records.push(...matrix.records);errors.push(...matrix.errors);sheets.push(sheetName);classSummary.sheets++;for(const k of ['examinedStudents','excludedCustom','excludedCare'])classSummary[k]+=matrix[k];readRows+=matrix.records.length;if(readRows>10000)throw Error('한 번에 10,000건 이하만 불러올 수 있습니다.');continue;}
 for(let i=0;i<Math.min(rows.length,40);i++){map=columns(rows[i]);if(map){header=i;break;}}
 if(header<0){skipped.push(sheetName);continue;}sheets.push(sheetName);
 const sheetProgram=E.catalog.find(c=>c.name===programName(sheetName));
 for(let i=header+1;i<rows.length;i++){const row=rows[i];if(columns(row))continue;const rawKeys=['grade','room','number','name'].map(k=>row[map[k]]);
 if(rawKeys.every(v=>v===null||v===undefined||String(v).trim()===''))continue;
 if(row.some(v=>typeof v==='string'&&/^(합\s*계|총\s*계|소\s*계)$/.test(v.trim()))&&rawKeys.slice(0,3).every(v=>!v))continue;
 const location=`${sheetName} ${i+1}행`;
 try{for(const key of Object.keys(map)){const cell=sheet[XLSX.utils.encode_cell({r:i,c:map[key]})];if(cell?.f)throw Error('명단·금액에 수식이 있습니다. 계산 결과를 값으로 붙여 넣은 파일을 사용하세요.');if(cell?.t==='e')throw Error('엑셀 오류 값이 있습니다.');}
 const grade=numeric(row[map.grade],6,'학년'),room=numeric(row[map.room],99,'반'),number=numeric(row[map.number],999,'번호');
 if(!grade||!room||!number)throw Error('학년·반·번호는 1 이상이어야 합니다.');
 const name=String(row[map.name]??'').trim();if(!name||name.length>80)throw Error('학생 이름을 확인하세요.');
 const rawProgram=map.program===undefined?sheetName:row[map.program];const c=map.program===undefined?sheetProgram:E.catalog.find(c=>c.name===programName(rawProgram));
 const record={grade,room,number,name,program:c?.name??null,rawProgram:String(rawProgram??''),location,values:{}};
 for(const key of ['sourceAmount','rate','book','material','kit'])if(map[key]!==undefined){const v=row[map[key]];if(v!==null&&v!==undefined&&String(v).trim()!=='')record.values[key]=numeric(v,10000000,key);}
 records.push(record);if(++readRows>10000)throw Error('한 번에 10,000건 이하만 불러올 수 있습니다.');
 }catch(err){errors.push(`${location}: ${err.message}`);if(errors.length>100)throw Error('오류가 100건을 넘습니다. 학년·반·번호·성명 열을 확인하세요.');}
 }
 }
 if(!sheets.length)throw Error('학년·반·번호·성명(또는 이름) 머리글을 찾지 못했습니다.');
 if(!records.length&&!errors.length)throw Error('불러올 학생이 없습니다.');
 if(skipped.length)warnings.push('명단 머리글이 없어 제외된 시트: '+skipped.join(', '));
 if(classSummary.sheets)warnings.push('학년·반별 수강 현황: 전체 학생 '+classSummary.examinedStudents+'명 확인. (맞) 과목 '+classSummary.excludedCustom+'건과 돌봄 '+classSummary.excludedCare+'건은 제외했습니다. 선택형 수강과목이 있는 학생만 등록합니다. A·B·C·D 표시는 수업반으로 구분하여 원본 과목명에 보존합니다.');
 return {records,warnings,errors,sheets,skipped,classSummary};
}
function merge(db,parsed,options){
 const {year,month,kind,overwrite=false}=options;
 if(!/^(20\d{2}|2100)$/.test(String(year))||!Number.isInteger(month)||month<0||month>11||!['roster','voucher','students'].includes(kind))throw Error('학년도·적용 월·명단 종류를 확인하세요.');
 if(parsed.errors.length)throw Error('엑셀 오류를 먼저 수정하세요.');
 const next=structuredClone(db),list=next.years[year]??=[],stats={rows:parsed.records.length,added:0,enrollments:0,updated:0,kept:0,vouchers:0,duplicates:0,identityConflicts:0,pendingCosts:0},warnings=[...parsed.warnings];
 next.settings[year]??={start:kind==='roster'?month:0};
 if(kind==='roster'&&!list.some(s=>s.programs.some(p=>p.months.some(m=>m.active)))&&list.every(s=>Object.values(s.opening).every(v=>v===null)))next.settings[year].start=month;
 if(kind==='roster'&&month<next.settings[year].start)throw Error('적용 월이 현재 계산 시작 월보다 빠릅니다. 먼저 앱에서 계산 시작 월과 기존 사용액을 변경하세요.');
 const index=new Map();for(const s of list){if(index.has(studentKey(s)))throw Error('기존 자료에 동일한 학생 정보가 중복되어 있습니다. 먼저 정리하세요.');index.set(studentKey(s),s);}
 const seen=new Map(),newId=()=>root.crypto.randomUUID();
 for(const record of parsed.records){
 const key=studentKey(record),dupKey=key+'|'+(kind==='roster'?record.program:'');
 if(seen.has(dupKey)){if(kind==='roster'&&JSON.stringify(seen.get(dupKey))!==JSON.stringify(record.values))throw Error(`${record.location}: 같은 학생·프로그램의 금액이 다릅니다.`);stats.duplicates++;continue;}seen.set(dupKey,record.values);
 const c=E.catalog.find(c=>c.name===record.program);if(kind==='roster'&&!c)throw Error(`${record.location}: 프로그램 '${record.rawProgram}'을 찾지 못했습니다. 시트 이름이나 프로그램명 열을 확인하세요.`);
 let s=index.get(key);if(!s){s={id:newId(),grade:record.grade,room:record.room,number:record.number,name:record.name,voucher:false,identityConfirmed:true,opening:{grade1:null,grade2:null,voucher:null},programs:[]};index.set(key,s);list.push(s);stats.added++;}
 if(kind==='voucher'){if(!s.voucher)stats.vouchers++;s.voucher=true;continue;}
 if(kind!=='roster')continue;
 let p=s.programs.find(p=>p.name===c.name);if(!p){p={id:newId(),name:c.name,day:c.day,mode:'monthly',months:E.months.map(()=>E.emptyMonth(c))};s.programs.push(p);}
 if(p.months[month].active&&!overwrite){stats.kept++;continue;}
 if(p.mode!=='monthly')throw Error(`${record.location}: 기존 프로그램이 회당 계산 방식입니다. 월정액 자료로 덮어쓸 수 없습니다.`);
 const v=record.values,m={...E.emptyMonth(c),active:true,sourceAmount:v.sourceAmount??null};for(const k of ['rate','book','material','kit'])if(k in v)m[k]=v[k];
 m.extrasConfirmed=(!c.event||(c.event==='book'?'book' in v:'kit' in v));
 const standard=m.rate-Math.min(3000,m.rate)+m.book+m.material+m.kit;
 if(m.sourceAmount!==null&&standard!==m.sourceAmount)m.extrasConfirmed=false;
 if(record.rawCourse)m.sourceCourse=record.rawCourse;
 if(!m.extrasConfirmed)stats.pendingCosts++;if(p.months[month].active)stats.updated++;else stats.enrollments++;p.months[month]=m;
 }
 const groupMap=new Map();for(const s of list){const k=[s.grade,s.room,s.number].join('-');if(!groupMap.has(k))groupMap.set(k,[]);groupMap.get(k).push(s);}
 for(const [key,ss] of groupMap)if(new Set(ss.map(s=>s.name)).size>1){stats.identityConflicts++;for(const s of ss){s.identityConfirmed=false;s.sourceNote=`같은 학년·반·번호(${key})의 이름 불일치. 원본 확인 후 학생 정보 수정 또는 동일인 병합이 필요합니다.`;}}
 E.validate(next);return {next,stats,warnings};
}
const api={parse,merge,studentKey};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ExcelImport=api;
})(globalThis);
