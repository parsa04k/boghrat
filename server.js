import http from 'node:http';import fs from 'node:fs';import crypto from 'node:crypto';import {DatabaseSync} from 'node:sqlite';
import {DEMAND,KEY,EVENTS,NEWS,CARDS} from './data.js';
const dir=new URL('.',import.meta.url),read=f=>fs.readFileSync(new URL(f,dir),'utf8');
const ROLES=['خرده‌فروش','عمده‌فروش','توزیع‌کننده','کارخانه'];
const src=read('legacy/game.html'),{SupplyChain}=new Function('ROLES',src.slice(src.indexOf('class Pipeline{'),src.indexOf('class GameEngine{'))+';return {SupplyChain}')(ROLES);
const ADMIN=process.env.ADMIN_PASSWORD;if(!ADMIN||ADMIN.length<7)throw Error('ADMIN_PASSWORD (7+ chars) is required');
const DATA=process.env.DATA_DIR||'data';fs.mkdirSync(DATA,{recursive:true});
const db=new DatabaseSync(DATA+'/beer.db');db.exec('PRAGMA journal_mode=WAL;PRAGMA foreign_keys=ON;CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)');
const q=(s,...a)=>db.prepare(s).all(...a),one=(s,...a)=>db.prepare(s).get(...a),run=(s,...a)=>db.prepare(s).run(...a);
const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const r=f();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}};
for(const f of fs.readdirSync(new URL('migrations',dir)).sort())if(!one('SELECT 1 FROM migrations WHERE name=?',f))tx(()=>{db.exec(read('migrations/'+f));run('INSERT INTO migrations VALUES(?)',f)});
const fail=(m,s=400)=>{throw Object.assign(Error(m),{status:s})};
const hash=t=>crypto.createHash('sha256').update(t).digest('hex');

// بازسازی قطعی وضعیت از تصمیم‌های ذخیره‌شده؛ upto = دوره باز
function replay(room,upto){
 const c=JSON.parse(room.config),ch=new SupplyChain({init:120,base:100,shipDelay:2,orderDelay:1,hold:c.hold,backCost:c.back});
 const P=q('SELECT * FROM periods WHERE room_id=? ORDER BY round',room.id);let carry=null,demand;
 for(let n=1;n<=upto;n++){
  const p=P[n-1],cards=q('SELECT * FROM cards WHERE room_id=? AND round=?',room.id,n),has=k=>cards.find(x=>x.card===k);
  demand=carry??(p.event==='yalda'?Math.round(p.base*1.5):p.base);
  if(p.event==='strike')ch.roles.forEach(r=>r.ships.skip=1);
  ch.begin(demand);
  if(p.event==='theft'){const m=ch.roles[c.victim].im;m.inv=Math.max(0,m.inv-50)}
  cards.filter(x=>x.card==='balloon').forEach(x=>ch.roles[x.role].im.receive(50));
  if(has('sms'))ch.roles[0].incoming=demand*=2;
  carry=has('loyal')?demand:null;
  if(n===upto&&room.status!=='done')break;
  const o=[0,0,0,0];q('SELECT * FROM decisions WHERE room_id=? AND round=?',room.id,n).forEach(d=>o[d.role]=d.qty);
  if(has('mirror'))o[2]=o[1];
  if(has('lenin'))o.forEach((v,i)=>o[i]=Math.max(v,has('lenin').val));
  if(has('stop'))o.forEach((v,i)=>{if(i!==has('stop').role)o[i]=0});
  ch.end(o)}
 return{ch,demand,period:P[upto-1]}}
function advance(room){
 if(one('SELECT count(*) n FROM decisions WHERE room_id=? AND round=?',room.id,room.round).n<4)return;
 const last=room.round>=JSON.parse(room.config).rounds,next={...room,round:last?room.round:room.round+1,status:last?'done':'running'};
 const {ch}=replay(next,next.round);
 ch.roles.forEach((r,i)=>{const h=r.hist[room.round-1];run('INSERT INTO results VALUES(?,?,?,?,?,?,?,?,?)',room.id,room.round,i,h.inc,h.order,h.inv,h.back,h.h,h.b)});
 run('UPDATE rooms SET round=?,status=? WHERE id=?',next.round,next.status,room.id);run('INSERT INTO log(room_id,msg) VALUES(?,?)',room.id,'processed '+room.round)}

