import {spawn} from 'node:child_process';import fs from 'node:fs';import assert from 'node:assert';import {DEMAND,NEWS} from './data.js';
assert.equal(NEWS.length,40);assert.equal(DEMAND.reduce((a,b)=>a+b),3975);
const dir=fs.mkdtempSync('/tmp/bg-'),env={...process.env,ADMIN_PASSWORD:'test-password',DATA_DIR:dir,PORT:'3111'};
const boot=async()=>{const p=spawn('node',['server.js'],{env,stdio:'inherit'});await new Promise(r=>setTimeout(r,700));return p};
const call=async(n,b,t='')=>{const r=await fetch('http://localhost:3111/api/'+n,{method:'POST',headers:{authorization:'Bearer '+t,'x-admin':n==='join'?'':'test-password'},body:JSON.stringify(b||{})});return{s:r.status,...{j:await r.json()}}};
let srv=await boot();
try{
 const rooms=[];for(const team of['A','B']){const{code}=(await call('create',{team})).j;const t=[];for(let role=0;role<4;role++)t.push((await call('join',{code,role,name:'p'+role})).j.token);
  assert.equal((await call('join',{code,role:0,name:'x'})).s,409);await call('start',{code});rooms.push(t)}
 const [a,b]=rooms;await call('order',{round:1,qty:100},a[0]);
 assert.equal((await call('order',{round:1,qty:5},a[0])).s,409);
 const other=(await call('state',{},a[1])).j;assert.equal(other.myOrder,undefined);assert.equal(other.news,null);assert.equal(other.round,1);
 for(let n=1;n<=40;n++){if(n===20){srv.kill();await new Promise(r=>setTimeout(r,200));srv=await boot()}
  await Promise.all(a.slice(n===1?1:0).map(t=>call('order',{round:n,qty:100},t)));
  if(n===26)assert.equal((await call('state',{},a[0])).j.demand,155);if(n===26)assert.equal((await call('state',{},a[0])).j.news,NEWS[26])}
 const all=(await call('admin')).j,A=all.find(r=>r.team==='A');
 assert.equal(A.status,'done');assert.equal(A.results.length,160);assert.equal(A.results.find(x=>x.round===27&&x.role===0).inc,155);
 assert.equal(all.find(r=>r.team==='B').results.length,0);
 console.log('ALL TESTS PASSED')
}finally{srv.kill()}

// صفحه‌ها، دسترسی، Real-time، وایلدکارت‌ها و آزاد کردن صندلی
srv=await boot();
try{
 const U='http://localhost:3111';for(const p of['/','/offline','/health'])assert.equal((await fetch(U+p)).status,200);
 assert.equal((await fetch(U+'/api/admin',{method:'POST',headers:{'x-admin':'wrong'}})).status,401);
 const sse=(await fetch(U+'/events')).body.getReader();
 const{code}=(await call('create',{team:'C'})).j,t=[];for(let role=0;role<4;role++)t.push((await call('join',{code,role,name:'c'})).j.token);
 let got='';while(!got.includes('data:'))got+=new TextDecoder().decode((await sse.read()).value);await sse.cancel();
 await call('start',{code});
 const st=async i=>(await call('state',{},t[i])).j,play=async(n,o=[10,20,30,40])=>{for(let i=0;i<4;i++)await call('order',{round:n,qty:o[i]},t[i])},use=async(i,card,round,val)=>assert.equal((await call('card',{card,round,val},t[i])).s,200,card);
 const res=async n=>(await call('admin')).j.find(r=>r.code===code).results.filter(x=>x.round===n);
 let inv=(await st(0)).inv;await use(0,'balloon',1);assert.equal((await st(0)).inv,inv+50);
 await use(1,'eye',1);assert.deepEqual((await st(1)).forecast,[107,94]);await play(1);
 await use(0,'sms',2);assert.equal((await st(0)).demand,214);await use(1,'mirror',2);await play(2);assert.equal((await res(2))[2].qty,20);
 await use(0,'loyal',3);await play(3);assert.equal((await st(0)).demand,94);
 await use(2,'stop',4);await play(4);assert.deepEqual((await res(4)).map(x=>x.qty),[0,0,30,0]);
 await use(3,'lenin',5,35);await play(5);assert.deepEqual((await res(5)).map(x=>x.qty),[35,35,35,40]);
 await call('order',{round:6,qty:1},t[0]);await use(3,'peek',6);assert.equal((await st(3)).peek[0].qty,1);
 await use(0,'regret',6);assert.equal((await call('order',{round:6,qty:2},t[0])).s,200);
 await use(1,'meeting',6);assert.ok((await st(2)).notices.length);
 await call('release',{code,role:2});assert.equal((await call('state',{},t[2])).s,401);
 assert.equal((await call('join',{code,role:2,name:'new'})).s,200);
 console.log('EXTENDED TESTS PASSED')
}finally{srv.kill()}
