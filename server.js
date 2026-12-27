const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
try{process.loadEnvFile()}catch{}
const E=process.env,PORT=E.PORT||3000,BASE=E.BASE_URL||(E.VERCEL?'https://'+E.VERCEL_PROJECT_PRODUCTION_URL:`http://localhost:${PORT}`),CUR=(E.CURRENCY||'USD').toUpperCase();
const DIR=E.DATA_DIR||path.join(__dirname,'data'),FILE=path.join(DIR,'db.json'),PUB=path.join(__dirname,'public');
const id=()=>crypto.randomBytes(6).toString('hex');
const hash=(p,s=id())=>s+':'+crypto.scryptSync(p,s,32).toString('hex');
const same=(a,b)=>a.length===b.length&&crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));
const check=(p,h)=>same(hash(p,h.split(':')[0]),h);
const seed=[['Sunset Tee','Men',1900],['Harbor Tee','Men',1900],['Field Shirt','Men',3900],['Sky Oxford Shirt','Men',4200],['Berry Midi Dress','Women',5900],['Marigold Dress','Women',5400],['Everyday Jeans','Men',4900],['Stone Hoodie','Women',4500],['Trail Jacket','Men',8900],['Pine Skirt','Women',3500],['Kids Tangerine Tee','Kids',1400],['Kids Plum Hoodie','Kids',2900]];
const R_URL=E.KV_REST_API_URL||E.UPSTASH_REDIS_REST_URL,R_TOKEN=E.KV_REST_API_TOKEN||E.UPSTASH_REDIS_REST_TOKEN;
// Vercel without a database: the shop can be browsed, but nothing is accepted that would be lost.
const PREVIEW=!!E.VERCEL&&!R_URL;
const fresh=()=>({users:[],orders:[],messages:[],sessions:{},subscribers:[],
 products:seed.map(([name,category,price],i)=>({id:'p'+(i+1),name,category,price,image:`/img/p${i+1}.svg`,sizes:category==='Kids'?['4Y','6Y','8Y']:['S','M','L','XL'],stock:25,description:`${name}: a comfortable, easy-care piece for everyday wear. Sample description, edit it in Admin.`,reviews:[]}))});
async function redis(...cmd){const r=await fetch(R_URL,{method:'POST',headers:{Authorization:'Bearer '+R_TOKEN},body:JSON.stringify(cmd)});const j=await r.json();if(!r.ok||j.error)throw Error('Database: '+(j.error||r.status));return j.result}
let db,dirty=false;const save=()=>{dirty=true};
async function load(){
 if(R_URL){const s=await redis('GET','shop:db');db=s?JSON.parse(s):fresh();if(!s)save()}
 else if(!db){db=!PREVIEW&&fs.existsSync(FILE)?JSON.parse(fs.readFileSync(FILE)):fresh();save()}
 if(!PREVIEW&&E.ADMIN_EMAIL&&E.ADMIN_PASSWORD){const email=E.ADMIN_EMAIL.toLowerCase();let u=db.users.find(u=>u.email===email);if(!u){db.users.push(u={id:id(),name:'Admin',email});save()}if(!u.admin||!u.pass||!check(E.ADMIN_PASSWORD,u.pass)){u.admin=true;u.pass=hash(E.ADMIN_PASSWORD);save()}}
}
async function flush(){if(!dirty||PREVIEW)return;if(R_URL)await redis('SET','shop:db',JSON.stringify(db));else{fs.mkdirSync(DIR,{recursive:true});fs.writeFileSync(FILE+'.tmp',JSON.stringify(db));fs.renameSync(FILE+'.tmp',FILE)}dirty=false}
// One request at a time per instance; a Redis lock stops two instances overwriting each other.
let queue=Promise.resolve();
function withData(write,fn){const run=queue.then(async()=>{let locked=false;
 if(R_URL&&write){for(let i=0;i<100&&!locked;i++){locked=await redis('SET','shop:lock','1','NX','PX',30000)==='OK';if(!locked)await new Promise(r=>setTimeout(r,100))}if(!locked)fail('The store is busy, please try again',503)}
 try{dirty=false;await load();try{return await fn()}finally{await flush()}}finally{if(locked)await redis('DEL','shop:lock')}});queue=run.catch(()=>{});return run}
