/* BURGERS & BITES: front-end behaviour
   Sections: data, food art, rendering, cart, interactions */
(() => {
'use strict';

const $  = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const money = n => '₹' + n.toLocaleString('en-IN');
/* Motion is ON by default (the videos and animations are the point of this site, even if the device has "reduce motion" switched on).
   Visitors who need less motion can switch it off with the Motion button in the footer; the choice is remembered. */
let reduce = false; try { reduce = localStorage.getItem('bb-motion') === 'off'; } catch (_) {}
document.documentElement.dataset.motion = reduce ? 'off' : 'on';
let uid = 0;
/* wishlist (saved on this device) */
const wish = new Set(); try { JSON.parse(localStorage.getItem('bb-wish') || '[]').forEach(i => wish.add(i)); } catch (_) {}

/* Set a number here (country code, no +) to send orders to WhatsApp, e.g. '919876543210' */
const CONFIG = Object.assign({ whatsapp: '' }, window.BB_CONFIG || {});

/* ------------------------------------------------------------------ DATA */
const BURGERS = [
  { id:'b-sig',   cat:'Burgers', name:'The Signature Stack', veg:true,  price:289, tag:"Chef's pick",
    desc:'Multigrain bun, mushroom and herb patty, melted cheddar, roasted peppers, basil and tomato.',
    layers:['top','sauce','lettuce','mush','cheese','patty','tomato','bottom'] },
  { id:'b-paneer',cat:'Burgers', name:'Crispy Paneer Crunch', veg:true,  price:229, tag:'Best seller',
    desc:'Crumb-fried paneer slab, mint mayo, crunchy lettuce and pickled onion.',
    layers:['top','lettuce','onion','paneer','sauce','bottom'] },
  { id:'b-smash', cat:'Burgers', name:'Double Smash Chicken', veg:false, price:329, tag:'Most ordered',
    desc:'Two smashed chicken patties, American cheese, pickles and our house burger sauce.',
    layers:['top','sauce','pickle','cheese','patty','cheese','patty','bottom'] },
  { id:'b-peri',  cat:'Burgers', name:'Peri Peri Zinger', veg:false, price:269, tag:'Spicy',
    desc:'Crispy chicken thigh, fiery peri peri glaze, crunchy slaw and cooling garlic mayo.',
    layers:['top','hot','lettuce','crisp','sauce','bottom'] },
  { id:'b-lava',  cat:'Burgers', name:'Cheese Lava Melt', veg:true,  price:249, tag:'Gooey',
    desc:'Aloo and corn patty with a molten cheese core, double cheddar, tomato and lettuce.',
    layers:['top','lettuce','tomato','cheese','crisp','cheese','bottom'] },
  { id:'b-tikka', cat:'Burgers', name:'Tandoori Tikka Burger', veg:false, price:259, tag:'',
    desc:'Tandoori-spiced chicken tikka, mint chutney mayo, onion rings and lettuce.',
    layers:['top','lettuce','onion','hot','patty','bottom'] },
  { id:'b-slide', cat:'Burgers', name:'Slider Trio', veg:true,  price:199, tag:'',
    desc:'Three mini veg burgers with cheddar and house sauce. Made for sharing.',
    layers:['top','cheese','crisp','bottom'] },
];
const FRIES = [
  { id:'f-salt',  cat:'Fries', name:'Classic salted',  veg:true, price:99,  kind:'none',   desc:'Skin-on cut, double-fried and salted while still hot.' },
  { id:'f-peri',  cat:'Fries', name:'Peri peri',       veg:true, price:119, kind:'peri',   desc:'Tossed in our fiery peri peri seasoning.' },
  { id:'f-loaded',cat:'Fries', name:'Cheesy loaded',   veg:true, price:159, kind:'cheese', desc:'Smothered in warm cheese sauce with jalapeños.' },
  { id:'f-masala',cat:'Fries', name:'Masala',          veg:true, price:129, kind:'masala', desc:'Chaat masala, lime and fresh coriander.' },
];
const COFFEE = [
  { id:'c-classic',cat:'Cold coffee', name:'Classic',        veg:true, price:129, kind:'classic', desc:'Blended with milk and ice, finished with a creamy froth.' },
  { id:'c-hazel',  cat:'Cold coffee', name:'Hazelnut',       veg:true, price:159, kind:'hazel',   desc:'Roasted hazelnut syrup, cold milk and a crunch of nuts.' },
  { id:'c-choco',  cat:'Cold coffee', name:'Chocolate frappe',veg:true,price:169, kind:'choco',   desc:'Thick chocolate coffee, whipped cream and dark drizzle.' },
  { id:'c-caramel',cat:'Cold coffee', name:'Caramel crunch', veg:true, price:179, kind:'caramel', desc:'Salted caramel ribbons through iced coffee, topped with cream.' },
];
const DRINKS = [
  { id:'d-cola',  cat:'Soft drinks', name:'Cola',            veg:true, price:59, kind:'cola',   desc:'Ice-cold and fizzy.' },
  { id:'d-lime',  cat:'Soft drinks', name:'Fresh lime soda', veg:true, price:69, kind:'lemon',  desc:'Sweet, salted or mixed.' },
  { id:'d-orange',cat:'Soft drinks', name:'Orange sparkler', veg:true, price:79, kind:'orange', desc:'Real orange, sparkling water, ice.' },
  { id:'d-masala',cat:'Soft drinks', name:'Masala soda',     veg:true, price:69, kind:'masala', desc:'Spiced, tangy and very refreshing.' },
  { id:'d-peach', cat:'Soft drinks', name:'Peach iced tea',  veg:true, price:89, kind:'peach',  desc:'Brewed strong, shaken with peach.' },
];
const ALL = [...BURGERS, ...FRIES, ...COFFEE, ...DRINKS];
const byId = id => ALL.find(i => i.id === id);

const COMBOS = [
  { id:'k-solo',  name:'Solo Stack', serves:'Serves 1', price:349, items:['b-paneer','f-salt','d-cola'], pop:false,
    parts:[['b',['top','lettuce','onion','paneer','sauce','bottom'],20,60,200],['f','none',190,30,140],['d','cola',300,40,120]] },
  { id:'k-duo',   name:'Duo Feast', serves:'Serves 2', price:649, items:['b-paneer','b-peri','f-peri','d-cola','d-lime'], pop:true,
    parts:[['f','peri',210,10,150],['b',['top','hot','lettuce','crisp','sauce','bottom'],0,70,180],['b',['top','lettuce','onion','paneer','sauce','bottom'],120,95,150],['d','lemon',320,30,120]] },
  { id:'k-squad', name:'Squad Box', serves:'Serves 3 to 4', price:949, items:['b-paneer','b-smash','b-peri','f-loaded','d-cola','d-cola'], pop:false,
    parts:[['f','cheese',150,0,150],['b',['top','sauce','pickle','cheese','patty','cheese','patty','bottom'],0,60,170],['b',['top','hot','lettuce','crisp','sauce','bottom'],150,90,150],['d','cola',290,30,115],['d','orange',350,50,100]] },
  { id:'k-cafe',  name:'Café Combo', serves:'Serves 1', price:429, items:['b-lava','c-classic','f-salt'], pop:false,
    parts:[['f','none',210,25,130],['b',['top','lettuce','tomato','cheese','crisp','cheese','bottom'],0,60,190],['c','classic',320,10,115]] },
];
COMBOS.push({ id:'k-veg', name:'The Veg Combo', serves:'Serves 1', price:399, feature:true,
  items:['b-paneer','c-classic','f-salt'] });   // featured combo: shown beside the video, not in the ticket row
const comboItemsText = c => {
  const m = {}; c.items.forEach(id => m[id] = (m[id] || 0) + 1);
  const nm = it => it.cat === 'Fries' ? it.name + ' fries' : it.name === 'Classic' ? 'Classic cold coffee' : it.name;
  return Object.entries(m).map(([id, n]) => (n > 1 ? n + ' x ' : '') + nm(byId(id)));
};
const comboWorth = c => c.items.reduce((s, id) => s + byId(id).price, 0);

const DEALS = [
  { big:'Free fries', small:'with any burger', note:'Opening week only', code:'FRIES1' },
  { big:'15% off',   small:'every Tuesday for students', note:'Show a valid college ID', code:'STUDENT15' },
  { big:'Free coffee', small:'with any Duo Feast', note:'Every Sunday', code:'BREWSUN' },
];

/* ------------------------------------------------------------ FOOD PHOTOS
   Real photography only. Items with no matching photo show a branded placeholder.
   To add a photo: drop the file in assets/ and add its path to PHOTOS below. */
const PHOTOS = {
  'b-sig':'p-sig', 'b-paneer':'p-paneer', 'b-smash':'p-smash', 'b-peri':'p-peri', 'b-lava':'p-lava', 'b-tikka':'p-tikka', 'b-slide':'p-slider',
  'f-salt':'p-fries-classic', 'f-peri':'p-fries-peri', 'f-loaded':'p-fries-cheese', 'f-masala':'p-fries-masala',
  'c-hazel':'p-hazel', 'c-caramel':'p-caramel', 'c-choco':'p-choco',
  'c-classic':'p-classic', 'd-masala':'p-masala', 'd-peach':'p-peach', 'd-cola':'p-cola', 'd-lime':'p-lime', 'd-orange':'p-orange',
};
const COMBO_PHOTOS = { 'k-solo':'k-solo', 'k-duo':'k-duo', 'k-squad':'k-squad', 'k-cafe':'k-cafe' };
const LEAD_PHOTO = 'assets/about-exploded.jpg';   // tall crop for the large Signature Stack card
const photoFor = it => PHOTOS[it.id] ? `assets/${PHOTOS[it.id]}.jpg` : null;
const PH = '<div class="ph" aria-hidden="true"><img src="assets/badge.png" alt=""></div>';
const artFor = (it, lazy = true) => { const s = photoFor(it);
  return `<div class="mfr">${s ? `<img class="pimg" src="${s}" alt="${it.name}" ${lazy ? 'loading="lazy"' : ''} width="1400" height="1000">` : PH}</div>`; };
function comboArt(c) {
  const s = COMBO_PHOTOS[c.id];
  return `<div class="mfr">${s ? `<img class="pimg" src="assets/${s}.jpg" alt="${c.name}: ${comboItemsText(c).join(', ')}" loading="lazy" width="1200" height="900">` : PH}</div>`;
}
// if a photo fails to load, fall back to the branded placeholder
addEventListener('error', e => {
  const t = e.target;
  if (t && t.tagName === 'IMG' && t.classList.contains('pimg')) {
    const p = t.parentElement; t.remove();
    if (!p.querySelector('.pimg') && !p.querySelector('.ph')) p.insertAdjacentHTML('beforeend', PH);
  }
}, true);

/* ------------------------------------------------------------- RENDERING */
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></svg>';
const wishBtn = it => `<button class="wish" data-wish="${it.id}" aria-pressed="${wish.has(it.id)}" aria-label="Save ${it.name} to wishlist">${HEART}</button>`;
const vegDot = v => `<span class="vd ${v ? 'vd--v' : 'vd--n'}" role="img" aria-label="${v ? 'Vegetarian' : 'Non-vegetarian'}"></span>`;

function renderBest() {
  const ids = ['b-sig','b-paneer','b-smash','b-peri','b-lava'];
  $('#bsGrid').innerHTML = ids.map((id, i) => {
    const it = byId(id);
    return `<article class="bcard ${i === 0 ? 'bcard--lead' : ''} rv" style="--d:${i*80}ms">
      <div class="bcard__art">${i === 0 ? `<div class="mfr"><img class="pimg" src="${LEAD_PHOTO}" alt="${it.name}" width="620" height="720"></div>` : artFor(it)}</div>
      <div class="bcard__body">
        <div class="bcard__top">${vegDot(it.veg)}${it.tag ? `<span class="chip">${it.tag}</span>` : ''}${wishBtn(it)}</div>
        <h3>${it.name}</h3>
        <p>${it.desc}</p>
        <div class="bcard__foot"><b>${money(it.price)}</b><button class="btn btn--solid btn--sm" data-add="${it.id}" aria-label="Add ${it.name} to cart">Add to cart</button></div>
      </div></article>`;
  }).join('');
}

let tab = 'Burgers', vegOnly = false;
const TABS = ['Burgers','Fries','Cold coffee','Soft drinks'];
function renderTabs() {
  $('#menuTabs').innerHTML = TABS.map(t => `<button role="tab" aria-selected="${t===tab}" class="${t===tab?'is-on':''}" data-tab="${t}">${t}</button>`).join('') + '<a class="tablink" href="#combos">Meal combos</a>';
}
function preview(it) {
  const art = $('#menuArt');
  art.innerHTML = artFor(it, false);
  art.classList.remove('swap'); void art.offsetWidth; art.classList.add('swap');
  $('#menuCap').innerHTML = `<strong>${it.name}</strong>${money(it.price)}`;
  $$('#menuList .mi').forEach(li => li.classList.toggle('is-hot', li.dataset.id === it.id));
}
function renderMenu() {
  const items = ALL.filter(i => i.cat === tab && (!vegOnly || i.veg));
  $('#menuList').innerHTML = items.length ? items.map((it, i) => `
    <li class="mi" data-id="${it.id}" tabindex="0" style="--d:${i*45}ms">
      ${vegDot(it.veg)}
      <div class="mi__t"><h3>${it.name}</h3><p>${it.desc}</p></div>
      <span class="mi__dots" aria-hidden="true"></span>
      <b>${money(it.price)}</b>
      ${wishBtn(it)}
      <button class="add" data-add="${it.id}" aria-label="Add ${it.name} to cart"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>
    </li>`).join('') : '<li class="mi mi--empty">No vegetarian items in this category yet.</li>';
  if (items[0]) preview(items[0]);
}
function initMenu() {
  renderTabs(); renderMenu();
  $('#menuTabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    tab = b.dataset.tab; renderTabs(); renderMenu();
  });
  $('#vegOnly').addEventListener('change', e => { vegOnly = e.target.checked; renderMenu(); });
  const list = $('#menuList');
  const hot = e => { const li = e.target.closest('.mi[data-id]'); if (li) preview(byId(li.dataset.id)); };
  list.addEventListener('mouseover', hot); list.addEventListener('focusin', hot);
}

function pickInit(kind, data, art, desc, price, chips, add) {
  let cur = data.find(d => photoFor(d)) || data[0];
  const draw = () => {
    $(art).innerHTML = artFor(cur); $(desc).textContent = cur.desc; $(price).textContent = money(cur.price);
    $$(chips + ' button').forEach(b => { const on = b.dataset.k === cur.id; b.setAttribute('aria-checked', on); b.classList.toggle('is-on', on); });
  };
  $(chips).innerHTML = data.map(d => `<button role="radio" data-k="${d.id}" aria-checked="false">${d.name}</button>`).join('');
  $(chips).addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; cur = byId(b.dataset.k); draw(); const a = $(art); a.classList.remove('swap'); void a.offsetWidth; a.classList.add('swap'); });
  $(add).addEventListener('click', () => addToCart(cur.id));
  draw();
}

