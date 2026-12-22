/* BURGERS & BITES: store features
   Accounts, coupons, checkout, orders, tracking, wishlist, search, reviews, contact, newsletter, policies.
   DATA: everything is saved in this browser (localStorage) through the Store object below.
   To go live, replace Store.get/Store.set with calls to a real backend (see README-INTEGRATIONS.md). */
(() => {
'use strict';
const BB = window.BB; if (!BB) return;
const { $, $$, money, toast } = BB;
const cfg = BB.CONFIG, B = cfg.business, P = cfg.pricing;

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const fmtDate = t => new Date(t).toLocaleString('en-IN', { day:'numeric', month:'short', hour:'numeric', minute:'2-digit' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PHTAG = () => B.placeholder ? ' <span class="ph-tag">Placeholder</span>' : '';

/* ------------------------------------------------------------------ STORE */
const Store = {
  get(k, d) { try { const v = localStorage.getItem('bb-' + k); return v ? JSON.parse(v) : d; } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem('bb-' + k, JSON.stringify(v)); return true; } catch (_) { return false; } },
};
Object.assign(BB, { Store, esc, fmtDate });

/* ------------------------------------------------------------- VALIDATION */
const normPhone = s => String(s || '').replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '');
const V = {
  email: s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s || ''),
  phone: s => /^[6-9]\d{9}$/.test(normPhone(s)),
  pin:   s => /^[1-9]\d{5}$/.test(s || ''),
  name:  s => /^[\p{L}][\p{L} .'-]{1,59}$/u.test((s || '').trim()),
  pw:    s => (s || '').length >= 8 && /\d/.test(s) && /[A-Za-z]/.test(s),
};
async function hashPw(pw, salt) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pw));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (_) { let h = 5381; for (const c of salt + pw) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return 'x' + h; }
}
const rid = () => Math.random().toString(36).slice(2, 10);
Object.assign(BB, { V, normPhone, hashPw });

/* ------------------------------------------------------------ PANEL (modal) */
let panelEl, lastFocus, closeHook;
function ensurePanel() {
  if (panelEl) return;
  panelEl = document.createElement('div');
  panelEl.className = 'panel'; panelEl.hidden = true;
  panelEl.setAttribute('role', 'dialog'); panelEl.setAttribute('aria-modal', 'true'); panelEl.setAttribute('aria-labelledby', 'panelTitle');
  panelEl.innerHTML = '<div class="panel__scrim" data-close></div><div class="panel__box"><header class="panel__head"><h2 id="panelTitle"></h2><button class="round" data-close aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header><div class="panel__body" id="panelBody"></div></div>';
  document.body.appendChild(panelEl);
  panelEl.addEventListener('click', e => { if (e.target.closest('[data-close]')) closePanel(); });
  panelEl.addEventListener('input', e => { const i = e.target; if (i.getAttribute && i.getAttribute('aria-invalid')) { i.removeAttribute('aria-invalid'); const m = i.parentElement.querySelector('small.fld__err'); m && m.remove(); } });
  document.addEventListener('keydown', e => {
    if (panelEl.hidden) return;
    if (e.key === 'Escape') { e.stopPropagation(); closePanel(); }
    if (e.key === 'Tab') {
      const f = $$('button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),select,textarea,[tabindex="0"]', panelEl).filter(x => x.offsetParent !== null);
      if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  });
}
function openPanel(title, html, opt = {}) {
  ensurePanel();
  if (panelEl.hidden) lastFocus = document.activeElement;
  closeHook && closeHook(); closeHook = opt.onClose || null;
  $('#panelTitle').textContent = title;
  $('#panelBody').innerHTML = html;
  panelEl.className = 'panel' + (opt.wide ? ' panel--wide' : '');
  panelEl.hidden = false; document.body.classList.add('lock');
  $('#panelBody').scrollTop = 0;
  requestAnimationFrame(() => panelEl.classList.add('on'));
  setTimeout(() => { const f = $('[autofocus],input:not([type=hidden]),textarea', panelEl) || $('.round', panelEl); f && f.focus({ preventScroll:true }); }, 60);
  return $('#panelBody');
}
function closePanel() {
  if (!panelEl || panelEl.hidden) return;
  closeHook && closeHook(); closeHook = null;
  panelEl.classList.remove('on'); panelEl.hidden = true; document.body.classList.remove('lock');
  if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll:true });
}
const panelOpen = () => panelEl && !panelEl.hidden;
Object.assign(BB, { openPanel, closePanel, panelOpen });

const fieldErr = (form, name, msg) => {
  const inp = form.elements[name]; if (!inp) return;
  inp.setAttribute('aria-invalid', 'true');
  let e = inp.parentElement.querySelector('.fld__err'); if (!e) { e = document.createElement('small'); e.className = 'fld__err'; inp.parentElement.appendChild(e); }
  e.textContent = msg;
};
const clearErrs = form => { $$('[aria-invalid]', form).forEach(i => i.removeAttribute('aria-invalid')); $$('small.fld__err', form).forEach(e => e.remove()); };
const spinner = '<span class="spin" aria-hidden="true"></span>';
Object.assign(BB, { fieldErr, clearErrs });

