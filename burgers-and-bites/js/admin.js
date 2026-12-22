/* BURGERS & BITES: admin dashboard
   DEMO ONLY: the login below runs in the browser, so it only hides the screen. A real admin area needs server-side
   authentication and a database (see README-INTEGRATIONS.md). Data comes from the same Store the shop uses. */
(() => {
'use strict';
const BB = window.BB; if (!BB || !BB.Store) return;
const { $, $$, money, esc, Store, fmtDate, CONFIG:cfg } = BB;

const isAdmin = () => { try { return sessionStorage.getItem('bb-admin') === '1'; } catch (_) { return false; } };
const setAdmin = v => { try { v ? sessionStorage.setItem('bb-admin', '1') : sessionStorage.removeItem('bb-admin'); } catch (_) {} };
const orders = () => Store.get('orders', []);
const live = o => o.status !== 'cancelled';
const day = t => { const d = new Date(t); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
let tab = 'overview', filter = 'all', query = '';

function loginPanel() {
  const a = cfg.admin || {};
  const body = BB.openPanel('Admin login', `
    <form class="form" id="admForm" novalidate>
      <p>Restaurant staff only.</p>
      <label class="fld"><span>Admin email</span><input name="email" type="email" autocomplete="username" required></label>
      <label class="fld"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
      <p class="fld__err" id="admErr" role="alert" hidden></p>
      <button class="btn btn--solid" type="submit">Open dashboard</button>
    </form>
    <div class="demo-note"><b>Demo login for your mentor</b><br>Email: <span class="mono">${esc(a.demoEmail)}</span><br>Password: <span class="mono">${esc(a.demoPassword)}</span><br>This is a browser-only demo. A real deployment needs server-side login, so these would not be shown.</div>`);
  const f = $('#admForm');
  f.addEventListener('submit', e => {
    e.preventDefault(); BB.clearErrs(f);
    if (f.email.value.trim().toLowerCase() === a.demoEmail && f.password.value === a.demoPassword) { setAdmin(true); dash(); }
    else { const er = $('#admErr'); er.textContent = 'Incorrect admin email or password.'; er.hidden = false; }
  });
}

/* ------------------------------------------------------------------ stats */
function stats() {
  const os = orders(), ok = os.filter(live);
  const revenue = ok.reduce((s, o) => s + o.bill.total, 0);
  const prod = {}, cat = {};
  ok.forEach(o => o.items.forEach(i => { const p = prod[i.name] || (prod[i.name] = { name:i.name, qty:0, rev:0 }); p.qty += i.qty; p.rev += i.qty * i.price; const c = cat[i.cat] || (cat[i.cat] = 0); cat[i.cat] = c + i.qty * i.price; }));
  const days = []; for (let k = 13; k >= 0; k--) { const d = new Date(); d.setDate(d.getDate() - k); days.push({ d, key:day(d), rev:0, n:0 }); }
  ok.forEach(o => { const x = days.find(y => y.key === day(o.createdAt)); if (x) { x.rev += o.bill.total; x.n++; } });
  const rs = Store.get('reviews', []);
  return { os, ok, revenue, aov: ok.length ? revenue / ok.length : 0, prod:Object.values(prod).sort((a, b) => b.qty - a.qty), cat, days,
    pending: os.filter(o => ['placed', 'confirmed', 'preparing', 'dispatch'].includes(o.status)).length, customers:customers(), rating: rs.length ? rs.reduce((s, r) => s + r.rating, 0) / rs.length : 0, reviews:rs.length };
}
function customers() {
  const m = {};
  Store.get('users', []).forEach(u => { const p = BB.normPhone(u.phone); m[p] = { name:u.name, phone:p, email:u.email, registered:true, orders:0, spent:0, last:0 }; });
  orders().forEach(o => { const p = BB.normPhone(o.customer.phone), c = m[p] || (m[p] = { name:o.customer.name, phone:p, email:o.customer.email, registered:false, orders:0, spent:0, last:0 });
    c.orders++; if (live(o)) c.spent += o.bill.total; c.last = Math.max(c.last, o.createdAt); });
  return Object.values(m).sort((a, b) => b.spent - a.spent);
}

/* ----------------------------------------------------------------- charts */
function barChart(days) {
  const W = 640, H = 200, pad = 28, max = Math.max(1, ...days.map(d => d.rev)), bw = (W - pad * 2) / days.length;
  const ticks = [0, .5, 1].map(f => { const y = H - pad - f * (H - pad * 2); return `<line x1="${pad}" x2="${W - pad}" y1="${y}" y2="${y}" class="gl"/><text x="${pad - 6}" y="${y + 4}" text-anchor="end">${f ? money(Math.round(max * f / 100) * 100) : '0'}</text>`; }).join('');
  const bars = days.map((d, i) => { const h = d.rev / max * (H - pad * 2), x = pad + i * bw + bw * .18; return `<g><rect x="${x}" y="${H - pad - h}" width="${bw * .64}" height="${Math.max(h, d.rev ? 2 : 0)}" rx="3"><title>${d.d.toLocaleDateString('en-IN', { day:'numeric', month:'short' })}: ${money(d.rev)} from ${d.n} order${d.n === 1 ? '' : 's'}</title></rect>${i % 2 === 0 || days.length < 8 ? `<text x="${x + bw * .32}" y="${H - 8}" text-anchor="middle">${d.d.getDate()}</text>` : ''}</g>`; }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Revenue per day for the last 14 days">${ticks}${bars}</svg>`;
}
const hbars = (rows, fmt) => { const max = Math.max(1, ...rows.map(r => r[1])); return `<ul class="hb">${rows.map(([n, v]) => `<li><span>${esc(n)}</span><i><u style="width:${v / max * 100}%"></u></i><b>${fmt(v)}</b></li>`).join('')}</ul>`; };

/* ------------------------------------------------------------------ views */
const STATUS_ALL = ['placed', 'confirmed', 'preparing', 'dispatch', 'done', 'cancelled'];
const sLabel = (s, mode) => s === 'cancelled' ? 'Cancelled' : BB.STEPS[mode].find(x => x[0] === s)[1];
function vOverview(s) {
  const kpi = (l, v, sub) => `<div class="kpi"><small>${l}</small><b>${v}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
  const st = {}; s.os.forEach(o => st[o.status] = (st[o.status] || 0) + 1);
  return `<div class="kpis">${kpi('Total orders', s.os.length, s.pending + ' in progress')}${kpi('Total sales', money(Math.round(s.revenue)), 'excluding cancelled orders')}${kpi('Average order', money(Math.round(s.aov)))}${kpi('Customers', s.customers.length, Store.get('users', []).length + ' registered')}${kpi('Rating', s.reviews ? s.rating.toFixed(1) + ' / 5' : 'n/a', s.reviews + ' review' + (s.reviews === 1 ? '' : 's'))}</div>
  ${s.os.length ? `<div class="adm__grid">
    <section class="card"><h3>Sales, last 14 days</h3>${barChart(s.days)}</section>
    <section class="card"><h3>Sales by category</h3>${hbars(Object.entries(s.cat).sort((a, b) => b[1] - a[1]), money)}</section>
    <section class="card"><h3>Best-selling products</h3>${hbars(s.prod.slice(0, 8).map(p => [p.name, p.qty]), v => v + ' sold')}</section>
    <section class="card"><h3>Orders by status</h3>${hbars(STATUS_ALL.filter(k => st[k]).map(k => [{ placed:'Placed', confirmed:'Confirmed', preparing:'Preparing', dispatch:'Out / ready', done:'Completed', cancelled:'Cancelled' }[k], st[k]]), v => v)}</section>
  </div>` : '<div class="empty"><p>No orders yet. Place a test order on the site, or load sample data from the Data tab to see the charts.</p></div>'}`;
}
function vOrders() {
  let os = [...orders()].sort((a, b) => b.createdAt - a.createdAt);
  if (filter !== 'all') os = os.filter(o => o.status === filter);
  if (query) os = os.filter(o => (o.id + o.customer.name + o.customer.phone).toLowerCase().includes(query));
  return `<div class="adm__bar"><input id="aq" type="search" placeholder="Search order ID, name or phone" aria-label="Search orders" value="${esc(query)}">
    <select id="af" aria-label="Filter by status"><option value="all">All statuses</option>${STATUS_ALL.map(k => `<option value="${k}" ${filter === k ? 'selected' : ''}>${{ placed:'Placed', confirmed:'Confirmed', preparing:'Preparing', dispatch:'Out for delivery / ready', done:'Completed', cancelled:'Cancelled' }[k]}</option>`).join('')}</select>
    <button class="btn btn--ghost btn--sm" id="aCsv">Export CSV</button></div>
  ${os.length ? `<div class="tbl"><table><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th></tr></thead><tbody>${os.map(o => `<tr>
    <td><span class="mono">${o.id}</span><small>${fmtDate(o.createdAt)} · ${o.mode}</small></td>
    <td>${esc(o.customer.name)}<small>${esc(o.customer.phone)}</small></td>
    <td>${o.items.map(i => `${i.qty} x ${esc(i.name)}`).join(', ')}${o.notes ? `<small>Note: ${esc(o.notes)}</small>` : ''}${o.customer.address ? `<small>${esc(o.customer.address.line)}, ${esc(o.customer.address.area)} ${esc(o.customer.address.pin)}</small>` : ''}</td>
    <td><b>${money(o.bill.total)}</b>${o.coupon ? `<small>${esc(o.coupon)}</small>` : ''}</td>
    <td><select data-st="${o.id}" aria-label="Status of ${o.id}">${STATUS_ALL.map(k => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${sLabel(k, o.mode)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`
    : '<div class="empty"><p>No orders match.</p></div>'}`;
}
function vCustomers() {
  const cs = customers();
  return cs.length ? `<div class="tbl"><table><thead><tr><th>Customer</th><th>Contact</th><th>Orders</th><th>Spent</th><th>Last order</th></tr></thead><tbody>${cs.map(c => `<tr><td>${esc(c.name)}${c.registered ? '<small>Registered</small>' : '<small>Guest</small>'}</td><td>${esc(c.phone)}<small>${esc(c.email)}</small></td><td>${c.orders}</td><td>${money(c.spent)}</td><td>${c.last ? fmtDate(c.last) : 'None yet'}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="empty"><p>No customers yet. Customers appear when they register or place an order.</p></div>';
}
function vFeedback() {
  const rs = Store.get('reviews', []).sort((a, b) => b.t - a.t), ms = Store.get('messages', []).sort((a, b) => b.t - a.t), subs = Store.get('subs', []);
  const st = n => '★'.repeat(n) + '☆'.repeat(5 - n);
  return `<h3 class="adm__h">Reviews (${rs.length})</h3>${rs.length ? `<ul class="flist">${rs.map(r => `<li><div><span class="star">${st(r.rating)}</span> <b>${esc(r.name)}</b>${r.demo ? ' <span class="ph-tag">Sample</span>' : ''}<small>${fmtDate(r.t)}</small><p>${esc(r.text)}</p></div><button class="btn btn--ghost btn--sm" data-delrev="${r.id}">Delete</button></li>`).join('')}</ul>` : '<div class="empty"><p>No reviews yet.</p></div>'}
  <h3 class="adm__h">Contact messages (${ms.length})</h3>${ms.length ? `<ul class="flist">${ms.map(m => `<li class="${m.read ? '' : 'is-new'}"><div><b>${esc(m.name)}</b> ${m.read ? '' : '<span class="badge badge--live">New</span>'}<small>${esc(m.email)}${m.phone ? ' · ' + esc(m.phone) : ''} · ${fmtDate(m.t)}</small><p>${esc(m.message)}</p></div><div class="flist__b">${m.read ? '' : `<button class="btn btn--ghost btn--sm" data-readmsg="${m.id}">Mark read</button>`}<button class="btn btn--ghost btn--sm" data-delmsg="${m.id}">Delete</button></div></li>`).join('')}</ul>` : '<div class="empty"><p>No messages yet.</p></div>'}
  <h3 class="adm__h">Newsletter subscribers (${subs.length})</h3>${subs.length ? `<p class="subs">${subs.map(s => esc(s.email)).join(', ')}</p><button class="btn btn--ghost btn--sm" id="subCsv">Export emails</button>` : '<div class="empty"><p>No subscribers yet.</p></div>'}`;
}
function vData() {
  return `<div class="card"><h3>Sample data</h3><p>Fill the dashboard with clearly marked sample orders and reviews, so charts have something to show. Sample reviews carry a "Sample" tag. Remove them before the site is public.</p><button class="btn btn--solid btn--sm" id="aSample">Load sample data</button></div>
  <div class="card"><h3>Back up</h3><p>Download everything stored in this browser (orders, customers, reviews, messages).</p><button class="btn btn--ghost btn--sm" id="aJson">Download JSON</button></div>
  <div class="card"><h3>Erase</h3><p>Delete all orders, accounts, reviews, messages and subscribers from this browser. This cannot be undone.</p><button class="btn btn--ghost btn--sm" id="aClear">Erase all data</button></div>
  <div class="demo-note"><b>Storage note:</b> data lives in this browser only. For a live restaurant, connect the Store in <span class="mono">js/app.js</span> to a database (see README-INTEGRATIONS.md).</div>`;
}

function dash() {
  if (!isAdmin()) return loginPanel();
  const s = stats(), tabs = [['overview', 'Overview'], ['orders', 'Orders (' + s.os.length + ')'], ['customers', 'Customers'], ['feedback', 'Feedback'], ['data', 'Data']];
  const unread = Store.get('messages', []).filter(m => !m.read).length;
  const view = { overview:() => vOverview(s), orders:vOrders, customers:vCustomers, feedback:vFeedback, data:vData }[tab]();
  const body = BB.openPanel('Admin dashboard', `<div class="adm"><nav class="seg seg--tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" class="${tab === k ? 'is-on' : ''}" data-at="${k}">${l}${k === 'feedback' && unread ? ` <span class="dot">${unread}</span>` : ''}</button>`).join('')}<button class="btn btn--ghost btn--sm adm__out" id="aOut">Log out</button></nav><div class="adm__view">${view}</div></div>`, { wide:true });
  const scroll = body.scrollTop;
  body.onclick = e => {
    const t = e.target.closest('[data-at]'); if (t) { tab = t.dataset.at; return dash(); }
    if (e.target.closest('#aOut')) { setAdmin(false); BB.closePanel(); BB.toast('Admin logged out'); return; }
    let d;
    if ((d = e.target.closest('[data-delrev]'))) { Store.set('reviews', Store.get('reviews', []).filter(r => r.id !== d.dataset.delrev)); dash(); document.dispatchEvent(new StorageEvent('storage', { key:'bb-reviews' })); }
    if ((d = e.target.closest('[data-delmsg]'))) { Store.set('messages', Store.get('messages', []).filter(m => m.id !== d.dataset.delmsg)); dash(); }
    if ((d = e.target.closest('[data-readmsg]'))) { Store.set('messages', Store.get('messages', []).map(m => m.id === d.dataset.readmsg ? { ...m, read:true } : m)); dash(); }
    if (e.target.closest('#aCsv')) csv();
    if (e.target.closest('#subCsv')) download('subscribers.csv', 'email,subscribed\n' + Store.get('subs', []).map(x => x.email + ',' + new Date(x.t).toISOString()).join('\n'), 'text/csv');
    if (e.target.closest('#aSample')) sample();
    if (e.target.closest('#aJson')) download('burgers-and-bites-data.json', JSON.stringify(Object.fromEntries(['users', 'orders', 'reviews', 'messages', 'subs'].map(k => [k, Store.get(k, [])]).map(([k, v]) => [k, k === 'users' ? v.map(({ salt, hash, ...u }) => u) : v])), null, 2), 'application/json');
    if (e.target.closest('#aClear') && confirm('Erase all orders, accounts, reviews, messages and subscribers from this browser?')) { ['users', 'orders', 'reviews', 'messages', 'subs', 'session', 'lastCustomer'].forEach(k => Store.set(k, k === 'session' ? null : k === 'lastCustomer' ? {} : [])); BB.toast('All data erased'); dash(); }
  };
  body.onchange = e => {
    const sel = e.target.closest('[data-st]');
    if (sel) { const os = orders(), o = os.find(x => x.id === sel.dataset.st); if (o) { o.status = sel.value; o.history = o.history.filter(h => h.s !== sel.value); o.history.push({ s:sel.value, t:Date.now() }); Store.set('orders', os); BB.toast(`${o.id}: ${sLabel(o.status, o.mode)}`); } }
    if (e.target.id === 'af') { filter = e.target.value; dash(); }
  };
  const q = $('#aq'); if (q) q.oninput = () => { query = q.value.trim().toLowerCase(); const pos = q.selectionStart; dash(); const n = $('#aq'); n.focus(); n.setSelectionRange(pos, pos); };
  body.scrollTop = scroll;
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
const csvCell = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };   // also blocks spreadsheet formula injection
function csv() {
  const rows = [['Order ID', 'Date', 'Customer', 'Phone', 'Email', 'Type', 'Items', 'Subtotal', 'Discount', 'GST', 'Delivery', 'Total', 'Coupon', 'Status']]
    .concat(orders().map(o => [o.id, new Date(o.createdAt).toISOString(), o.customer.name, o.customer.phone, o.customer.email, o.mode, o.items.map(i => `${i.qty} x ${i.name}`).join('; '), o.bill.sub, o.bill.discount, o.bill.gst, o.bill.delivery, o.bill.total, o.coupon || '', o.status]));
  download('orders.csv', rows.map(r => r.map(csvCell).join(',')).join('\n'), 'text/csv');
}
function sample() {
  const os = orders(), rs = Store.get('reviews', []), rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)];
  const pool = BB.ALL, combos = BB.COMBOS;
  for (let n = 0; n < 48; n++) {
    const t = Date.now() - rnd(14 * 86400000) - rnd(86400000) * .3, items = [];
    const k = 1 + rnd(3); for (let i = 0; i < k; i++) { const it = Math.random() < .2 ? pick(combos) : pick([...BB.BURGERS, ...BB.BURGERS, ...BB.FRIES, ...BB.COFFEE, ...BB.DRINKS]); const e = items.find(x => x.id === it.id); e ? e.qty++ : items.push({ id:it.id, name:it.name, qty:1 + rnd(2), price:it.price, cat:it.cat || 'Combos' }); }
    const sub = items.reduce((s, i) => s + i.qty * i.price, 0), gst = Math.round(sub * cfg.pricing.gstRate), mode = Math.random() < .7 ? 'delivery' : 'pickup', del = mode === 'delivery' && sub < cfg.pricing.freeDeliveryOver ? cfg.pricing.deliveryFee : 0;
    const age = Date.now() - t, status = age > 3600000 * 3 ? (Math.random() < .06 ? 'cancelled' : 'done') : pick(['placed', 'confirmed', 'preparing', 'dispatch']);
    const c = 1 + rnd(14);
    os.push({ id:`BB-2612${String(n % 28 + 1).padStart(2, '0')}-S${String(n + 1).padStart(3, '0')}`, createdAt:t, status, history:[{ s:'placed', t }], mode, payment:'cod', userId:null, deviceId:'sample', demo:true,
      items, customer:{ name:`Sample Customer ${String(c).padStart(2, '0')}`, phone:'90000000' + String(c).padStart(2, '0'), email:`sample${c}@example.com`, address:mode === 'delivery' ? { line:'Sample address', area:'Sample area', pin:'492001' } : null }, notes:'', coupon:null, bill:{ sub, discount:0, gst, delivery:del, total:sub + gst + del } });
  }
  const T = ['Loved the paneer crunch, really crispy.', 'Fries were hot and the cold coffee was great.', 'Good portions and quick service.', 'The Signature Stack is worth it.', 'Tasty burgers, a little spicy for me but delicious.'];
  T.forEach((x, i) => rs.push({ id:'r-sample' + i, name:'Sample Reviewer ' + (i + 1), text:x, rating:[5, 4, 5, 4, 5][i], t:Date.now() - i * 86400000, userId:null, demo:true }));
  Store.set('orders', os); Store.set('reviews', rs); BB.toast('Sample data loaded'); tab = 'overview'; dash();
}

BB.OPEN.admin = () => { dash(); };
addEventListener('storage', e => { if (BB.panelOpen() && isAdmin() && $('#panelTitle').textContent === 'Admin dashboard' && ['bb-orders', 'bb-reviews', 'bb-messages'].includes(e.key)) dash(); });
if (location.hash === '#admin') dash();
})();