function renderDrinks() {
  $('#drinkRow').innerHTML = DRINKS.map((d, i) => `
    <article class="drink rv" style="--d:${i*70}ms">
      <div class="drink__art">${artFor(d)}</div>
      <h3>${d.name}</h3><p>${d.desc}</p>
      <div class="drink__foot"><b>${money(d.price)}</b>${wishBtn(d)}<button class="add" data-add="${d.id}" aria-label="Add ${d.name} to cart"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></div>
    </article>`).join('');
}

function renderCombos() {
  $('#comboRow').innerHTML = COMBOS.filter(c => !c.feature).map((c, i) => {
    const save = comboWorth(c) - c.price;
    return `<article class="ticket rv" style="--d:${i*80}ms">
      ${c.pop ? '<span class="ticket__pop">Most popular</span>' : ''}
      <div class="ticket__art">${comboArt(c)}</div>
      <div class="ticket__body">
        <h3>${c.name}</h3><p class="ticket__serves">${c.serves}</p>
        <ul>${comboItemsText(c).map(t => `<li>${t}</li>`).join('')}</ul>
        <div class="ticket__foot"><div><b>${money(c.price)}</b><s>${money(comboWorth(c))}</s></div><span class="save">Save ${money(save)}</span></div>
        <button class="btn btn--solid" data-add="${c.id}" aria-label="Add ${c.name} to cart">Add to cart</button>
      </div></article>`;
  }).join('');
}