/* -------------------------------------------------------------- BUSINESS INFO */
function inHours() {
  const h = B.hours, now = new Date(new Date().toLocaleString('en-US', { timeZone:'Asia/Kolkata' }));
  const m = now.getHours() * 60 + now.getMinutes(), t = s => { const [a, b] = s.split(':'); return +a * 60 + +b; };
  const o = t(h.open), c = t(h.close);
  return o < c ? m >= o && m < c : m >= o || m < c;
}
const t12 = s => { const [h, m] = s.split(':'); const n = +h; return `${n % 12 || 12}:${m} ${n < 12 ? 'AM' : 'PM'}`; };
function renderInfo() {
  const addr = B.address.map(esc).join('<br>') + PHTAG();
  const hours = `${esc(B.hours.days)}, ${t12(B.hours.open)} to ${t12(B.hours.close)}` + PHTAG();
  const ph = `<a href="tel:${esc(B.phone.replace(/[^+\d]/g, ''))}">${esc(B.phone)}</a>` + PHTAG();
  const em = `<a href="mailto:${esc(B.email)}">${esc(B.email)}</a>` + PHTAG();
  const soc = `<a href="${esc(B.instagram)}" target="_blank" rel="noopener">Instagram</a><a href="${esc(B.facebook)}" target="_blank" rel="noopener">Facebook</a>` + PHTAG();
  $('#infoAddr').innerHTML = addr; $('#infoHours').innerHTML = hours; $('#infoPhone').innerHTML = ph; $('#infoEmail').innerHTML = em; $('#infoSocial').innerHTML = soc;
  $('#footAddr').innerHTML = addr; $('#footHours').innerHTML = hours; $('#footPhone').innerHTML = ph; $('#footEmail').innerHTML = em; $('#footSocial').innerHTML = soc;
  if (!B.placeholder) $$('[data-ph]').forEach(e => e.remove());
  const upd = () => { const o = inHours(); const el = $('#openNow'); el.textContent = o ? 'Open now' : 'Closed now'; el.className = 'open ' + (o ? 'open--y' : 'open--n'); };
  upd(); setInterval(upd, 60000);
  const q = encodeURIComponent(B.mapQuery);
  $('#dirBtn').href = `https://www.google.com/maps/search/?api=1&query=${q}`;
  $('#mapLoad').onclick = () => {
    $('#mapBox').innerHTML = `<iframe title="Map of ${esc(B.mapQuery)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${q}&output=embed"></iframe><p class="map__note">Map not showing? Use "Open in Google Maps".</p>`;
  };
  const wa = $('#waBtn');
  if (/^\d{10,15}$/.test(cfg.whatsapp)) { wa.href = `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent('Hi Burgers & Bites, I have a question.')}`; wa.target = '_blank'; wa.rel = 'noopener'; }
  else wa.addEventListener('click', () => toast('WhatsApp is not set up yet. Please use this form.'));
}

/* ------------------------------------------------------------------ COUPONS + BILL */
const COUPONS = {
  WELCOME10: { label:'10% off your first order (up to ₹150, minimum ₹299)',
    check: c => c.sub < 299 ? 'WELCOME10 needs a subtotal of at least ₹299.' : c.prior ? 'WELCOME10 is only for a first order.' : { d: Math.min(150, Math.round(c.sub * .10)) } },
  STUDENT15: { label:'15% off every Tuesday for students (show a valid college ID)',
    check: c => c.day !== 2 ? 'STUDENT15 works on Tuesdays only.' : { d: Math.round(c.sub * .15) } },
  FRIES1: { label:'Free fries with any burger (opening week)',
    check: c => { const f = c.lines.filter(l => l.item.cat === 'Fries'); return (!c.lines.some(l => l.item.cat === 'Burgers') || !f.length) ? 'Add a burger and a portion of fries to use FRIES1.' : { d: Math.min(...f.map(l => l.item.price)) }; } },
  BREWSUN: { label:'Free cold coffee with any Duo Feast, on Sundays',
    check: c => { if (c.day !== 0) return 'BREWSUN works on Sundays only.'; const co = c.lines.filter(l => l.item.cat === 'Cold coffee');
      return (!c.lines.some(l => l.item.id === 'k-duo') || !co.length) ? 'Add a Duo Feast and a cold coffee to use BREWSUN.' : { d: Math.min(...co.map(l => l.item.price)) }; } },
};
let coupon = Store.get('coupon', '');
const priorOrders = () => { const u = currentUser(); const os = Store.get('orders', []); return os.some(o => (u && o.userId === u.id) || o.deviceId === deviceId()); };
function deviceId() { let d = Store.get('device', null); if (!d) { d = rid(); Store.set('device', d); } return d; }
function cartLines() { const c = BB.getCart(); return Object.keys(c).map(id => ({ id, qty:c[id], item:BB.lookup(id) })).filter(l => l.item); }
function bill(mode = 'delivery', code = coupon) {
  const lines = cartLines(), sub = lines.reduce((s, l) => s + l.item.price * l.qty, 0);
  let discount = 0, msg = '', ok = false;
  if (code) {
    const def = COUPONS[code];
    if (!def) msg = `"${code}" is not a valid coupon.`;
    else if (!sub) msg = 'Add items to your cart first.';
    else { const r = def.check({ sub, lines, day:new Date().getDay(), prior:priorOrders() }); if (typeof r === 'string') msg = r; else { discount = Math.min(r.d, sub); ok = true; msg = `${code} applied: ${def.label}`; } }
  }
  const taxable = Math.max(0, sub - discount), gst = Math.round(taxable * P.gstRate);
  const delivery = mode === 'delivery' && taxable > 0 && taxable < P.freeDeliveryOver ? P.deliveryFee : 0;
  return { lines, sub, discount, gst, delivery, total: taxable + gst + delivery, couponOk: ok, couponMsg: msg, code: ok ? code : null };
}
const billRows = (b, extra = true) => `
  <div><dt>Subtotal</dt><dd>${money(b.sub)}</dd></div>
  ${b.discount ? `<div class="bill__disc"><dt>Discount (${esc(b.code)})</dt><dd>−${money(b.discount)}</dd></div>` : ''}
  <div><dt>GST (${Math.round(P.gstRate * 100)}%)</dt><dd>${money(b.gst)}</dd></div>
  ${extra ? `<div><dt>Delivery</dt><dd>${b.delivery ? money(b.delivery) : 'Free'}</dd></div>` : ''}`;
Object.assign(BB, { bill, COUPONS });

function renderBill() {
  const b = bill('pickup');
  $('#cartBill').innerHTML = billRows(b, false);
  $('#cartTotal').textContent = money(b.total);
  const m = $('#couponMsg');
  m.hidden = !coupon; m.textContent = coupon ? b.couponMsg : ''; m.className = 'coupon__msg ' + (b.couponOk ? 'ok' : 'bad');
  $('#couponIn').value = coupon;
}
function initCoupon() {
  $('#couponForm').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#couponIn').value.trim().toUpperCase();
    if (v && !/^[A-Z0-9]{3,20}$/.test(v)) { coupon = v; Store.set('coupon', coupon); renderBill(); return; }
    coupon = v; Store.set('coupon', coupon); renderBill();
  });
  document.addEventListener('bb:cart', renderBill); renderBill();
  // clicking a code on the Offers section also applies it
  document.addEventListener('click', e => { const b = e.target.closest('[data-code]'); if (b && COUPONS[b.dataset.code]) { coupon = b.dataset.code; Store.set('coupon', coupon); renderBill(); } });
}

