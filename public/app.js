const $=s=>document.querySelector(s),app=$('#app');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const load=k=>{try{return JSON.parse(localStorage[k])}catch{return[]}};
let cart=load('cart'),wish=load('wish'),products=[],cfg={},coupon='';
const money=c=>new Intl.NumberFormat(undefined,{style:'currency',currency:cfg.currency}).format(c/100);
const toast=t=>{$('#toast').textContent=t;clearTimeout(toast.t);toast.t=setTimeout(()=>$('#toast').textContent='',3500)};
async function api(p,d){const r=await fetch('/api/'+p,d&&{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});const j=await r.json();if(!r.ok)throw Error(j.error);return j}
function store(){localStorage.cart=JSON.stringify(cart);localStorage.wish=JSON.stringify(wish);$('#count').textContent=cart.reduce((n,i)=>n+i.qty,0)}
const card=p=>`<a href="#/product/${p.id}"><img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy"><div>${esc(p.name)}</div><b>${money(p.price)}</b></a>`;
const grid=l=>l.length?`<div class="grid">${l.map(card).join('')}</div>`:'<p>Nothing here yet. <a href="#/shop">Browse all clothes</a></p>';
const field=(n,label,type='text',v='')=>`<label>${label}<br><input name="${n}" type="${type}" value="${esc(v)}" required style="width:100%"></label>`;
const rows=o=>o.lines.map(l=>`<div>${l.qty} × ${esc(l.name)} (${esc(l.size)}) ${money(l.price*l.qty)}</div>`).join('');
const pages={
 about:'Loom & Line sells everyday clothing for women, men and kids. Replace this with your own story.',
 shipping:'Shipping is a flat 6.00 and free on orders of 75.00 or more. Unworn items can be returned within 30 days. Edit these terms to match your business.',
 privacy:'We collect your name, email, phone and address to process orders. Card details are handled by Stripe and never stored here. This is sample text: have your policy reviewed before launch.',
 terms:'Orders depend on stock availability. This is sample text: replace it with your own reviewed terms before launch.'};
function filterList(){const q=$('#q').value.toLowerCase(),c=$('#cat').value,s=$('#sort').value;
 let l=products.filter(p=>(!c||p.category===c)&&(p.name+p.description).toLowerCase().includes(q));
 if(s)l.sort((a,b)=>(a.price-b.price)*s);$('#list').innerHTML=grid(l)}