function renderVegCombo() {
  const c = COMBOS.find(x => x.id === 'k-veg'), root = $('#vcombo');
  const thumbs = { 'b-paneer':'assets/v-burger.jpg', 'c-classic':'assets/v-coffee.jpg', 'f-salt':'assets/v-fries.jpg' };
  const label = { 'b-paneer':'Veg burger', 'c-classic':'Classic cold coffee', 'f-salt':'Crispy French fries' };
  const worth = comboWorth(c);
  root.innerHTML = `
    <div class="vcombo__video rv">
      <video id="vcomboVideo" muted loop playsinline webkit-playsinline disablepictureinpicture disableremoteplayback preload="none"
        poster="assets/veg-combo-poster.jpg" aria-label="A crispy veg burger, golden fries and a tall classic cold coffee, served together"></video>
    </div>
    <div class="vcombo__body rv" style="--d:120ms">
      <span class="chip">Meal deal</span>
      <h3>${c.name}</h3>
      <p class="vcombo__desc">A golden, crunchy veg burger, a tall glass of ice-cold classic coffee and a box of hot, salted fries. Everything you want, one price.</p>
      <ul class="vcombo__items">${c.items.map(id => { const it = byId(id); return `
        <li><img src="${thumbs[id]}" alt="${label[id]}" loading="lazy" width="480" height="360"><span>${label[id]}</span><b>${money(it.price)}</b></li>`; }).join('')}
      </ul>
      <div class="vcombo__buy">
        <div class="vcombo__price"><b>${money(c.price)}</b><s>${money(worth)}</s><span class="save">Save ${money(worth - c.price)}</span></div>
        <button class="btn btn--solid" data-add="${c.id}" aria-label="Order the ${c.name} for ${money(c.price)}">Order Your Combo</button>
      </div>
    </div>`;
}
function initComboVideo() {
  const v = $('#vcomboVideo'); if (!v || reduce) return;   // motion switched off: poster only
  let loaded = false;
  new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) {
      if (!loaded) { v.src = innerWidth < 700 ? 'assets/veg-combo-m.mp4' : 'assets/veg-combo.mp4'; loaded = true; }
      const p = v.play(); if (p && p.catch) p.catch(() => {});
    } else if (loaded) v.pause();
  }), { rootMargin:'150px 0px', threshold:.12 }).observe(v);
}