/* ----------------------------------------------------------------------- AUTH */
const currentUser = () => { const id = Store.get('session', null); return id ? Store.get('users', []).find(u => u.id === id) || null : null; };
Object.assign(BB, { currentUser });
function syncAccountBtn() {
  const u = currentUser(), b = $('#accountOpen');
  b.classList.toggle('is-in', !!u); b.setAttribute('aria-label', u ? `Your account, ${u.name}` : 'Log in or open your account');
}
function authPanel(tab = 'login', after) {
  const body = openPanel(tab === 'login' ? 'Log in' : 'Create your account', `
    <div class="seg seg--tabs" role="tablist"><button type="button" role="tab" class="${tab === 'login' ? 'is-on' : ''}" data-t="login">Log in</button><button type="button" role="tab" class="${tab === 'register' ? 'is-on' : ''}" data-t="register">Register</button></div>
    ${tab === 'login' ? `
    <form class="form" id="loginForm" novalidate>
      <label class="fld"><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
      <label class="fld"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
      <p class="fld__err" id="authErr" role="alert" hidden></p>
      <button class="btn btn--solid" type="submit">Log in</button>
      <p class="form__alt">New here? <a href="#" data-t="register">Create an account</a></p>
    </form>` : `
    <form class="form" id="regForm" novalidate>
      <label class="fld"><span>Full name</span><input name="name" autocomplete="name" maxlength="60" required></label>
      <label class="fld"><span>Email</span><input name="email" type="email" autocomplete="email" maxlength="100" required></label>
      <label class="fld"><span>Mobile number</span><input name="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="14" placeholder="10-digit number" required></label>
      <label class="fld"><span>Password</span><input name="password" type="password" autocomplete="new-password" required><small class="hint">At least 8 characters, with a letter and a number.</small></label>
      <label class="fld"><span>Confirm password</span><input name="confirm" type="password" autocomplete="new-password" required></label>
      <p class="fld__err" id="authErr" role="alert" hidden></p>
      <button class="btn btn--solid" type="submit">Create account</button>
      <p class="form__alt">Already registered? <a href="#" data-t="login">Log in</a></p>
    </form>`}
    <p class="demo-note">Demo storage: accounts are kept in this browser only. A live site needs a server-side login service.</p>`);
  body.addEventListener('click', e => { const t = e.target.closest('[data-t]'); if (t) { e.preventDefault(); authPanel(t.dataset.t, after); } });
  const authErr = m => { const x = $('#authErr'); x.textContent = m; x.hidden = !m; };
  const finish = u => { Store.set('session', u.id); syncAccountBtn(); toast(`Welcome, ${u.name.split(' ')[0]}`); closePanel(); if (after) after(); };
  const login = $('#loginForm'), reg = $('#regForm');
  if (login) login.addEventListener('submit', async e => {
    e.preventDefault(); clearErrs(login); authErr('');
    const em = login.email.value.trim().toLowerCase(), pw = login.password.value;
    if (!V.email(em)) return fieldErr(login, 'email', 'Enter a valid email address.');
    if (!pw) return fieldErr(login, 'password', 'Enter your password.');
    const btn = $('button[type=submit]', login); btn.disabled = true; btn.innerHTML = spinner + 'Logging in';
    await sleep(400);
    const u = Store.get('users', []).find(x => x.email === em);
    if (u && (await hashPw(pw, u.salt)) === u.hash) finish(u);
    else { btn.disabled = false; btn.textContent = 'Log in'; authErr('Incorrect email or password.'); }
  });
  if (reg) reg.addEventListener('submit', async e => {
    e.preventDefault(); clearErrs(reg); authErr('');
    const f = reg.elements, name = f.name.value.trim(), em = f.email.value.trim().toLowerCase(), ph = normPhone(f.phone.value);
    let bad = false; const no = (n, m) => { fieldErr(reg, n, m); bad = true; };
    if (!V.name(name)) no('name', 'Enter your full name (letters only).');
    if (!V.email(em)) no('email', 'Enter a valid email address.');
    if (!V.phone(f.phone.value)) no('phone', 'Enter a valid 10-digit Indian mobile number.');
    if (!V.pw(f.password.value)) no('password', 'Use at least 8 characters with a letter and a number.');
    if (f.confirm.value !== f.password.value) no('confirm', 'Passwords do not match.');
    if (bad) return;
    const users = Store.get('users', []);
    if (users.some(u => u.email === em)) return fieldErr(reg, 'email', 'This email is already registered. Try logging in.');
    const btn = $('button[type=submit]', reg); btn.disabled = true; btn.innerHTML = spinner + 'Creating account';
    await sleep(400);
    const salt = rid(), u = { id:'u-' + rid(), name, email:em, phone:ph, salt, hash:await hashPw(f.password.value, salt), created:Date.now() };
    users.push(u);
    if (!Store.set('users', users)) { btn.disabled = false; btn.textContent = 'Create account'; return authErr('We could not save your account. Check that browser storage is allowed and try again.'); }
    finish(u);
  });
}
function logout() { Store.set('session', null); syncAccountBtn(); closePanel(); toast('You are logged out'); }

/* ------------------------------------------------------------------- ORDERS */
const STEPS = {
  delivery: [['placed', 'Order placed'], ['confirmed', 'Confirmed'], ['preparing', 'Being prepared'], ['dispatch', 'Out for delivery'], ['done', 'Delivered']],
  pickup:   [['placed', 'Order placed'], ['confirmed', 'Confirmed'], ['preparing', 'Being prepared'], ['dispatch', 'Ready for pickup'], ['done', 'Collected']],
};
const statusLabel = o => o.status === 'cancelled' ? 'Cancelled' : (STEPS[o.mode].find(s => s[0] === o.status) || [, o.status])[1];
Object.assign(BB, { STEPS, statusLabel });
const allOrders = () => Store.get('orders', []);
const userOrders = u => allOrders().filter(o => o.userId === u.id || o.customer.email === u.email || normPhone(o.customer.phone) === normPhone(u.phone)).sort((a, b) => b.createdAt - a.createdAt);
const newOrderId = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); const ids = new Set(allOrders().map(o => o.id)); let id; do { id = `BB-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`; } while (ids.has(id)); return id; };
const orderSummary = o => o.items.map(i => `${i.qty} x ${esc(i.name)}`).join(', ');

