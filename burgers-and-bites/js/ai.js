/* BURGERS & BITES: AI features
   1. Meal finder: a transparent scoring model (taste match + popularity + budget fit + completeness).
   2. Menu assistant: an on-device natural-language assistant (intent detection, entity extraction, fuzzy menu matching).
   Optional: set BB_CONFIG.chatEndpoint to your own server that calls an LLM. API keys must stay on that server. */
(() => {
'use strict';
const BB = window.BB; if (!BB || !BB.esc) return;
const { $, $$, money, toast, esc, CONFIG:cfg } = BB;
const B = cfg.business, P = cfg.pricing;
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* =========================================================== MEAL FINDER */
const SPICE = { 'b-peri':3, 'b-tikka':2, 'b-smash':1, 'b-paneer':1, 'b-lava':0, 'b-sig':0, 'b-slide':0, 'f-peri':3, 'f-masala':1.5, 'f-loaded':1, 'f-salt':0 };
const POP = it => ({ 'Best seller':3, 'Most ordered':3, "Chef's pick":2.5, 'Spicy':1, 'Gooey':1 }[it.tag] || 0);
const CAP = { 'k-solo':1, 'k-veg':1, 'k-cafe':1, 'k-duo':2, 'k-squad':4 };

function recommend({ diet = 'any', spice = 'medium', drink = 'coffee', budget = 400, people = 1, limit = 3 } = {}) {
  const target = { mild:0, medium:1.5, hot:3 }[spice] ?? 1.5;
  const burgers = BB.BURGERS.filter(b => diet === 'veg' ? b.veg : diet === 'nonveg' ? !b.veg : true);
  const sides = [null, ...BB.FRIES];
  const drinks = drink === 'none' ? [null] : drink === 'coffee' ? [null, ...BB.COFFEE] : [null, ...BB.DRINKS];
  const all = [];
  for (const b of burgers) for (const s of sides) for (const d of drinks) {
    const cost = b.price + (s ? s.price : 0) + (d ? d.price : 0);
    if (cost > budget) continue;
    const sv = s ? (SPICE[b.id] + (SPICE[s.id] || 0)) / 2 : SPICE[b.id];
    const c = { taste: Math.max(0, 4 - Math.abs(sv - target) * 1.3), popularity: POP(b) + (d ? .3 : 0), budget: 3 * Math.min(1, cost / budget), complete: (s ? 1.5 : 0) + (d || drink === 'none' ? 1.5 : 0) };
    all.push({ b, s, d, cost, c, score: c.taste + c.popularity + c.budget + c.complete });
  }
  all.sort((x, y) => y.score - x.score);
  const seen = new Set(), picks = [];
  for (const r of all) { if (seen.has(r.b.id)) continue; seen.add(r.b.id); picks.push(r); if (picks.length >= limit) break; }
  picks.forEach(r => {
    const why = [];
    why.push(r.b.veg ? 'vegetarian' : 'non-veg');
    why.push({ mild:'mild', medium:'medium-spice', hot:'extra-spicy' }[spice] + ' match');
    if (r.b.tag) why.push(`"${r.b.tag}" burger`);
    why.push(`uses ${money(r.cost)} of your ${money(budget)} budget`);
    r.why = why;
  });
  // ready-made combo that suits the group size and budget
  const combo = BB.COMBOS.filter(k => {
    const cap = CAP[k.id] || 1, veg = k.items.every(i => BB.byId(i).veg), nv = k.items.some(i => !BB.byId(i).veg);
    return (diet !== 'veg' || veg) && (diet !== 'nonveg' || nv) && k.price <= budget * people && (people <= cap) && (cap === 1 ? people === 1 : people >= Math.ceil(cap / 2 + (cap > 2 ? 0 : 1)));
  }).map(k => ({ k, save: BB.comboWorth(k) - k.price })).sort((a, b) => b.save - a.save)[0];
  return { picks, combo: combo ? combo.k : null, target };
}
BB.recommend = recommend;

function mealName(r) { return [r.b.name, r.s && (r.s.name + ' fries'), r.d && (r.d.cat === 'Cold coffee' ? (r.d.name === 'Classic' ? 'Classic cold coffee' : r.d.name + ' cold coffee') : r.d.name)].filter(Boolean); }
function addMeal(r, people) { [r.b, r.s, r.d].filter(Boolean).forEach(it => { for (let i = 0; i < people; i++) BB.addToCart(it.id); }); }

function initFinder() {
  const f = $('#finderForm'), out = $('#finderOut'), err = $('#finderErr');
  let last;
  f.addEventListener('submit', async e => {
    e.preventDefault(); err.hidden = true;
    const x = f.elements, budget = +x.budget.value, people = +x.people.value;
    if (!Number.isFinite(budget) || budget < 100 || budget > 2000) { err.textContent = 'Enter a budget between ₹100 and ₹2,000 per person.'; err.hidden = false; return; }
    if (!Number.isInteger(people) || people < 1 || people > 6) { err.textContent = 'Enter between 1 and 6 people.'; err.hidden = false; return; }
    out.innerHTML = '<div class="finder__load"><span class="spin"></span> Scoring every burger, side and drink…</div>';
    await sleep(600);
    const opt = { diet:x.diet.value, spice:x.spice.value, drink:x.drink.value, budget, people };
    const res = recommend(opt); last = { res, opt };
    if (!res.picks.length) { out.innerHTML = `<div class="empty"><p>Nothing fits ${money(budget)} per person with those choices. Our cheapest ${opt.diet === 'nonveg' ? 'non-veg ' : ''}burger is ${money(Math.min(...BB.BURGERS.filter(b => opt.diet === 'nonveg' ? !b.veg : true).map(b => b.price)))}. Try a higher budget.</p></div>`; return; }
    out.innerHTML = res.picks.map((r, i) => { const photo = BB.photoFor(r.b), n = mealName(r); const tot = r.cost * people;
      return `<article class="rec ${i === 0 ? 'rec--top' : ''}">
        ${photo ? `<img src="${photo}" alt="${esc(r.b.name)}" loading="lazy" width="200" height="150">` : ''}
        <div class="rec__body">
          <span class="chip">${i === 0 ? 'Best match' : 'Option ' + (i + 1)}</span>
          <h3>${n.map(esc).join(' + ')}</h3>
          <p class="rec__why">${esc(r.why.join(', '))}.</p>
          <div class="rec__foot"><div><b>${money(r.cost)}</b><small>per person${people > 1 ? `, ${money(tot)} for ${people}` : ''}, before tax</small></div><button class="btn btn--solid btn--sm" data-rec="${i}">Add meal to cart</button></div>
          <details><summary>How was this scored?</summary><ul class="rec__score">
            <li><span>Taste match</span><i><u style="width:${r.c.taste / 4 * 100}%"></u></i><b>${r.c.taste.toFixed(1)}</b></li>
            <li><span>Popularity</span><i><u style="width:${r.c.popularity / 3.3 * 100}%"></u></i><b>${r.c.popularity.toFixed(1)}</b></li>
            <li><span>Budget fit</span><i><u style="width:${r.c.budget / 3 * 100}%"></u></i><b>${r.c.budget.toFixed(1)}</b></li>
            <li><span>Complete meal</span><i><u style="width:${r.c.complete / 3 * 100}%"></u></i><b>${r.c.complete.toFixed(1)}</b></li>
            <li class="rec__tot"><span>Total score</span><b>${r.score.toFixed(1)}</b></li></ul></details>
        </div></article>`; }).join('')
      + (res.combo ? `<article class="rec rec--combo"><div class="rec__body"><span class="chip">Ready-made combo</span><h3>${esc(res.combo.name)}</h3><p class="rec__why">${esc(BB.comboItemsText(res.combo).join(', '))}. Saves ${money(BB.comboWorth(res.combo) - res.combo.price)} against ordering separately.</p><div class="rec__foot"><div><b>${money(res.combo.price)}</b><small>${esc(res.combo.serves)}</small></div><button class="btn btn--ghost btn--sm" data-add="${res.combo.id}">Add combo to cart</button></div></div></article>` : '');
  });
  out.addEventListener('click', e => { const b = e.target.closest('[data-rec]'); if (b && last) { addMeal(last.res.picks[+b.dataset.rec], last.opt.people); BB.openCart(); } });
}

/* ======================================================== MENU ASSISTANT */
const STOP = new Set('the a an of to for and or with is are do you have i me my want need can what whats how much does it this that please tell about any some there in on at your price cost burger burgers fries fry combo'.split(' '));
const tok = s => s.toLowerCase().replace(/₹/g, ' rs ').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
function lev(a, b) { if (Math.abs(a.length - b.length) > 1) return 9; const m = []; for (let i = 0; i <= a.length; i++) m[i] = [i]; for (let j = 0; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return m[a.length][b.length]; }
const sameWord = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && lev(a, b) <= 1);

const POOL = () => [...BB.ALL, ...BB.COMBOS.map(c => ({ ...c, cat:'Combos', desc:BB.comboItemsText(c).join(', '), veg:c.items.every(i => BB.byId(i).veg) }))];
const ALIAS = { 'b-smash':['smash', 'double smash'], 'b-peri':['zinger', 'peri peri burger'], 'b-sig':['signature', 'stack'], 'b-lava':['lava', 'melt'], 'b-slide':['slider', 'sliders'], 'b-tikka':['tikka', 'tandoori'], 'b-paneer':['paneer', 'crunch'],
  'c-classic':['classic coffee', 'classic cold coffee'], 'c-choco':['chocolate', 'frappe'], 'c-hazel':['hazelnut'], 'c-caramel':['caramel'], 'd-lime':['lime', 'nimbu', 'lemon'], 'd-peach':['peach', 'iced tea', 'ice tea'], 'd-masala':['masala soda'], 'd-orange':['orange', 'sparkler'], 'd-cola':['cola', 'coke'],
  'f-salt':['salted', 'classic fries', 'plain fries'], 'f-peri':['peri peri fries'], 'f-loaded':['loaded', 'cheesy'], 'f-masala':['masala fries'], 'k-solo':['solo'], 'k-duo':['duo'], 'k-squad':['squad'], 'k-cafe':['cafe combo', 'café'], 'k-veg':['veg combo'] };
const CATWORD = { Burgers:/burger/, Fries:/fries|fry/, 'Cold coffee':/coffee|frappe/, 'Soft drinks':/soda|drink|cola|tea|sparkler/, Combos:/combo/ };

function findItems(text) {
  const t = text.toLowerCase().replace(/é/g, 'e'), words = tok(t).filter(w => !STOP.has(w) || ['peri', 'cola'].includes(w));
  const res = [];
  POOL().forEach(it => {
    const nameToks = tok(it.name).filter(w => !STOP.has(w));
    let hit = 0;
    nameToks.forEach(nt => { if (words.some(w => sameWord(w, nt))) hit++; });
    let score = nameToks.length ? hit / nameToks.length : 0;
    (ALIAS[it.id] || []).forEach(a => { if (t.includes(a.replace('é', 'e'))) score = Math.max(score, 1.2); });
    if (score >= .5 && hit + (score > 1 ? 1 : 0) > 0) res.push({ it, score });
  });
  if (!res.length) return [];
  const cats = Object.keys(CATWORD).filter(c => CATWORD[c].test(t));
  let r = res; if (cats.length) { const f = res.filter(x => cats.includes(x.it.cat)); if (f.length) r = f; }
  const best = Math.max(...r.map(x => x.score));
  return r.filter(x => x.score >= best - .01).map(x => x.it).slice(0, 4);
}
const parseBudget = t => { const m = t.match(/(?:under|below|within|upto|up to|less than|around|budget(?: of| is| around)?|₹|rs\.?|inr)\s*₹?\s*(\d{2,4})/i) || t.match(/(\d{2,4})\s*(?:rs|rupees|₹)/i); return m ? +m[1] : 0; };
const parseQty = t => { const w = { one:1, two:2, three:3, four:4, five:5, a:1, an:1 }; const m = t.match(/\b(\d{1,2}|one|two|three|four|five)\b\s*(?:x\s*)?(?!rs|rupee)/i); return m ? Math.min(10, +m[1] || w[m[1].toLowerCase()] || 1) : 1; };
const listLine = it => `${it.name} (${money(it.price)})`;
const itemCard = it => `<div class="cb__item"><b>${esc(it.name)}</b> <span>${money(it.price)}</span><small>${it.veg ? 'Veg' : 'Non-veg'} · ${esc(it.desc)}</small><button class="cb__btn" data-add="${it.id}">Add to cart</button></div>`;
const dayOpen = () => { const h = B.hours; const f = s => { const [a, b] = s.split(':'); const n = +a; return `${n % 12 || 12}:${b} ${n < 12 ? 'AM' : 'PM'}`; }; return `${h.days}, ${f(h.open)} to ${f(h.close)}`; };

const ctx = { item:null, budget:0, diet:'any', people:1 };
function answer(raw) {
  const text = raw.trim(), t = text.toLowerCase(), has = re => re.test(t);
  const items = findItems(t);
  const chips = (...c) => ({ chips:c });
  const R = (html, extra = {}) => ({ html, ...extra });

  if (!text) return R('Ask me anything about our menu, prices, combos, offers or hours.');
  if (has(/^(hi|hello|hey|namaste|hii+|good (morning|afternoon|evening))\b/)) return R('Hi! I am the Burgers &amp; Bites menu assistant. I can answer questions about food, prices, combos and the restaurant, and suggest a meal for your budget.', chips('Suggest a meal under 300', 'Show combos', 'Veg options', 'Opening hours'));
  if (has(/\b(thanks|thank you|thx|great|awesome)\b/)) return R('You are welcome! Anything else I can help with?', chips('Show combos', 'Any offers?'));
  if (has(/^(bye|goodbye|see you)/)) return R('Bye! Enjoy your meal.');

  // order tracking
  if (has(/track|order status|where is my order|my order/)) {
    const id = (text.match(/BB-\d{6}-[A-Z0-9]{4}/i) || [])[0], ph = BB.normPhone((text.match(/[6-9]\d{9}/) || [])[0] || '');
    const u = BB.currentUser(), orders = BB.Store.get('orders', []);
    if (id) { const o = orders.find(x => x.id === id.toUpperCase() && ((u && x.userId === u.id) || (ph && BB.normPhone(x.customer.phone) === ph)));
      return o ? R(`Order <b>${o.id}</b> is <b>${esc(BB.statusLabel(o))}</b>. Total ${money(o.bill.total)}.`, { actions:[['Open full tracking', 'track:' + o.id]] })
        : R('I could not match that order. Send the order ID <i>and</i> the mobile number you used, or log in to see your own orders.', { actions:[['Track an order', 'open:track']] }); }
    if (u) { const mine = orders.filter(o => o.userId === u.id).sort((a, b) => b.createdAt - a.createdAt)[0];
      if (mine) return R(`Your latest order <b>${mine.id}</b> is <b>${esc(BB.statusLabel(mine))}</b>.`, { actions:[['Open full tracking', 'track:' + mine.id]] }); }
    return R('To track an order, send me the order ID and your mobile number, or open the tracker.', { actions:[['Track an order', 'open:track']] });
  }
  // cart
  if (has(/\b(my cart|show cart|view cart|cart total|what.?s in my cart|checkout|check out)\b/)) {
    const b = BB.bill('delivery'); if (!b.lines.length) return R('Your cart is empty. Tell me what you feel like eating.', chips('Best sellers', 'Suggest a meal under 300'));
    return R(`In your cart: ${b.lines.map(l => `${l.qty} x ${esc(l.item.name)}`).join(', ')}. Subtotal ${money(b.sub)}, total with GST ${money(b.total)}.`, { actions:[['Open cart', 'cart'], ['Checkout', 'open:checkout']] });
  }
  // add to cart
  if (has(/\b(add|order|buy|get me|i want|i.ll take|i will take|put)\b/) && items.length && !has(/how much|price|cost/)) {
    const it = items[0], q = parseQty(t); for (let i = 0; i < q; i++) BB.addToCart(it.id); ctx.item = it;
    const nm = it.cat === 'Fries' ? it.name + ' fries' : it.name; return R(`Added ${q} x <b>${esc(nm)}</b> to your cart.`, { actions:[['Open cart', 'cart'], ['Checkout', 'open:checkout']], ...chips('Suggest a drink', 'Show combos') });
  }
  if (has(/\badd (it|that|this)\b/) && ctx.item) { BB.addToCart(ctx.item.id); return R(`Added <b>${esc(ctx.item.name)}</b> to your cart.`, { actions:[['Open cart', 'cart']] }); }
  // hours
  if (has(/\b(open|close|closing|opening|timing|timings|hours|till when|what time)\b/) && !has(/deliver/)) return R(`We are open ${esc(dayOpen())}.${B.placeholder ? ' <i>(Placeholder hours until the real ones are confirmed.)</i>' : ''}`);
  if (has(/\b(where|address|location|located|find you|directions?|map|visit)\b/)) return R(`${B.address.map(esc).join(', ')}.${B.placeholder ? ' <i>(Placeholder address.)</i>' : ''}`, { actions:[['Open in Google Maps', 'url:https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(B.mapQuery)]] });
  if (has(/\b(phone|call|number|email|contact|whatsapp|instagram|facebook|insta|social)\b/)) return R(`Phone: ${esc(B.phone)}<br>Email: ${esc(B.email)}${B.placeholder ? '<br><i>(Placeholder details.)</i>' : ''}`, { actions:[['Contact form', 'goto:#contact']] });
  if (has(/deliver|takeaway|take away|pick ?up|shipping|delivery (fee|charge)|how long/)) return R(`We offer delivery and pickup. Delivery costs ${money(P.deliveryFee)}, free on orders of ${money(P.freeDeliveryOver)} or more. Estimated time: 35 to 45 minutes for delivery, 15 to 20 minutes for pickup.`);
  if (has(/\b(pay|payment|upi|card|cash|cod)\b/)) return R('Right now you can pay on delivery or at the counter. Online card and UPI payment will be added with a payment gateway.');
  if (has(/refund|cancel|return|wrong order|missing item/)) return R('You can cancel for free before we start preparing. For wrong, missing or damaged items, contact us within 24 hours with your order ID and a photo.', { actions:[['Read the Refund Policy', 'open:refund']] });
  if (has(/allerg|gluten|nut|dairy|jain|halal/)) return R('Our kitchen handles dairy, gluten, nuts and soy, so we cannot guarantee an allergen-free dish. Add allergies in the order notes, and check each dish description for its ingredients.');
  if (has(/\b(offers?|coupons?|discounts?|promos?|codes?|deals?)\b/)) return R('Current coupons:<br>' + Object.entries(BB.COUPONS).map(([c, d]) => `<b>${c}</b>: ${esc(d.label)}`).join('<br>') + '<br>Enter a code in your cart.');
  if (has(/\b(about|who are you|story|your (name|brand))\b/)) return R('Burgers &amp; Bites is a gourmet burger restaurant in Raipur, Chhattisgarh. We bake buns fresh daily, smash patties to order and make our sauces in house.');
  if (has(/\b(login|log in|register|sign up|account|history)\b/)) return R('You can log in or register from the person icon at the top. Your order history is saved in your account.', { actions:[['Log in', 'open:account']] });
  if (has(/\bwishlist|favou?rites?\b/)) return R('Tap the heart on any dish to save it. Your saved dishes are in the heart icon at the top.', { actions:[['Open wishlist', 'open:wishlist']] });

  // recommendations
  const budget = parseBudget(t); const veg = has(/\bveg(etarian)?\b/) && !has(/non.?veg/) ? 'veg' : has(/non.?veg|chicken|meat/) ? 'nonveg' : 'any';
  if (has(/recommend|suggest|what should|what to (eat|order|have)|hungry|surprise|something|best for|for (\d|two|three|four)|budget|under|within|upto|up to|less than|around/) && !(items.length && !has(/suggest|recommend|budget|under/))) {
    const people = has(/\b(for|with)\s*(2|two|couple)\b/) ? 2 : has(/\b(for|with)\s*(3|three)\b/) ? 3 : has(/\b(for|with)\s*(4|four)\b/) ? 4 : 1;
    const spice = has(/spic|hot|fiery|peri/) ? 'hot' : has(/mild|not spicy|less spicy/) ? 'mild' : 'medium';
    const drink = has(/no drink|without drink/) ? 'none' : has(/soda|cola|tea|soft/) ? 'soda' : 'coffee';
    const b = budget || ctx.budget || 400; ctx.budget = b;
    const res = recommend({ diet:veg === 'any' ? ctx.diet : veg, spice, drink, budget:b, people });
    if (!res.picks.length) return R(`Nothing fits ${money(b)} per person. Our cheapest burger is ${money(Math.min(...BB.BURGERS.map(x => x.price)))}. Try a higher budget.`);
    const r = res.picks[0];
    return R(`For ${money(b)}${people > 1 ? ' per person' : ''}${veg !== 'any' ? ', ' + (veg === 'veg' ? 'vegetarian' : 'non-veg') : ''}, I would pick:<br><b>${mealName(r).map(esc).join(' + ')}</b> for ${money(r.cost)}.<br><small>${esc(r.why.join(', '))}.</small>${res.combo ? `<br>Or the ready-made <b>${esc(res.combo.name)}</b> at ${money(res.combo.price)} (saves ${money(BB.comboWorth(res.combo) - res.combo.price)}).` : ''}`,
      { actions:[['Add this meal', 'meal:' + [r.b, r.s, r.d].filter(Boolean).map(x => x.id).join(',')], ...(res.combo ? [['Add the combo', 'add:' + res.combo.id]] : []), ['More options', 'goto:#recommend']] });
  }
  // combos
  if (has(/combo|meal deal|bundle/) && !items.length || has(/\bcombos\b/)) {
    const cs = BB.COMBOS.filter(c => !budget || c.price <= budget);
    return cs.length ? R('Our combos:<br>' + cs.map(c => `<b>${esc(c.name)}</b> (${esc(c.serves)}) ${money(c.price)}, saves ${money(BB.comboWorth(c) - c.price)}<br><small>${esc(BB.comboItemsText(c).join(', '))}</small>`).join('<br>'), { actions:[['See combos', 'goto:#combos']] }) : R('No combos fit that budget. Our cheapest combo is ' + money(Math.min(...BB.COMBOS.map(c => c.price))) + '.');
  }
  // specific item
  if (items.length) {
    ctx.item = items[0];
    if (items.length > 1 && items.every(i => i.cat === items[0].cat)) return R(items.map(itemCard).join(''));
    return R(itemCard(items[0]));
  }
  if (has(/best ?sellers?|popular|famous|most ordered|top|favou?rite|recommended/)) { const bs = ['b-sig', 'b-paneer', 'b-smash'].map(BB.byId); return R('Our best sellers:<br>' + bs.map(i => `<b>${esc(i.name)}</b> ${money(i.price)}`).join('<br>'), { actions:[['See best sellers', 'goto:#bestsellers']] }); }
  if (has(/cheap|cheapest|lowest|affordable|budget friendly|inexpensive/)) { const c = [...BB.ALL].sort((a, b) => a.price - b.price).slice(0, 4); return R('Our most affordable items: ' + c.map(listLine).join(', ') + '. Cheapest burger: ' + listLine([...BB.BURGERS].sort((a, b) => a.price - b.price)[0]) + '.'); }
  if (has(/expensive|costliest|premium|highest price/)) { const m = [...BB.BURGERS].sort((a, b) => b.price - a.price)[0]; return R(`Our priciest burger is <b>${esc(m.name)}</b> at ${money(m.price)}.`); }
  if (has(/non.?veg|chicken|meat/)) return R('Non-veg burgers: ' + BB.BURGERS.filter(b => !b.veg).map(listLine).join(', ') + '.');
  if (has(/\bveg(etarian)?\b/)) return R('Vegetarian burgers: ' + BB.BURGERS.filter(b => b.veg).map(listLine).join(', ') + '. All fries, coffees and drinks are vegetarian too.');
  if (has(/spic|hot|fiery|mild/)) return R(has(/mild/) ? 'For a mild taste try the <b>Signature Stack</b>, <b>Cheese Lava Melt</b> or <b>Slider Trio</b>.' : 'For heat try the <b>Peri Peri Zinger</b> (hottest), <b>Tandoori Tikka Burger</b>, or peri peri fries.');
  if (has(/burger|menu|what do you (have|serve|sell)/) && !has(/fries|coffee|drink/)) return R('Burgers: ' + BB.BURGERS.map(listLine).join(', ') + '.', { actions:[['Open the menu', 'goto:#menu']], ...chips('Fries', 'Cold coffee', 'Soft drinks') });
  if (has(/fries|fry|sides?/)) return R('Fries: ' + BB.FRIES.map(listLine).join(', ') + '.');
  if (has(/coffee|frappe/)) return R('Cold coffee: ' + BB.COFFEE.map(c => `${c.name} (${money(c.price)})`).join(', ') + '.');
  if (has(/drinks?|soda|beverage|juice|tea/)) return R('Soft drinks: ' + BB.DRINKS.map(listLine).join(', ') + '.');
  if (has(/price|cost|how much|rate/)) return R('Prices: burgers from ' + money(Math.min(...BB.BURGERS.map(b => b.price))) + ', fries from ' + money(Math.min(...BB.FRIES.map(b => b.price))) + ', cold coffee from ' + money(Math.min(...BB.COFFEE.map(b => b.price))) + ', soft drinks from ' + money(Math.min(...BB.DRINKS.map(b => b.price))) + '. Ask about any dish for its exact price.');

  return R('I am not sure about that one. I can help with the menu, prices, combos, offers, delivery, opening hours, and meal suggestions for your budget. For anything else, please use the contact form.', { ...chips('Suggest a meal under 300', 'Show combos', 'Veg options', 'Opening hours'), actions:[['Contact us', 'goto:#contact']] });
}

/* ---- optional LLM backend (never put an API key in this file) */
async function ask(text) {
  if (/^https?:\/\//.test(cfg.chatEndpoint || '')) {
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 9000);
      const r = await fetch(cfg.chatEndpoint, { method:'POST', headers:{ 'Content-Type':'application/json' }, signal:ctl.signal,
        body:JSON.stringify({ message:text, menu:BB.ALL.map(i => ({ name:i.name, cat:i.cat, price:i.price, veg:i.veg, desc:i.desc })), combos:BB.COMBOS.map(c => ({ name:c.name, price:c.price, items:BB.comboItemsText(c) })) }) });
      clearTimeout(tm); if (!r.ok) throw 0; const j = await r.json();
      if (j && typeof j.reply === 'string') return { html:esc(j.reply).replace(/\n/g, '<br>') };
    } catch (_) { /* fall back to the on-device assistant */ }
  }
  return answer(text);
}
BB.assistant = { answer, ask };

/* ---- chat widget */
function initChat() {
  const wrap = document.createElement('div'); wrap.className = 'fabs';
  const hasWa = /^\d{10,15}$/.test(cfg.whatsapp);
  wrap.innerHTML = `<a class="fab fab--wa" id="waFab" ${hasWa ? `href="https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent('Hi Burgers & Bites, I have a question.')}" target="_blank" rel="noopener"` : 'href="#contact"'} aria-label="Enquire on WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-4.2A8 8 0 1 1 8.4 19L4 20Z"/></svg><span>WhatsApp</span></a>
    <button class="fab fab--chat" id="chatFab" aria-expanded="false" aria-controls="chat" aria-label="Open the menu assistant"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/><path d="M8 10h8M8 13h5"/></svg><span>Ask AI</span></button>`;
  const chat = document.createElement('section'); chat.className = 'chat'; chat.id = 'chat'; chat.hidden = true; chat.setAttribute('aria-label', 'Menu assistant');
  chat.innerHTML = `<header class="chat__head"><img src="assets/badge.png" alt="" width="40" height="40"><div><b>Menu assistant</b><small>AI helper. Answers from our real menu.</small></div><button class="round" id="chatClose" aria-label="Close assistant"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>
    <div class="chat__log" id="chatLog" aria-live="polite"></div>
    <div class="chat__chips" id="chatChips"></div>
    <form class="chat__form" id="chatForm"><input id="chatIn" placeholder="Ask about food, prices, combos…" aria-label="Your message" maxlength="200" autocomplete="off"><button class="btn btn--solid btn--sm" type="submit" aria-label="Send">Send</button></form>
    <small class="chat__note">${/^https?:\/\//.test(cfg.chatEndpoint || '') ? 'Powered by our AI service.' : 'Runs on this device with built-in language rules. No data leaves your browser.'}</small>`;
  document.body.append(wrap, chat);
  const log = $('#chatLog'), input = $('#chatIn');
  const add = (who, html) => { const d = document.createElement('div'); d.className = 'msg msg--' + who; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
  const setChips = c => { $('#chatChips').innerHTML = (c || []).map(x => `<button type="button" data-q="${esc(x)}">${esc(x)}</button>`).join(''); };
  const act = a => { const [k, v] = [a.slice(0, a.indexOf(':') < 0 ? a.length : a.indexOf(':')), a.includes(':') ? a.slice(a.indexOf(':') + 1) : ''];
    if (k === 'cart') BB.openCart(); else if (k === 'open') BB.route(v); else if (k === 'track') BB.OPEN.track && (BB.openPanel && 0, BB.route('track')); else if (k === 'goto') { chat.hidden = true; $('#chatFab').setAttribute('aria-expanded', 'false'); const el = document.querySelector(v); el && el.scrollIntoView({ behavior:BB.reduce ? 'auto' : 'smooth' }); }
    else if (k === 'url') window.open(v, '_blank', 'noopener'); else if (k === 'add') BB.addToCart(v); else if (k === 'meal') v.split(',').forEach(id => BB.addToCart(id)); };
  const send = async txt => {
    txt = txt.trim(); if (!txt) return; add('me', esc(txt)); setChips([]);
    const typing = add('bot', '<span class="dots"><i></i><i></i><i></i></span>');
    await sleep(350 + Math.random() * 250);
    let r; try { r = await ask(txt); } catch (_) { r = { html:'Sorry, something went wrong. Please try again.' }; }
    typing.innerHTML = r.html;
    if (r.actions) { const row = document.createElement('div'); row.className = 'msg__acts'; r.actions.forEach(([l, a]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.onclick = () => act(a); row.appendChild(b); }); typing.appendChild(row); }
    setChips(r.chips); log.scrollTop = log.scrollHeight;
  };
  $('#chatForm').addEventListener('submit', e => { e.preventDefault(); const v = input.value; input.value = ''; send(v); });
  $('#chatChips').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) send(b.dataset.q); });
  const toggle = open => { chat.hidden = !open; $('#chatFab').setAttribute('aria-expanded', open); if (open) { if (!log.children.length) { add('bot', 'Hi! I can answer questions about our food, prices, combos and restaurant, or suggest a meal for your budget.'); setChips(['Suggest a meal under 300', 'Show combos', 'Veg options', 'Opening hours']); } setTimeout(() => input.focus({ preventScroll:true }), 50); } };
  $('#chatFab').onclick = () => toggle(chat.hidden);
  $('#chatClose').onclick = () => { toggle(false); $('#chatFab').focus(); };
  chat.addEventListener('keydown', e => { if (e.key === 'Escape') { toggle(false); $('#chatFab').focus(); } });
  if (!hasWa) $('#waFab').addEventListener('click', () => toast('WhatsApp is not set up yet. Please use the contact form.'));
}

initFinder(); initChat();
})();