function renderDeals() {
  $('#dealRow').innerHTML = DEALS.map((d, i) => `
    <article class="deal rv" style="--d:${i*80}ms">
      <h3>${d.big}</h3><p>${d.small}</p><small>${d.note}</small>
      <button class="code" data-code="${d.code}" aria-label="Copy code ${d.code}"><span>${d.code}</span><em>Copy</em></button>
    </article>`).join('');
  $('#dealRow').addEventListener('click', async e => {
    const b = e.target.closest('[data-code]'); if (!b) return;
    const code = b.dataset.code;
    try { await navigator.clipboard.writeText(code); } catch (_) {
      const t = document.createElement('textarea'); t.value = code; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } catch (__) {} t.remove();
    }
    const em = $('em', b); em.textContent = 'Copied'; b.classList.add('ok');
    toast(`Code ${code} copied`);
    setTimeout(() => { em.textContent = 'Copy'; b.classList.remove('ok'); }, 1800);
  });
}

/* ------------------------------------------------------------------- CART */
let cart = {};
try { cart = JSON.parse(localStorage.getItem('bb-cart') || '{}'); } catch (_) {}
const COMBO_BY_ID = Object.fromEntries(COMBOS.map(c => [c.id, c]));
const lookup = id => COMBO_BY_ID[id] || byId(id);
Object.keys(cart).forEach(id => { if (!lookup(id)) delete cart[id]; });
const save = () => { try { localStorage.setItem('bb-cart', JSON.stringify(cart)); } catch (_) {} };

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400);
}
function addToCart(id) {
  const it = lookup(id); if (!it) return;
  cart[id] = (cart[id] || 0) + 1; save(); renderCart();
  const n = $('#cartCount'); n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop');
  toast(`${it.name} added`);
}
function renderCart() {
  const ids = Object.keys(cart), count = ids.reduce((s, id) => s + cart[id], 0);
  const total = ids.reduce((s, id) => s + lookup(id).price * cart[id], 0);
  $('#cartCount').textContent = count; $('#cartCount').hidden = !count;
  $('#cartEmpty').hidden = !!count; $('#cartFoot').hidden = !count; $('#cartList').hidden = !count;
  $('#cartTotal').textContent = money(total);
  document.dispatchEvent(new CustomEvent('bb:cart'));
  $('#cartList').innerHTML = ids.map(id => { const it = lookup(id); return `<li>
    <div><h3>${it.name}</h3><span>${money(it.price)} each</span></div>
    <div class="qty"><button data-q="-1" data-id="${id}" aria-label="Remove one ${it.name}">−</button><b>${cart[id]}</b><button data-q="1" data-id="${id}" aria-label="Add one more ${it.name}">+</button></div>
    <strong>${money(it.price * cart[id])}</strong></li>`; }).join('');
}
let lastFocus;
function openCart() {
  lastFocus = document.activeElement;
  $('#scrim').hidden = false; requestAnimationFrame(() => { $('#scrim').classList.add('on'); $('#drawer').classList.add('on'); });
  $('#drawer').setAttribute('aria-hidden', 'false'); document.body.classList.add('lock');
  setTimeout(() => $('#cartClose').focus(), 60);
}
function closeCart() {
  $('#scrim').classList.remove('on'); $('#drawer').classList.remove('on'); $('#drawer').setAttribute('aria-hidden', 'true');
  document.body.classList.remove('lock'); setTimeout(() => { $('#scrim').hidden = true; }, 350);
  if (lastFocus) lastFocus.focus();
}
function initCart() {
  renderCart();
  document.addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (b) addToCart(b.dataset.add); });
  $('#cartOpen').onclick = openCart; $('#cartClose').onclick = closeCart; $('#scrim').onclick = closeCart;
  $('#cartBrowse').onclick = closeCart;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeCart(); closeNav(); } });
  $('#cartList').addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    const id = b.dataset.id; cart[id] += +b.dataset.q; if (cart[id] <= 0) delete cart[id]; save(); renderCart();
  });
  $('#checkout').onclick = () => { if (Object.keys(cart).length) { closeCart(); document.dispatchEvent(new CustomEvent('bb:checkout')); } };
  document.addEventListener('click', e => { const w = e.target.closest('[data-wish]'); if (w) toggleWish(w.dataset.wish); });
}
function toggleWish(id) {
  const it = byId(id); if (!it) return;
  if (wish.has(id)) { wish.delete(id); toast(`${it.name} removed from wishlist`); } else { wish.add(id); toast(`${it.name} saved to wishlist`); }
  try { localStorage.setItem('bb-wish', JSON.stringify([...wish])); } catch (_) {}
  $$('[data-wish]').forEach(b => b.setAttribute('aria-pressed', wish.has(b.dataset.wish)));
  document.dispatchEvent(new CustomEvent('bb:wish'));
}