function checkoutPanel() {
  if (!BB.getCart || !Object.keys(BB.getCart()).length) return toast('Your cart is empty');
  const u = currentUser(), saved = Store.get('lastCustomer', {});
  const v = n => esc((u && ({ name:u.name, email:u.email, phone:u.phone })[n]) || saved[n] || '');
  const body = openPanel('Checkout', `
    <form class="co" id="coForm" novalidate>
      <div class="co__cols">
        <div class="co__left">
          ${u ? `<p class="co__who">Ordering as <b>${esc(u.name)}</b></p>` : `<p class="co__who">Ordering as a guest. <a href="#" id="coLogin">Log in or register</a> to save your order history.</p>`}
          <fieldset class="seg seg--wide" aria-label="Order type"><label><input type="radio" name="mode" value="delivery" checked><span>Delivery</span></label><label><input type="radio" name="mode" value="pickup"><span>Pickup</span></label></fieldset>
          <label class="fld"><span>Full name</span><input name="name" value="${v('name')}" maxlength="60" autocomplete="name" required></label>
          <div class="two"><label class="fld"><span>Mobile number</span><input name="phone" value="${v('phone')}" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" required></label>
          <label class="fld"><span>Email</span><input name="email" value="${v('email')}" type="email" maxlength="100" autocomplete="email" required></label></div>
          <div id="addrBox">
            <label class="fld"><span>Delivery address</span><input name="line" maxlength="120" autocomplete="address-line1" placeholder="House or flat, street" value="${esc(saved.line || '')}"></label>
            <div class="two"><label class="fld"><span>Area or landmark</span><input name="area" maxlength="80" autocomplete="address-line2" value="${esc(saved.area || '')}"></label>
            <label class="fld"><span>PIN code</span><input name="pin" inputmode="numeric" maxlength="6" autocomplete="postal-code" value="${esc(saved.pin || '')}"></label></div>
          </div>
          <label class="fld"><span>Notes for the kitchen (optional)</span><textarea name="notes" rows="2" maxlength="200"></textarea></label>
          <fieldset class="pay"><legend>Payment</legend>
            <label><input type="radio" name="pay" value="cod" checked><span><b>Pay on delivery or at the counter</b><small>Cash or UPI to the rider or at the counter.</small></span></label>
            <label class="is-off"><input type="radio" name="pay" value="online" disabled><span><b>Pay online (card, UPI)</b><small>Not active. Needs a payment gateway such as Razorpay or Stripe.</small></span></label>
          </fieldset>
        </div>
        <aside class="co__right" aria-label="Order summary">
          <h3>Your order</h3><ul class="co__items" id="coItems"></ul>
          <div class="coupon__row"><input id="coCoupon" placeholder="Coupon code" aria-label="Coupon code" autocapitalize="characters" maxlength="20" value="${esc(coupon)}"><button type="button" class="btn btn--ghost btn--sm" id="coApply">Apply</button></div>
          <p class="coupon__msg" id="coMsg" role="status" hidden></p>
          <dl class="bill" id="coBill"></dl>
          <div class="sum"><span>Total</span><strong id="coTotal"></strong></div>
          <p class="fld__err" id="coErr" role="alert" hidden></p>
          <button class="btn btn--solid" type="submit" id="coPlace">Place order</button>
          <small class="co__fine">By placing this order you agree to our <a href="#" data-open="terms">Terms</a>, <a href="#" data-open="privacy">Privacy Policy</a> and <a href="#" data-open="refund">Refund Policy</a>.</small>
        </aside>
      </div>
    </form>`);
  const f = $('#coForm'), mode = () => f.elements.mode.value;
  const paint = () => {
    const b = bill(mode()), isDel = mode() === 'delivery';
    $('#addrBox').hidden = !isDel;
    $('#coItems').innerHTML = b.lines.map(l => `<li><span>${l.qty} x ${esc(l.item.name)}</span><b>${money(l.item.price * l.qty)}</b></li>`).join('');
    $('#coBill').innerHTML = billRows(b, true); $('#coTotal').textContent = money(b.total);
    const m = $('#coMsg'); m.hidden = !coupon; m.textContent = coupon ? b.couponMsg : ''; m.className = 'coupon__msg ' + (b.couponOk ? 'ok' : 'bad');
  };
  paint();
  f.addEventListener('change', e => { if (e.target.name === 'mode') paint(); });
  $('#coApply').onclick = () => { coupon = $('#coCoupon').value.trim().toUpperCase(); Store.set('coupon', coupon); renderBill(); paint(); };
  const lg = $('#coLogin'); if (lg) lg.onclick = e => { e.preventDefault(); authPanel('login', checkoutPanel); };
  f.addEventListener('submit', async e => {
    e.preventDefault(); clearErrs(f); const err = $('#coErr'); err.hidden = true;
    const x = f.elements, isDel = mode() === 'delivery', phone = normPhone(x.phone.value);
    let bad = false; const no = (n, m) => { fieldErr(f, n, m); bad = true; };
    if (!V.name(x.name.value)) no('name', 'Enter your full name.');
    if (!V.phone(x.phone.value)) no('phone', 'Enter a valid 10-digit mobile number.');
    if (!V.email(x.email.value.trim())) no('email', 'Enter a valid email address.');
    if (isDel) {
      if (x.line.value.trim().length < 5) no('line', 'Enter your house or street address.');
      if (x.area.value.trim().length < 2) no('area', 'Enter an area or landmark.');
      if (!V.pin(x.pin.value.trim())) no('pin', 'Enter a valid 6-digit PIN code.');
    }
    if (bad) { const first = $('[aria-invalid]', f); first && first.focus(); return; }
    const b = bill(mode()); if (!b.lines.length) return;
    if (coupon && !b.couponOk) { err.textContent = 'Fix or remove the coupon before placing your order: ' + b.couponMsg; err.hidden = false; return; }
    if (P.minOrder && b.sub < P.minOrder) { err.textContent = `The minimum order is ${money(P.minOrder)}.`; err.hidden = false; return; }
    const btn = $('#coPlace'); btn.disabled = true; btn.innerHTML = spinner + 'Placing your order';
    await sleep(900);
    const now = Date.now(), usr = currentUser();
    const order = {
      id:newOrderId(), createdAt:now, status:'placed', history:[{ s:'placed', t:now }], mode:mode(), payment:'cod', userId:usr ? usr.id : null, deviceId:deviceId(),
      items:b.lines.map(l => ({ id:l.id, name:l.item.name, qty:l.qty, price:l.item.price, cat:l.item.cat || 'Combos' })),
      customer:{ name:x.name.value.trim(), phone, email:x.email.value.trim().toLowerCase(), address:isDel ? { line:x.line.value.trim(), area:x.area.value.trim(), pin:x.pin.value.trim() } : null },
      notes:x.notes.value.trim(), coupon:b.code, bill:{ sub:b.sub, discount:b.discount, gst:b.gst, delivery:b.delivery, total:b.total },
    };
    const orders = allOrders(); orders.push(order);
    if (!Store.set('orders', orders)) {
      btn.disabled = false; btn.textContent = 'Place order';
      err.textContent = 'We could not save your order. Your cart is safe. Check that browser storage is allowed, then try again.'; err.hidden = false; return;
    }
    Store.set('lastCustomer', { name:order.customer.name, phone, email:order.customer.email, ...(order.customer.address || {}) });
    BB.clearCart(); coupon = ''; Store.set('coupon', ''); renderBill();
    confirmPanel(order);
  });
}
function waLink(o) {
  if (!/^\d{10,15}$/.test(cfg.whatsapp)) return '';
  const t = `Hi Burgers & Bites, I placed order ${o.id}:\n` + o.items.map(i => `${i.qty} x ${i.name}`).join('\n') + `\nTotal: ${money(o.bill.total)}`;
  return `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(t)}`;
}
function confirmPanel(o) {
  const eta = o.mode === 'delivery' ? '35 to 45 minutes' : '15 to 20 minutes';
  const body = openPanel('Order confirmed', `
    <div class="done">
      <div class="done__tick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>
      <h3>Thank you, ${esc(o.customer.name.split(' ')[0])}!</h3>
      <p>Your order <b class="mono">${o.id}</b> is placed. Estimated ${o.mode === 'delivery' ? 'delivery' : 'pickup'} time: <b>${eta}</b>.</p>
      <ul class="co__items">${o.items.map(i => `<li><span>${i.qty} x ${esc(i.name)}</span><b>${money(i.price * i.qty)}</b></li>`).join('')}</ul>
      <dl class="bill">${billRows({ ...o.bill, code:o.coupon }, true)}</dl>
      <div class="sum"><span>Total to pay</span><strong>${money(o.bill.total)}</strong></div>
      <p class="done__fine">Payment: pay on ${o.mode === 'delivery' ? 'delivery' : 'pickup'}. ${o.mode === 'delivery' ? `Delivering to ${esc(o.customer.address.line)}, ${esc(o.customer.address.area)} ${esc(o.customer.address.pin)}.` : 'Collect at the counter.'}</p>
      <div class="done__btns"><button class="btn btn--solid" data-track="${o.id}">Track this order</button>${waLink(o) ? `<a class="btn btn--ghost" target="_blank" rel="noopener" href="${esc(waLink(o))}">Send on WhatsApp</a>` : ''}<button class="btn btn--ghost" data-close>Keep browsing</button></div>
      ${cfg.demoNotice === false ? '' : '<p class="demo-note">Demo: this order is saved in this browser and appears in the admin dashboard on this device. A live restaurant needs a backend to send orders to the kitchen.</p>'}
    </div>`);
  body.addEventListener('click', e => { const t = e.target.closest('[data-track]'); if (t) trackPanel(t.dataset.track, true); });
}