const streams=new Set(),ping=()=>streams.forEach(s=>s.write('data: 1\n\n'));
const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max?v:fail('عدد نامعتبر');
const text=v=>typeof v==='string'&&v.trim()&&v.length<=40?v.trim():fail('نام نامعتبر');
const api={
 create(b){let code=crypto.randomBytes(4).toString('hex').toUpperCase();const rounds=int(b.rounds??40,1,40);
  tx(()=>{const id=run('INSERT INTO rooms(code,team,config) VALUES(?,?,?)',code,text(b.team),JSON.stringify({rounds,hold:.5,back:1,victim:crypto.randomInt(4)})).lastInsertRowid;
   DEMAND.forEach((d,i)=>run('INSERT INTO periods VALUES(?,?,?,?,?)',id,i+1,d,b.keyNews&&!KEY.includes(i+1)?null:NEWS[i],EVENTS[i+1]??null))});return{code}},
 start(b){if(!run("UPDATE rooms SET status='running' WHERE code=? AND status='waiting' AND (SELECT count(*) FROM players WHERE room_id=rooms.id)=4",b.code).changes)fail('چهار بازیکن لازم است');return{}},
 release(b){if(!run('DELETE FROM players WHERE role=? AND room_id=(SELECT id FROM rooms WHERE code=?)',int(b.role,0,3),String(b.code)).changes)fail('بازیکنی نیست');return{}},
 admin(){return q('SELECT * FROM rooms ORDER BY id DESC').map(r=>({code:r.code,team:r.team,status:r.status,round:r.round,
   players:q('SELECT role,name FROM players WHERE room_id=?',r.id).map(p=>({...p,online:[...streams].some(s=>s.key===r.code+p.role)})),
   decisions:q('SELECT * FROM decisions WHERE room_id=?',r.id),results:q('SELECT * FROM results WHERE room_id=? ORDER BY round,role',r.id),
   cards:q('SELECT * FROM cards WHERE room_id=?',r.id),now:r.status==='waiting'?null:(({demand,period,ch})=>({demand,event:period.event,inv:ch.roles.map(x=>x.im.inv),incoming:ch.roles.map(x=>x.incoming)}))(replay(r,r.round))}))},
 join(b){return tx(()=>{const r=one('SELECT * FROM rooms WHERE code=?',String(b.code).toUpperCase())??fail('اتاق پیدا نشد',404);const role=int(b.role,0,3);
  if(r.status==='done'||one('SELECT 1 FROM players WHERE room_id=? AND role=?',r.id,role))fail('این نقش در دسترس نیست',409);
  const token=crypto.randomBytes(24).toString('hex');run('INSERT INTO players VALUES(?,?,?,?)',r.id,role,text(b.name),hash(token));return{token}})},
 state(_,p){const r=one('SELECT * FROM rooms WHERE id=?',p.room_id),base={code:r.code,team:r.team,status:r.status,round:r.round,role:p.role,
   players:q('SELECT role,name FROM players WHERE room_id=?',r.id),history:q('SELECT round,inc,qty,inv,back,hold,short FROM results WHERE room_id=? AND role=?',r.id,p.role)};
  if(r.status!=='running')return base;
  const {ch,period,demand}=replay(r,r.round),me=ch.roles[p.role],used=q('SELECT * FROM cards WHERE room_id=?',r.id),mine=used.filter(x=>x.role===p.role),now=used.filter(x=>x.round===r.round),has=k=>now.find(x=>x.card===k);
  const dec=q('SELECT role,qty FROM decisions WHERE room_id=? AND round=?',r.id,r.round);
  return{...base,inv:me.im.inv,back:me.im.back,incoming:me.incoming,transit:me.ships.total,event:period.event,news:p.role===0?period.news:null,
   submitted:dec.map(d=>d.role),myOrder:dec.find(d=>d.role===p.role)?.qty,
   notices:now.filter(x=>['meeting','stop','lenin','mirror'].includes(x.card)).map(x=>CARDS[x.card][0]+(x.card==='lenin'?' (کف '+x.val+')':'')),
   peek:has('peek')&&p.role===3?dec.filter(d=>d.role!==3):null,
   forecast:has('eye')&&p.role===1?DEMAND.slice(r.round,Math.min(r.round+2,40)):null,demand:p.role===0?demand:null,
   cards:Object.entries(CARDS).filter(([,c])=>c[1]<0||c[1]===p.role).map(([id,c])=>({id,name:c[0],used:mine.some(x=>x.card===id)})),cardNow:mine.some(x=>x.round===r.round)}},
 order(b,p){return tx(()=>{const r=one('SELECT * FROM rooms WHERE id=?',p.room_id);if(r.status!=='running'||b.round!==r.round)fail('این دوره بسته است',409);
  const v=int(b.qty,0,999),old=one('SELECT 1 FROM decisions WHERE room_id=? AND round=? AND role=?',r.id,r.round,p.role);
  if(old&&!one("SELECT 1 FROM cards WHERE room_id=? AND round=? AND role=? AND card='regret'",r.id,r.round,p.role))fail('تصمیم قبلاً ثبت شده',409);
  run('INSERT OR REPLACE INTO decisions(room_id,round,role,qty) VALUES(?,?,?,?)',r.id,r.round,p.role,v);advance(r);return{}})},
 card(b,p){const r=one('SELECT * FROM rooms WHERE id=?',p.room_id),c=Object.hasOwn(CARDS,b.card)?CARDS[b.card]:fail('کارت نامعتبر');
  if(r.status!=='running'||b.round!==r.round||(c[1]>=0&&c[1]!==p.role))fail('استفاده از کارت مجاز نیست',403);
  const mine=one('SELECT 1 FROM decisions WHERE room_id=? AND round=? AND role=?',r.id,r.round,p.role);
  if(b.card==='regret'?!mine:mine)fail(b.card==='regret'?'اول سفارش را ثبت کنید':'کارت را پیش از سفارش بزنید');
  try{run('INSERT INTO cards VALUES(?,?,?,?,?)',r.id,r.round,p.role,b.card,b.card==='lenin'?int(b.val,0,999):0)}catch{fail('هر کارت یک بار و هر دوره یک کارت',409)}return{}}
};
const attempts=new Map();
http.createServer(async(req,res)=>{const u=new URL(req.url,'http://x'),name=u.pathname.slice(5),send=(s,b,t='application/json')=>{res.writeHead(s,{'content-type':t+';charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(b)};
 try{
  if(u.pathname==='/health'){one('SELECT 1');return send(200,'{"ok":true}')}
  if(u.pathname==='/')return send(200,read('public/index.html'),'text/html');
  if(u.pathname==='/offline')return send(200,src,'text/html');
  const token=req.headers.authorization?.slice(7)||u.searchParams.get('token')||'';
  const player=one('SELECT p.*,r.code FROM players p JOIN rooms r ON r.id=p.room_id WHERE token=?',hash(token));
  if(u.pathname==='/events'){res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache','x-accel-buffering':'no'});res.write(':ok\n\n');res.key=player&&player.code+player.role;streams.add(res);req.on('close',()=>{streams.delete(res);ping()});return ping()}
  if(!u.pathname.startsWith('/api/')||!Object.hasOwn(api,name))fail('یافت نشد',404);
  if(['create','start','admin','release'].includes(name)){const ip=req.socket.remoteAddress,a=attempts.get(ip);if(a?.n>=20&&Date.now()-a.t<60000)fail('کمی بعد تلاش کنید',429);
   if(hash(decodeURIComponent(req.headers['x-admin']||''))!==hash(ADMIN)){attempts.set(ip,{n:(a&&Date.now()-a.t<60000?a.n:0)+1,t:Date.now()});fail('رمز ادمین نادرست است',401)}}
  else if(name!=='join'&&!player)fail('نشست نامعتبر',401);
  let raw='';for await(const x of req){raw+=x;if(raw.length>2000)fail('درخواست بزرگ است',413)}
  const out=api[name](raw?JSON.parse(raw):{},player);send(200,JSON.stringify(out));if(!['state','admin'].includes(name))ping();
 }catch(e){if(!e.status)console.error(e);send(e.status||500,JSON.stringify({error:e.status?e.message:'خطای سرور'}))}
}).listen(process.env.PORT||3000,'0.0.0.0',()=>console.log('listening on '+(process.env.PORT||3000)));
setInterval(()=>streams.forEach(s=>s.write(':hb\n\n')),25000).unref();
for(const s of['SIGTERM','SIGINT'])process.on(s,()=>{db.close();process.exit(0)});