/* ------------------------------------------------------------ INTERACTION */
const nav = $('#nav');
function closeNav() { nav.classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false'); }
function initNav() {
  $('#burger').onclick = () => { const o = nav.classList.toggle('open'); $('#burger').setAttribute('aria-expanded', o); };
  $$('#links a').forEach(a => a.addEventListener('click', closeNav));
  const links = $$('#links a');
  const secs = links.map(a => $(a.getAttribute('href'))).filter(Boolean);
  const map = { bestsellers:'#menu', sides:'#menu', drinks:'#menu', combos:'#menu', home:'' };
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const h = map[e.target.id] || '#' + e.target.id;
    links.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === h));
  }), { rootMargin: '-45% 0px -50% 0px' });
  $$('main > section').forEach(s => io.observe(s));
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 24);
  addEventListener('scroll', onScroll, { passive:true }); onScroll();
}

function initReveal() {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold:.14, rootMargin:'0px 0px -6% 0px' });
  $$('.rv, .mask, .about__visual, .pillars li').forEach(el => io.observe(el));
}

function initParallax() {
  if (reduce) return;
  const media = $('.hero__media'); let tick = false;
  const run = () => {
    tick = false;
    if (scrollY < innerHeight) media.style.transform = `translate3d(0,${scrollY * .18}px,0)`;
  };
  addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(run); } }, { passive:true }); run();
}