/* ------------------------------------------------------------------ TRACKING */
let trackTimer;
function trackPanel(id, trusted) {
  const stop = () => { clearInterval(trackTimer); };
  if (!id) {
    const body = openPanel('Track your order', `
      <form class="form" id="trackForm" novalidate>
        <p>Enter the order ID from your confirmation and the mobile number you used.</p>
        <label class="fld"><span>Order ID</span><input name="id" placeholder="BB-261209-AB12" autocapitalize="characters" maxlength="20" required></label>
        <label class="fld"><span>Mobile number</span><input name="phone" type="tel" inputmode="numeric" maxlength="14" required></label>
        <p class="fld__err" id="trackErr" role="alert" hidden></p>
        <button class="btn btn--solid" type="submit">Track order</button>
      </form>`);
    const f = $('#trackForm');
    f.addEventListener('submit', e => {
      e.preventDefault(); clearErrs(f);
      const oid = f.id.value.trim().toUpperCase(), ph = normPhone(f.phone.value);
      if (!/^BB-\d{6}-[A-Z0-9]{4}$/.test(oid)) return fieldErr(f, 'id', 'Order IDs look like BB-261209-AB12.');
      if (!V.phone(f.phone.value)) return fieldErr(f, 'phone', 'Enter a valid 10-digit mobile number.');
      const o = allOrders().find(x => x.id === oid && normPhone(x.customer.phone) === ph);
      if (!o) { const er = $('#trackErr'); er.textContent = 'We could not find an order with that ID and number. Check both and try again. Orders are saved on the device that placed them.'; er.hidden = false; return; }
      trackPanel(o.id, true);
    });
    return;
  }
  const draw = () => {
    const o = allOrders().find(x => x.id === id), el = $('#trackBody'); if (!o || !el) return;
    const steps = STEPS[o.mode], cur = steps.findIndex(s => s[0] === o.status), cancelled = o.status === 'cancelled';
    el.innerHTML = `
      <div class="trk__head"><div><span class="mono">${o.id}</span><small>Placed ${fmtDate(o.createdAt)}</small></div><span class="badge badge--${cancelled ? 'bad' : o.status === 'done' ? 'ok' : 'live'}">${statusLabel(o)}</span></div>
      ${cancelled ? '<p class="trk__cancel">This order was cancelled. If you paid anything, see the Refund Policy or contact us.</p>' : ''}
      <ol class="trk">${steps.map((s, i) => { const h = o.history.find(x => x.s === s[0]); return `<li class="${cancelled ? '' : i < cur ? 'is-done' : i === cur ? 'is-now' : ''}"><i></i><div><b>${s[1]}</b>${h ? `<small>${fmtDate(h.t)}</small>` : ''}</div></li>`; }).join('')}</ol>
      <ul class="co__items">${o.items.map(i => `<li><span>${i.qty} x ${esc(i.name)}</span><b>${money(i.price * i.qty)}</b></li>`).join('')}</ul>
      <div class="sum"><span>Total</span><strong>${money(o.bill.total)}</strong></div>`;
  };
  openPanel('Order status', '<div id="trackBody"></div><p class="demo-note">Status is updated by the restaurant from the admin dashboard and refreshes here automatically.</p>', { onClose:stop });
  draw(); stop(); trackTimer = setInterval(draw, 3000);
}