const fail=(msg,code=400)=>{throw Object.assign(Error(msg),{code})};
const str=(v,n=200)=>String(v??'').trim().slice(0,n)||fail('Please fill in every field');
const mail=v=>{const e=str(v).toLowerCase();return /^\S+@\S+\.\S+$/.test(e)?e:fail('Enter a valid email')};
function price(items,code){
 if(!Array.isArray(items)||!items.length)fail('Your cart is empty');
 const want={};
 const lines=items.map(i=>{const p=db.products.find(p=>p.id===i.id)||fail('A product is no longer available');const qty=Math.floor(+i.qty);
  if(!(qty>0&&qty<=20)||!p.sizes.includes(i.size))fail('Check size and quantity');
  if((want[p.id]=(want[p.id]||0)+qty)>p.stock)fail(`Only ${p.stock} of ${p.name} left`);
  return{id:p.id,name:p.name,size:i.size,qty,price:p.price}});
 const subtotal=lines.reduce((s,l)=>s+l.price*l.qty,0);
 const c=String(code||'').toUpperCase();if(c&&c!=='WELCOME10')fail('That coupon code is not valid');
 const discount=c?Math.round(subtotal*.1):0,shipping=subtotal>=7500?0:600;
 return{lines,subtotal,discount,shipping,total:subtotal-discount+shipping};
}
const restock=o=>o.lines.forEach(l=>{const p=db.products.find(p=>p.id===l.id);if(p)p.stock+=l.qty});
async function stripe(url,body){const r=await fetch('https://api.stripe.com/v1/'+url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+E.STRIPE_SECRET_KEY},body:body&&new URLSearchParams(body)});const j=await r.json();if(!r.ok)fail(j.error?.message||'Payment provider error',502);return j}
const paid=s=>{const o=db.orders.find(o=>o.session===s.id);if(o&&s.payment_status==='paid'&&o.status==='Awaiting payment'){o.status='Paid';save()}};
const hits={};setInterval(()=>{for(const k in hits)delete hits[k]},60000).unref();
async function api(req,res,url,raw){
 const m=req.method,[,,a,b]=url.pathname.split('/');
 if(a==='stripe-webhook'&&m==='POST'){
  if(!E.STRIPE_WEBHOOK_SECRET)fail('Webhook not configured',404);
  const h=Object.fromEntries(String(req.headers['stripe-signature']).split(',').map(x=>x.split('=')));
  const sig=crypto.createHmac('sha256',E.STRIPE_WEBHOOK_SECRET).update(h.t+'.'+raw).digest('hex');
  if(!same(sig,h.v1||'')||Math.abs(Date.now()/1000-h.t)>300)fail('Bad signature');
  const ev=JSON.parse(raw),s=ev.data.object;
  if(ev.type==='checkout.session.completed'||ev.type==='checkout.session.async_payment_succeeded')paid(s);
  if(ev.type==='checkout.session.expired'){const o=db.orders.find(o=>o.session===s.id);if(o&&o.status==='Awaiting payment'){o.status='Cancelled';restock(o);save()}}
  return{ok:1};
 }
 if(m!=='GET'&&!String(req.headers['content-type']).startsWith('application/json'))fail('JSON required',415);
 const d=raw?JSON.parse(raw):{};
 const token=/(?:^|; )sid=(\w+)/.exec(req.headers.cookie||'')?.[1];
 const user=db.users.find(u=>u.id===db.sessions[token]);
 const need=()=>user||fail('Please sign in first',401),admin=()=>need().admin||fail('Admins only',403);
 const cookie=(v,age)=>res.setHeader('Set-Cookie',`sid=${v}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${BASE.startsWith('https')?'; Secure':''}`);
 const me=u=>u&&{name:u.name,email:u.email,admin:!!u.admin};
 if(m==='POST'){const k=(E.VERCEL&&req.headers['x-forwarded-for'])||req.socket.remoteAddress;if((hits[k]=(hits[k]||0)+1)>120)fail('Too many requests, wait a minute',429)}
 if(PREVIEW&&m!=='GET'&&a!=='quote')fail('This is a preview: ordering and accounts open once the database is connected',503);
 if(a==='config')return{currency:CUR,card:!!E.STRIPE_SECRET_KEY,user:me(user)||null};
 if(a==='products'&&m==='GET')return db.products;
 if(a==='register'||a==='login'){
  const email=mail(d.email),pw=str(d.password,100);let u=db.users.find(u=>u.email===email);
  if(a==='register'){if(u)fail('That email already has an account');if(pw.length<8)fail('Use at least 8 characters for the password');db.users.push(u={id:id(),name:str(d.name),email,pass:hash(pw)})}
  else if(!u||!check(pw,u.pass))fail('Email or password is incorrect',401);
  const t=crypto.randomBytes(24).toString('hex');db.sessions[t]=u.id;save();cookie(t,2592000);return me(u);
 }
 if(a==='logout'){delete db.sessions[token];save();cookie('',0);return{ok:1}}
 if(a==='quote')return price(d.items,d.coupon);
 if(a==='checkout'){
  const q=price(d.items,d.coupon),card=d.method==='card';
  if(card&&!E.STRIPE_SECRET_KEY)fail('Card payment is not set up');
  const o={id:id(),...q,currency:CUR,userId:user?.id,email:mail(d.email),name:str(d.name),phone:str(d.phone,30),address:str(d.address,400),method:card?'Card':'Cash on delivery',status:card?'Awaiting payment':'Placed',date:new Date().toISOString()};
  let redirect;
  q.lines.forEach(l=>db.products.find(p=>p.id===l.id).stock-=l.qty);
  if(card)try{const s=await stripe('checkout/sessions',{mode:'payment',customer_email:o.email,success_url:`${BASE}/#/order/${o.id}`,cancel_url:`${BASE}/#/cart`,'line_items[0][quantity]':1,'line_items[0][price_data][currency]':CUR.toLowerCase(),'line_items[0][price_data][unit_amount]':o.total,'line_items[0][price_data][product_data][name]':'Order '+o.id});o.session=s.id;redirect=s.url}catch(e){restock(o);throw e}
  db.orders.unshift(o);save();return{id:o.id,redirect};
 }
 if(a==='order'){const o=db.orders.find(o=>o.id===b)||fail('Order not found',404);if(o.status==='Awaiting payment'&&o.session)paid(await stripe('checkout/sessions/'+o.session));const{session,userId,email,phone,address,...safe}=o;return safe}
 if(a==='orders'){need();return db.orders.filter(o=>o.userId===user.id)}
 if(a==='review'){need();const p=db.products.find(p=>p.id===d.id)||fail('Not found',404);p.reviews=p.reviews.filter(r=>r.userId!==user.id);p.reviews.push({userId:user.id,name:user.name,rating:Math.min(5,Math.max(1,d.rating|0)),text:str(d.text,500)});save();return{ok:1}}
 if(a==='contact'){db.messages.unshift({name:str(d.name),email:mail(d.email),text:str(d.text,2000)});save();return{ok:1}}
 if(a==='subscribe'){const e=mail(d.email);if(!db.subscribers.includes(e))db.subscribers.push(e);save();return{ok:1}}
 if(a==='admin'){admin();
  if(m==='GET')return{orders:db.orders,messages:db.messages,subscribers:db.subscribers};
  if(b==='product'){const old=db.products.find(p=>p.id===d.id);const p={id:old?.id||id(),reviews:old?.reviews||[],name:str(d.name),category:str(d.category,30),price:Math.round(+d.price*100),stock:Math.max(0,d.stock|0),sizes:str(d.sizes).split(',').map(s=>s.trim()).filter(Boolean),image:str(d.image,500),description:str(d.description,1000)};if(!(p.price>0))fail('Enter a price');old?Object.assign(old,p):db.products.push(p);save();return p}
  if(b==='delete'){db.products=db.products.filter(p=>p.id!==d.id);save();return{ok:1}}
  if(b==='status'){const o=db.orders.find(o=>o.id===d.id)||fail('Not found',404);if(!['Placed','Paid','Shipped','Delivered','Cancelled'].includes(d.status)||o.status==='Cancelled')fail('Status cannot be changed');if(d.status==='Cancelled')restock(o);o.status=d.status;save();return{ok:1}}
 }
 fail('Not found',404);
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
http.createServer((req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','same-origin');
 let raw='';req.setEncoding('utf8');req.on('data',c=>{raw+=c;if(raw.length>1e5)req.destroy()});
 req.on('end',async()=>{try{
  const url=new URL(req.url,'http://x');
  if(url.pathname.startsWith('/api/')){const out=await withData(req.method!=='GET'||url.pathname.startsWith('/api/order/'),()=>api(req,res,url,raw));res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(out))}
  let f=path.join(PUB,url.pathname==='/'?'index.html':url.pathname);
  if(!f.startsWith(PUB+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())fail('Not found',404);
  res.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);
 }catch(e){if(!e.code||typeof e.code!=='number')console.error(e);res.statusCode=typeof e.code==='number'?e.code:500;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:res.statusCode===500?'Something went wrong':e.message}))}});
}).listen(PORT,()=>console.log('Store running at '+BASE));