function initHero() {
  const v = $('#heroVideo'), hero = $('#home');
  v.src = innerWidth < 700 ? 'assets/hero-m.mp4' : 'assets/hero.mp4';   // lighter file for phones
  if (reduce) { v.removeAttribute('autoplay'); v.pause(); return; }   // poster only when motion is off
  const kick = () => { const q = v.play(); if (q && q.catch) q.catch(() => {}); };
  kick();
  // iOS Low Power Mode can block autoplay until the first touch
  ['touchstart','pointerdown','scroll','keydown'].forEach(ev => addEventListener(ev, () => { if (v.paused) kick(); }, { once:true, passive:true }));
  // soften the loop point by fading through black
  v.addEventListener('timeupdate', () => {
    const d = v.duration || 10;
    hero.classList.toggle('looping', d - v.currentTime < .45 || v.currentTime < .2);
  });
  new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { const q = v.play(); if (q && q.catch) q.catch(() => {}); } else v.pause(); }), { threshold:.05 }).observe(hero);
}

/* ------------------------------------------------------------------ BOOT */
renderBest(); initMenu();
pickInit('fries', FRIES, '#friesArt', '#friesDesc', '#friesPrice', '#friesChips', '#friesAdd');
pickInit('coffee', COFFEE, '#coffeeArt', '#coffeeDesc', '#coffeePrice', '#coffeeChips', '#coffeeAdd');
renderDrinks(); renderCombos(); renderVegCombo(); initComboVideo(); renderDeals();
initCart(); initNav(); initHero(); initParallax();
requestAnimationFrame(initReveal);

/* public API for the feature modules (app.js, ai.js, admin.js) */
window.BB = { $, $$, money, toast, ALL, COMBOS, DEALS, BURGERS, FRIES, COFFEE, DRINKS, byId, lookup, comboItemsText, comboWorth, photoFor, wish, toggleWish, addToCart,
  openCart, closeCart, closeNav, CONFIG, reduce,
  getCart: () => ({ ...cart }),
  setCart: c => { Object.keys(cart).forEach(k => delete cart[k]); Object.entries(c).forEach(([k, v]) => { if (lookup(k) && v > 0) cart[k] = v; }); save(); renderCart(); },
  clearCart: () => { Object.keys(cart).forEach(k => delete cart[k]); save(); renderCart(); } };
document.dispatchEvent(new CustomEvent('bb:ready'));
})();