/* ------------------------------------------------------------------- ACCOUNT */
function accountPanel(tab = 'orders') {
  const u = currentUser(); if (!u) return authPanel('login', () => accountPanel(tab));
  const orders = userOrders(u), wl = [...BB.wish].map(BB.byId).filter(Boolean);
  const body = openPanel('Hi, ' + u.name.split(' ')[0], `
    <div class="seg seg--tabs" role="tablist"><button role="tab" class="${tab === 'orders' ? 'is-on' : ''}" data-tab="orders">Orders</button><button role="tab" class="${tab === 'wishlist' ? 'is-on' : ''}" data-tab="wishlist">Wishlist</button><button role="tab" class="${tab === 'profile' ? 'is-on' : ''}" data-tab="profile">Profile</button></div>
    ${tab === 'orders' ? (orders.length ? `<ul class="olist">${orders.map(o => `<li class="ocard"><div class="ocard__top"><span class="mono">${o.id}</span><span class="badge badge--${o.status === 'cancelled' ? 'bad' : o.status === 'done' ? 'ok' : 'live'}">${statusLabel(o)}</span></div>
      <p>${orderSummary(o)}</p><div class="ocard__foot"><small>${fmtDate(o.createdAt)}</small><b>${money(o.bill.total)}</b></div>
      <div class="ocard__btns"><button class="btn btn--ghost btn--sm" data-track="${o.id}">Track</button><button class="btn btn--ghost btn--sm" data-reorder="${o.id}">Order again</button></div></li>`).join('')}</ul>`
      : '<div class="empty"><p>You have no orders yet.</p><a class="btn btn--solid btn--sm" href="#menu" data-close>Browse the menu</a></div>') : ''}
    ${tab === 'wishlist' ? wishHTML(wl) : ''}
    ${tab === 'profile' ? `<dl class="prof"><div><dt>Name</dt><dd>${esc(u.name)}</dd></div><div><dt>Email</dt><dd>${esc(u.email)}</dd></div><div><dt>Mobile</dt><dd>${esc(u.phone)}</dd></div><div><dt>Member since</dt><dd>${new Date(u.created).toLocaleDateString('en-IN', { day:'numeric', month:'long', year:'numeric' })}</dd></div></dl><button class="btn btn--ghost" id="logoutBtn">Log out</button>` : ''}`);
  body.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]'); if (t) return accountPanel(t.dataset.tab);
    const tr = e.target.closest('[data-track]'); if (tr) return trackPanel(tr.dataset.track, true);
    const ro = e.target.closest('[data-reorder]'); if (ro) { const o = allOrders().find(x => x.id === ro.dataset.reorder); reorder(o); }
    if (e.target.closest('#logoutBtn')) logout();
    wishActions(e, () => accountPanel('wishlist'));
  });
}
function reorder(o) {
  if (!o) return; let n = 0; const c = BB.getCart();
  o.items.forEach(i => { if (BB.lookup(i.id)) { c[i.id] = (c[i.id] || 0) + i.qty; n++; } });
  BB.setCart(c); closePanel(); BB.openCart(); toast(n ? 'Items added to your cart' : 'Those items are no longer on the menu');
}

/* ------------------------------------------------------------------ WISHLIST */
function wishHTML(wl) {
  return wl.length ? `<ul class="olist">${wl.map(it => `<li class="wl"><div><b>${esc(it.name)}</b><small>${esc(it.cat)} · ${money(it.price)}</small></div><div class="wl__btns"><button class="btn btn--solid btn--sm" data-add="${it.id}">Add to cart</button><button class="btn btn--ghost btn--sm" data-wish="${it.id}" aria-label="Remove ${esc(it.name)} from wishlist">Remove</button></div></li>`).join('')}</ul>`
    : '<div class="empty"><p>Your wishlist is empty. Tap the heart on any item to save it.</p><a class="btn btn--solid btn--sm" href="#menu" data-close>Browse the menu</a></div>';
}
function wishActions(e, redraw) { if (e.target.closest('[data-wish]')) setTimeout(redraw, 0); }
function wishlistPanel() {
  const draw = () => {
    const body = openPanel('Your wishlist', wishHTML([...BB.wish].map(BB.byId).filter(Boolean)));
    body.addEventListener('click', e => wishActions(e, draw));
  };
  draw();
}
function syncWishCount() { const n = BB.wish.size, el = $('#wishCount'); el.textContent = n; el.hidden = !n; }

/* -------------------------------------------------------------------- SEARCH */
function searchPanel() {
  const body = openPanel('Search the menu', `
    <form class="searchbar" role="search" onsubmit="return false"><input id="q" type="search" placeholder="Try: paneer, spicy, coffee, under 150" aria-label="Search menu" autocomplete="off" maxlength="60" autofocus>
    <label class="vegtoggle"><input type="checkbox" id="qveg"><span class="vegtoggle__box"></span><span>Veg only</span></label></form>
    <ul class="results" id="results" aria-live="polite"></ul>`);
  const pool = [...BB.ALL, ...BB.COMBOS.map(c => ({ ...c, cat:'Combos', desc:BB.comboItemsText(c).join(', '), veg:c.items.every(i => BB.byId(i).veg) }))];
  const run = () => {
    const raw = $('#q').value.trim().toLowerCase(), veg = $('#qveg').checked;
    const under = raw.match(/(?:under|below|<)\s*₹?\s*(\d{2,4})/); const lim = under ? +under[1] : Infinity;
    const words = raw.replace(/(?:under|below|<)\s*₹?\s*\d+/, '').split(/\s+/).filter(Boolean);
    const hits = pool.filter(it => (!veg || it.veg) && it.price <= lim).map(it => {
      const hay = (it.name + ' ' + it.cat + ' ' + it.desc + ' ' + (it.tag || '') + ' ' + (it.veg ? 'veg vegetarian' : 'non-veg chicken')).toLowerCase();
      const hot = /peri|tikka|fiery|spic|jalape/.test(hay) ? ' spicy hot' : ''; const h = hay + hot;
      return { it, s: words.every(w => h.includes(w)) ? words.reduce((a, w) => a + (it.name.toLowerCase().includes(w) ? 3 : 1), 0) : 0 };
    }).filter(x => !words.length || x.s).sort((a, b) => b.s - a.s).slice(0, 24);
    $('#results').innerHTML = hits.length ? hits.map(({ it }) => { const p = BB.photoFor(it);
      return `<li><div class="results__img">${p ? `<img src="${p}" alt="" loading="lazy" width="64" height="48">` : `<img src="assets/${it.id}.jpg" alt="" onerror="this.remove()" width="64" height="48">`}</div><div class="results__t"><b>${esc(it.name)}</b><small>${esc(it.cat)} · ${it.veg ? 'Veg' : 'Non-veg'}</small></div><b>${money(it.price)}</b>
      ${it.cat === 'Combos' ? '' : `<button class="wish" data-wish="${it.id}" aria-pressed="${BB.wish.has(it.id)}" aria-label="Save ${esc(it.name)} to wishlist"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></svg></button>`}
      <button class="add" data-add="${it.id}" aria-label="Add ${esc(it.name)} to cart"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></li>`; }).join('')
      : `<li class="empty"><p>No dishes match "${esc(raw)}". Try a simpler word like burger, fries or coffee.</p></li>`;
  };
  $('#q').addEventListener('input', run); $('#qveg').addEventListener('change', run); run();
}