async function render(){
 const [,r='',id]=location.hash.split('/');products=await api('products');let h='';
 if(!r)h=`<h1>Clothes for every day of the week</h1><a class="btn" href="#/shop">Shop all clothes</a><div class="rail">${products.slice(0,7).map(p=>`<a href="#/product/${p.id}"><img src="${esc(p.image)}" alt="${esc(p.name)}"></a>`).join('')}</div><h2>New in</h2>${grid(products.slice(-4))}<p>Use code WELCOME10 for 10% off.</p>`;
 else if(r==='shop')h=`<h1>Shop</h1><div class="bar"><input id="q" type="search" placeholder="Search clothes" aria-label="Search"><select id="cat" aria-label="Category"><option value="">All categories</option>${[...new Set(products.map(p=>p.category))].map(c=>`<option>${esc(c)}</option>`).join('')}</select><select id="sort" aria-label="Sort"><option value="">Featured</option><option value="1">Price: low to high</option><option value="-1">Price: high to low</option></select></div><div id="list"></div>`;
 else if(r==='product'){const p=products.find(p=>p.id===id);h=!p?'<h2>Product not found</h2>':`<div class="split"><img src="${esc(p.image)}" alt="${esc(p.name)}"><div class="stack"><h1>${esc(p.name)}</h1><b>${money(p.price)}</b><p>${esc(p.description)}</p><p>${p.stock?p.stock+' in stock':'Sold out'}</p><select id="size" aria-label="Size">${p.sizes.map(s=>`<option>${esc(s)}</option>`).join('')}</select>${p.stock?`<button data-add="${p.id}">Add to cart</button>`:''}<button class="alt" data-wish="${p.id}">${wish.includes(p.id)?'Remove from wishlist':'Add to wishlist'}</button></div></div><h2>Reviews</h2>${p.reviews.map(v=>`<p><b>${esc(v.name)}</b> ${'★'.repeat(v.rating)}<br>${esc(v.text)}</p>`).join('')||'<p>No reviews yet.</p>'}${cfg.user?`<form class="stack" data-f="review"><input type="hidden" name="id" value="${p.id}"><select name="rating" aria-label="Rating">${[5,4,3,2,1].map(n=>`<option value="${n}">${n} stars</option>`).join('')}</select><textarea name="text" required placeholder="Your review"></textarea><button>Post review</button></form>`:'<a href="#/account">Sign in to write a review</a>'}<h2>You may also like</h2>${grid(products.filter(x=>x.category===p.category&&x!==p).slice(0,4))}`}
 else if(r==='wishlist')h='<h1>Wishlist</h1>'+grid(products.filter(p=>wish.includes(p.id)));
 else if(r==='cart'){cart=cart.filter(i=>products.some(p=>p.id===i.id));store();let q,err='';if(cart.length)try{q=await api('quote',{items:cart,coupon})}catch(e){err=e.message;coupon=''}
  h='<h1>Cart</h1>'+(!cart.length?grid([]):cart.map((i,n)=>{const p=products.find(p=>p.id===i.id);return`<div class="row"><img src="${esc(p.image)}" alt=""><span>${esc(p.name)} (${esc(i.size)})<br>${money(p.price)}</span><input type="number" min="1" max="20" value="${i.qty}" data-qty="${n}" aria-label="Quantity"><button class="alt" data-del="${n}">Remove</button></div>`}).join('')+`<p>${esc(err)}</p><form class="bar" data-f="coupon"><input name="code" placeholder="Coupon code" value="${esc(coupon)}"><button class="alt">Apply coupon</button></form>`+(q?`<p>Subtotal ${money(q.subtotal)}<br>Discount ${money(q.discount)}<br>Shipping ${money(q.shipping)}<br><b>Total ${money(q.total)}</b></p><h2>Delivery details</h2><form class="stack" data-f="checkout">${field('name','Full name','text',cfg.user?.name)}${field('email','Email','email',cfg.user?.email)}${field('phone','Phone','tel')}${field('address','Full address')}<select name="method" aria-label="Payment"><option value="cod">Cash on delivery</option>${cfg.card?'<option value="card">Pay by card</option>':''}</select><button>Place order</button></form>`:''))}
 else if(r==='order'){const o=await api('order/'+id);if(sessionStorage.pending===id&&o.status!=='Awaiting payment'){cart=[];store();delete sessionStorage.pending}h=`<h1>Order ${esc(o.id)}</h1><p>Status: <b>${o.status}</b></p>${rows(o)}<p>Total ${money(o.total)} (${o.method})</p><p>Bookmark this page to track your order.</p>`}
 else if(r==='account'){if(!cfg.user)h=`<div class="split"><form class="stack" data-f="login"><h2>Sign in</h2>${field('email','Email','email')}${field('password','Password','password')}<button>Sign in</button></form><form class="stack" data-f="register"><h2>Create account</h2>${field('name','Name')}${field('email','Email','email')}${field('password','Password (8+ characters)','password')}<button>Create account</button></form></div>`;
  else{const o=await api('orders');h=`<h1>Hello, ${esc(cfg.user.name)}</h1><div class="bar">${cfg.user.admin?'<a class="btn" href="#/admin">Open admin</a>':''}<button class="alt" data-out>Sign out</button></div><h2>Your orders</h2>${o.map(o=>`<div class="row"><a href="#/order/${o.id}">${o.id}</a><span>${o.status}</span><b>${money(o.total)}</b></div>`).join('')||'<p>No orders yet.</p>'}`}}
 else if(r==='admin'){const d=await api('admin'),p=products.find(p=>p.id===id)||{sizes:['S','M','L'],image:'/img/p1.svg'};
  h=`<h1>Admin</h1><h2>${p.id?'Edit':'Add'} product</h2><form class="stack" data-f="admin/product"><input type="hidden" name="id" value="${p.id||''}">${field('name','Name','text',p.name)}${field('category','Category','text',p.category)}${field('price','Price','number" step="0.01',p.price&&p.price/100)}${field('stock','Stock','number',p.stock)}${field('sizes','Sizes, comma separated','text',p.sizes.join(','))}${field('image','Image path or URL','text',p.image)}${field('description','Description','text',p.description)}<button>Save product</button></form><h2>Products</h2>${products.map(p=>`<div class="row"><span>${esc(p.name)} (${p.stock})</span><a href="#/admin/${p.id}">Edit</a><button class="alt" data-kill="${p.id}">Delete</button></div>`).join('')}<h2>Orders</h2>${d.orders.map(o=>`<div class="row"><span><b>${o.id}</b> ${esc(o.name)}, ${esc(o.phone)}, ${esc(o.email)}<br>${esc(o.address)}${rows(o)}${money(o.total)}, ${o.method}</span><select data-status="${o.id}" aria-label="Status">${[...new Set([o.status,'Placed','Paid','Shipped','Delivered','Cancelled'])].map(s=>`<option ${s===o.status?'selected':''}>${s}</option>`).join('')}</select></div>`).join('')||'<p>No orders yet.</p>'}<h2>Messages</h2>${d.messages.map(m=>`<p><b>${esc(m.name)}</b> ${esc(m.email)}<br>${esc(m.text)}</p>`).join('')}<h2>Subscribers</h2><p>${d.subscribers.map(esc).join(', ')}</p>`}
 else if(r==='contact')h=`<h1>Contact us</h1><form class="stack" data-f="contact">${field('name','Name')}${field('email','Email','email')}<textarea name="text" rows="5" required aria-label="Message" placeholder="Message"></textarea><button>Send message</button></form>`;
 else h=pages[r]?`<h1>${r[0].toUpperCase()+r.slice(1)}</h1><p>${pages[r]}</p>`:'<h1>Page not found</h1>';
 app.innerHTML=h;if(r==='shop')filterList();
}
const go=()=>render().catch(e=>app.innerHTML=`<p>${esc(e.message)}</p>`);
const run=fn=>async e=>{try{await fn(e)}catch(x){toast(x.message)}};
document.addEventListener('submit',run(async e=>{e.preventDefault();const f=e.target.dataset.f,d=Object.fromEntries(new FormData(e.target));
 if(f==='coupon'){coupon=d.code.trim();return go()}
 if(f==='checkout'){const b=e.target.querySelector('button');b.disabled=true;try{const o=await api(f,{...d,items:cart,coupon});if(o.redirect){sessionStorage.pending=o.id;location=o.redirect}else{cart=[];coupon='';store();location.hash='#/order/'+o.id}}finally{b.disabled=false}return}
 const out=await api(f,d);if(f==='login'||f==='register')cfg.user=out;e.target.reset();toast({contact:'Message sent',subscribe:'Subscribed',review:'Review posted','admin/product':'Product saved'}[f]||'Signed in');if(f!=='subscribe')go()}));
document.addEventListener('click',run(async e=>{const d=e.target.dataset;
 if(d.add){const size=$('#size').value,i=cart.find(i=>i.id===d.add&&i.size===size);i?i.qty=Math.min(20,i.qty+1):cart.push({id:d.add,size,qty:1});store();toast('Added to cart')}
 if(d.wish){wish=wish.includes(d.wish)?wish.filter(x=>x!==d.wish):[...wish,d.wish];store();go()}
 if(d.del){cart.splice(d.del,1);store();go()}
 if('out' in d){await api('logout',{});cfg.user=null;go()}
 if(d.kill&&confirm('Delete this product?')){await api('admin/delete',{id:d.kill});go()}}));
document.addEventListener('input',e=>{if(['q','cat','sort'].includes(e.target.id))filterList()});
document.addEventListener('change',run(async e=>{const d=e.target.dataset;
 if(d.qty){cart[d.qty].qty=Math.min(20,Math.max(1,+e.target.value|0));store();go()}
 if(d.status){await api('admin/status',{id:d.status,status:e.target.value});toast('Status updated');go()}}));
addEventListener('hashchange',()=>{scrollTo(0,0);go()});
api('config').then(c=>{cfg=c;store();go()});