/* ------------------------------------------------------------------- REVIEWS */
let revShown = 6, revStars = 0;
const stars = n => '<span class="stars stars--ro" role="img" aria-label="' + n + ' out of 5 stars">' + [1, 2, 3, 4, 5].map(i => `<i class="${i <= Math.round(n) ? 'on' : ''}"></i>`).join('') + '</span>';
function renderReviews() {
  const rs = Store.get('reviews', []).sort((a, b) => b.t - a.t), n = rs.length, avg = n ? rs.reduce((s, r) => s + r.rating, 0) / n : 0;
  $('#revSum').innerHTML = n ? `<div class="avg"><b>${avg.toFixed(1)}</b>${stars(avg)}<small>${n} review${n > 1 ? 's' : ''}</small></div>
    <ul class="dist">${[5, 4, 3, 2, 1].map(k => { const c = rs.filter(r => r.rating === k).length; return `<li><span>${k}</span><i><u style="width:${c / n * 100}%"></u></i><em>${c}</em></li>`; }).join('')}</ul>`
    : '<div class="avg"><b>New</b><small>No ratings yet</small></div>';
  $('#revList').innerHTML = n ? rs.slice(0, revShown).map(r => `<article class="rev"><div class="rev__top">${stars(r.rating)}<b>${esc(r.name)}</b>${r.demo ? '<span class="ph-tag">Sample</span>' : ''}<small>${new Date(r.t).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' })}</small></div><p>${esc(r.text)}</p></article>`).join('')
    + (n > revShown ? '<button class="btn btn--ghost btn--sm" id="revMore">Show more reviews</button>' : '')
    : '<div class="empty"><p>No reviews yet. Be the first to share how we did.</p></div>';
}
function initReviews() {
  const si = $('#starInput');
  si.innerHTML = [1, 2, 3, 4, 5].map(i => `<button type="button" role="radio" aria-checked="false" aria-label="${i} star${i > 1 ? 's' : ''}" data-s="${i}"><i></i></button>`).join('');
  const paint = h => $$('button', si).forEach(b => { const s = +b.dataset.s; b.classList.toggle('on', s <= (h || revStars)); b.setAttribute('aria-checked', s === revStars); });
  si.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { revStars = +b.dataset.s; paint(); } });
  si.addEventListener('mouseover', e => { const b = e.target.closest('[data-s]'); if (b) paint(+b.dataset.s); });
  si.addEventListener('mouseleave', () => paint());
  $('#revList').addEventListener('click', e => { if (e.target.id === 'revMore') { revShown += 6; renderReviews(); } });
  const f = $('#revForm');
  f.addEventListener('submit', async e => {
    e.preventDefault(); clearErrs(f); const er = $('#revErr'); er.hidden = true;
    const name = f.name.value.trim(), text = f.text.value.trim(); let bad = false;
    if (!V.name(name)) { fieldErr(f, 'name', 'Enter your name.'); bad = true; }
    if (text.length < 10) { fieldErr(f, 'text', 'Write at least 10 characters.'); bad = true; }
    if (!revStars) { er.textContent = 'Choose a star rating.'; er.hidden = false; bad = true; }
    if (bad) return;
    const btn = $('button[type=submit]', f); btn.disabled = true; btn.innerHTML = spinner + 'Submitting';
    await sleep(500);
    const rs = Store.get('reviews', []); const u = currentUser();
    rs.push({ id:'r-' + rid(), name, text, rating:revStars, t:Date.now(), userId:u ? u.id : null });
    const ok = Store.set('reviews', rs); btn.disabled = false; btn.textContent = 'Submit review';
    if (!ok) { er.textContent = 'We could not save your review. Please try again.'; er.hidden = false; return; }
    f.reset(); revStars = 0; paint(); if (u) f.name.value = u.name; renderReviews(); toast('Thank you for your review');
  });
  f.addEventListener('focusin', () => { const u = currentUser(); if (u && !f.name.value) f.name.value = u.name; });
  renderReviews(); const u = currentUser(); if (u) f.name.value = u.name;
}

/* ------------------------------------------------------------ CONTACT + NEWS */
function initContact() {
  const f = $('#contactForm');
  f.insertAdjacentHTML('beforeend', '<input type="text" name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">');
  f.addEventListener('submit', async e => {
    e.preventDefault(); clearErrs(f); const er = $('#contactErr'); er.hidden = true;
    const x = f.elements; let bad = false; const no = (n, m) => { fieldErr(f, n, m); bad = true; };
    if (!V.name(x.name.value)) no('name', 'Enter your name.');
    if (!V.email(x.email.value.trim())) no('email', 'Enter a valid email address.');
    if (x.phone.value.trim() && !V.phone(x.phone.value)) no('phone', 'Enter a valid 10-digit number or leave it blank.');
    if (x.message.value.trim().length < 10) no('message', 'Write at least 10 characters.');
    if (bad) return;
    if (x.website.value) return;    // honeypot: bots fill this hidden field
    const btn = $('#contactSend'); btn.disabled = true; btn.innerHTML = spinner + 'Sending';
    await sleep(700);
    const ms = Store.get('messages', []); ms.push({ id:'m-' + rid(), name:x.name.value.trim(), email:x.email.value.trim().toLowerCase(), phone:normPhone(x.phone.value), message:x.message.value.trim(), t:Date.now(), read:false });
    const ok = Store.set('messages', ms); btn.disabled = false; btn.textContent = 'Send message';
    if (!ok) { er.textContent = 'We could not send your message. Please try again or contact us by phone.'; er.hidden = false; return; }
    f.reset(); toast('Message sent. We will reply soon.');
    er.className = 'fld__ok'; er.textContent = 'Thanks! Your message was received.'; er.hidden = false; setTimeout(() => { er.hidden = true; er.className = 'fld__err'; }, 5000);
  });
  const n = $('#newsForm');
  n.addEventListener('submit', async e => {
    e.preventDefault(); const em = n.email.value.trim().toLowerCase(), er = $('#newsErr'); er.hidden = false; er.className = 'fld__err';
    if (!V.email(em)) { er.textContent = 'Enter a valid email address.'; return; }
    const subs = Store.get('subs', []);
    if (subs.some(s => s.email === em)) { er.className = 'fld__ok'; er.textContent = 'You are already subscribed.'; return; }
    subs.push({ email:em, t:Date.now() });
    if (!Store.set('subs', subs)) { er.textContent = 'Could not subscribe. Please try again.'; return; }
    n.reset(); er.className = 'fld__ok'; er.textContent = 'Subscribed. Thank you!';
  });
}

/* ------------------------------------------------------------------ POLICIES */
const POLICIES = {
  privacy: ['Privacy Policy', `<p class="demo-note">Template text for a course project. Replace the placeholders and have it reviewed before a real launch.</p>
    <h3>What we collect</h3><p>When you order, register, review, subscribe or contact us we collect your name, mobile number, email address, delivery address and order details. We do not collect card numbers on this site.</p>
    <h3>How we use it</h3><p>To prepare and deliver your order, show your order history, answer your messages and, if you subscribed, send offers. We do not sell your data.</p>
    <h3>Where it is stored</h3><p>In this demo, data is stored in your own browser. On a live site it would be stored on our secure server and shared only with delivery and payment partners that need it to serve you.</p>
    <h3>Your choices</h3><p>You can ask us to view, correct or delete your data, or unsubscribe at any time, by writing to ${esc(B.email)}${PHTAG()}.</p>
    <h3>Cookies and storage</h3><p>We use browser storage to remember your cart, wishlist and login on this device.</p>`],
  terms: ['Terms & Conditions', `<p class="demo-note">Template text for a course project. Have it reviewed before a real launch.</p>
    <h3>Orders</h3><p>An order is confirmed when it appears in your order history with an order ID. We may cancel an order if an item is unavailable or the address is outside our delivery area, and will tell you why.</p>
    <h3>Prices and tax</h3><p>Prices are in Indian rupees. A ${Math.round(P.gstRate * 100)}% GST charge is added at checkout. Delivery is ${money(P.deliveryFee)}, free on orders of ${money(P.freeDeliveryOver)} or more after discounts.</p>
    <h3>Coupons</h3><p>One coupon per order. Coupons have their own conditions shown at checkout and cannot be exchanged for cash.</p>
    <h3>Food and allergens</h3><p>Our kitchen handles dairy, gluten, nuts and soy. Tell us about allergies in the order notes. We cannot guarantee any dish is allergen-free.</p>
    <h3>Delivery times</h3><p>Times shown are estimates and can change with traffic and weather.</p>
    <h3>Governing law</h3><p>These terms follow the laws of India. Disputes are subject to the courts in Raipur, Chhattisgarh.</p>`],
  refund: ['Refund Policy', `<p class="demo-note">Template text for a course project. Have it reviewed before a real launch.</p>
    <h3>Cancellations</h3><p>You can cancel for free before we start preparing your order. Call us quickly, because freshly made food cannot be cancelled once cooking has begun.</p>
    <h3>Wrong, missing or damaged items</h3><p>If an item is wrong, missing, cold or unsafe, contact us within 24 hours with your order ID and a photo. We will remake the item, give you credit or refund it.</p>
    <h3>How refunds are paid</h3><p>Cash orders are refunded as store credit or by UPI. When online payment is added, refunds go back to the original payment method in 5 to 7 working days.</p>
    <h3>What we cannot refund</h3><p>Orders delivered correctly, orders with a wrong address given by the customer, and change of mind after preparation.</p>
    <h3>Contact</h3><p>${esc(B.email)} or ${esc(B.phone)}${PHTAG()}.</p>`],
};
function policyPanel(k) { openPanel(POLICIES[k][0], POLICIES[k][1]); }

/* ----------------------------------------------------------------- OPEN ROUTER */
const OPEN = {
  account: () => currentUser() ? accountPanel('profile') : authPanel('login'),
  orders:  () => currentUser() ? accountPanel('orders') : authPanel('login', () => accountPanel('orders')),
  track:   () => trackPanel(),
  wishlist: wishlistPanel,
  search:  searchPanel,
  checkout: () => checkoutPanel(),
  privacy: () => policyPanel('privacy'), terms: () => policyPanel('terms'), refund: () => policyPanel('refund'),
};
BB.OPEN = OPEN;
function route(name) { if (OPEN[name]) { BB.closeCart(); BB.closeNav(); OPEN[name](); return true; } return false; }
BB.route = route;

function init() {
  const mb = $('#motionBtn'); const off = BB.reduce;
  mb.textContent = off ? 'Motion: off (turn on)' : 'Reduce motion'; mb.setAttribute('aria-pressed', off);
  mb.onclick = () => { try { localStorage.setItem('bb-motion', off ? 'on' : 'off'); } catch (_) {} location.reload(); };
  renderInfo(); initCoupon(); initReviews(); initContact(); syncAccountBtn(); syncWishCount();
  $('#searchOpen').onclick = searchPanel; $('#wishOpen').onclick = wishlistPanel; $('#accountOpen').onclick = () => route('account');
  document.addEventListener('bb:wish', syncWishCount);
  document.addEventListener('bb:checkout', checkoutPanel);
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-open]'); if (o) { e.preventDefault(); route(o.dataset.open); }
    const t = e.target.closest('[data-track]'); if (t && !panelOpen()) trackPanel(t.dataset.track, true);
  });
  addEventListener('storage', e => { if (e.key && e.key.startsWith('bb-')) { renderReviews(); syncAccountBtn(); renderBill(); } });
  const h = () => { const n = location.hash.slice(1); if (['admin', 'track', 'wishlist'].includes(n)) route(n); };
  addEventListener('hashchange', h); h();
}
init();
})();
