'use strict';

/* fonTELe.ba – mobilna aplikacija (PWA). Bez frameworka, hash ruter. */

const $ = (sel, root = document) => root.querySelector(sel);
const view = $('#view');

const SORT_LABELS = {
  '': 'Preporučeno',
  price_asc: 'Cijena: od najniže',
  price_desc: 'Cijena: od najviše',
  newest: 'Najnovije',
  stock: 'Dostupno na zalihi',
};

const config = { shopUrl: 'https://fontele.ba', orderEmail: 'info@fontele.ba', phone: '062 455 779' };

// ---------- helpers ----------
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function money(n) {
  if (typeof n !== 'number' || !isFinite(n)) return '';
  const [int, dec] = n.toFixed(2).split('.');
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + dec + ' KM';
}

const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* privatni način rada */ }
  },
};

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

const shop = window.FonteleShop;
const IS_NATIVE = location.hostname === 'appassets.androidplatform.net';

const icons = {
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/></svg>',
  cart: '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 8H6.2"/><circle cx="9" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  alert: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16v.01"/></svg>',
};

// ---------- korpa i omiljeni ----------
const cart = {
  items: store.get('cart', []),
  save() { store.set('cart', this.items); updateBadge(); },
  add(p, qty = 1) {
    const it = this.items.find((x) => x.id === p.id);
    if (it) it.qty = Math.min(99, it.qty + qty);
    else this.items.push({ id: p.id, slug: p.slug, name: p.name, image: p.image || (p.images || [])[0], price: p.price, qty });
    this.save();
  },
  setQty(id, qty) {
    const it = this.items.find((x) => x.id === id);
    if (!it) return;
    if (qty <= 0) this.items = this.items.filter((x) => x.id !== id);
    else it.qty = Math.min(99, qty);
    this.save();
  },
  clear() { this.items = []; this.save(); },
  count() { return this.items.reduce((s, x) => s + x.qty, 0); },
  total() { return this.items.reduce((s, x) => s + (x.price || 0) * x.qty, 0); },
};

const recent = {
  items: store.get('recent', []),
  add(p) {
    this.items = [{ id: p.id, slug: p.slug, name: p.name, image: (p.images || [])[0], price: p.price }]
      .concat(this.items.filter((x) => x.id !== p.id))
      .slice(0, 12);
    store.set('recent', this.items);
  },
};

const favs = {
  items: store.get('favs', []),
  has(id) { return this.items.some((x) => x.id === id); },
  toggle(p) {
    if (this.has(p.id)) this.items = this.items.filter((x) => x.id !== p.id);
    else this.items.unshift({ id: p.id, slug: p.slug, name: p.name, image: p.image || (p.images || [])[0], price: p.price });
    store.set('favs', this.items);
    return this.has(p.id);
  },
};

function updateBadge() {
  const n = cart.count();
  const b = $('#cartCount');
  b.textContent = n > 99 ? '99+' : String(n);
  b.hidden = n === 0;
}

// ---------- komponente ----------
const productHref = (p) => `#/proizvod/${p.slug}/${p.id}`;

function productCard(p) {
  const badge = p.badge ? `<span class="badge" style="color:${/^#[0-9a-f]{3,6}$/i.test(p.badgeColor || '') ? p.badgeColor : 'var(--ink)'}">${esc(p.badge)}</span>` : '';
  return `<article class="card">
    ${badge}
    <button class="fav-btn ${favs.has(p.id) ? 'on' : ''}" data-fav="${p.id}" aria-label="Dodaj u omiljene">${icons.heart}</button>
    <a href="${productHref(p)}" class="thumb"><img src="${esc(p.image)}" alt="" loading="lazy" width="180" height="180"></a>
    <div class="body">
      <a href="${productHref(p)}" class="name">${esc(p.name)}</a>
      <div class="price">${money(p.price)}${p.oldPrice && p.oldPrice > p.price ? `<span class="old">${money(p.oldPrice)}</span>` : ''}</div>
    </div>
  </article>`;
}

const skeletonGrid = (n = 6) => `<div class="grid">${'<div class="skeleton sk-card"></div>'.repeat(n)}</div>`;

function errorBox(err, retry = true) {
  return `<div class="empty">${icons.alert}<h2>Ups, nešto nije u redu</h2><p>${esc(err.message)}</p>${
    retry ? '<button class="btn secondary" data-retry>Pokušaj ponovo</button>' : ''
  }</div>`;
}

// Delegirani klikovi za "omiljeni" dugmad na karticama.
const productIndex = new Map();
function remember(list) { for (const p of list) productIndex.set(p.id, p); }

document.addEventListener('click', (e) => {
  const favBtn = e.target.closest('[data-fav]');
  if (favBtn) {
    e.preventDefault();
    const p = productIndex.get(Number(favBtn.dataset.fav));
    if (!p) return;
    const on = favs.toggle(p);
    favBtn.classList.toggle('on', on);
    toast(on ? 'Dodano u omiljene' : 'Uklonjeno iz omiljenih');
    return;
  }
  if (e.target.closest('[data-retry]')) render();
});

// ---------- listing (kategorija / pretraga / svi) ----------
const listingState = new Map(); // hash -> broj učitanih stranica

async function renderListing({ title, path = '', q = '', sort = '', intro = '' }) {
  const key = location.hash;
  view.innerHTML = `${intro}<div id="subcats"></div>
    <div class="toolbar"><span class="muted small" id="count"></span>
      <select id="sort" aria-label="Sortiranje">${Object.entries(SORT_LABELS)
        .map(([k, v]) => `<option value="${k}" ${k === sort ? 'selected' : ''}>${v}</option>`)
        .join('')}</select>
    </div>
    <div id="results">${skeletonGrid()}</div>
    <div class="load-more" id="more"></div>`;

  $('#sort').addEventListener('change', (e) => {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    e.target.value ? params.set('sort', e.target.value) : params.delete('sort');
    location.hash = location.hash.split('?')[0] + (params.toString() ? '?' + params : '');
  });

  const results = $('#results');
  const more = $('#more');
  let page = 0;
  let items = [];

  async function loadPage(n) {
    const data = await shop.getProducts({ path, q, sort, page: n });
    if (key !== location.hash) return null;
    remember(data.products);
    items = items.concat(data.products);
    page = n;
    return data;
  }

  function paint(data) {
    $('#count').textContent = `${data.total.toLocaleString('bs-BA')} proizvod/a`;
    if (title && data.title && !q) {
      const h = $('#listTitle');
      if (h) h.textContent = data.title;
    }
    if (page === 1 && data.subcategories.length) {
      $('#subcats').innerHTML = `<div class="chips">${data.subcategories
        .map((c) => `<a class="chip" href="#/shop/${esc(c.path)}">${esc(c.name)}</a>`)
        .join('')}</div>`;
    }
    results.innerHTML = items.length
      ? `<div class="grid">${items.map(productCard).join('')}</div>`
      : `<div class="empty">${icons.search}<h2>Nema proizvoda</h2><p>${q ? 'Pokušajte s drugim pojmom.' : 'Ova kategorija je trenutno prazna.'}</p></div>`;
    more.innerHTML = data.hasMore ? '<button class="btn secondary" id="moreBtn">Učitaj još</button>' : '';
    const btn = $('#moreBtn');
    if (btn)
      btn.onclick = async () => {
        btn.disabled = true;
        btn.textContent = 'Učitavam…';
        try {
          const d = await loadPage(page + 1);
          if (!d) return;
          listingState.set(key, page);
          paint(d);
        } catch (err) {
          btn.disabled = false;
          btn.textContent = 'Učitaj još';
          toast(err.message);
        }
      };
  }

  try {
    const want = listingState.get(key) || 1;
    let data;
    for (let n = 1; n <= want; n++) {
      data = await loadPage(n);
      if (!data) return;
    }
    paint(data);
  } catch (err) {
    results.innerHTML = errorBox(err);
  }
}

// ---------- stranice ----------
async function pageHome() {
  remember(recent.items);
  view.innerHTML = `
    <section class="hero">
      <h1>Tehnika za svaki dan</h1>
      <p>Mobiteli, TV, laptopi, bijela tehnika i kućanski aparati, uz dostavu širom BiH.</p>
      <div class="perks"><span>Plaćanje na rate</span><span>Brza dostava</span><span>Povrat 15 dana</span><span>Preuzimanje u poslovnici</span></div>
    </section>
    <section class="section">
      <div class="section-head"><h2>Kategorije</h2><a href="#/kategorije">Sve</a></div>
      <div class="cat-scroll" id="homeCats">${'<div class="skeleton" style="width:96px;height:120px"></div>'.repeat(5)}</div>
    </section>
    ${recent.items.length ? `<section class="section">
      <div class="section-head"><h2>Nedavno pregledano</h2></div>
      <div class="row-scroll">${recent.items.map(productCard).join('')}</div>
    </section>` : ''}
    <section class="section">
      <div class="section-head"><h2>Izdvojeno iz ponude</h2><a href="#/shop">Pogledaj sve</a></div>
      <div id="homeProducts">${skeletonGrid(4)}</div>
    </section>`;

  shop
    .getCategories()
    .then((cats) => {
      const el = $('#homeCats');
      if (!el) return;
      el.innerHTML = cats
        .map(
          (c) => `<a class="cat-tile" href="#/shop/${esc(c.path)}"><span class="img">${
            c.image ? `<img src="${esc(c.image)}" alt="" loading="lazy">` : ''
          }</span>${esc(c.name)}</a>`,
        )
        .join('');
    })
    .catch(() => { const el = $('#homeCats'); if (el) el.innerHTML = ''; });

  try {
    const data = await shop.getProducts({ page: 1 });
    remember(data.products);
    const el = $('#homeProducts');
    if (el) el.innerHTML = `<div class="grid">${data.products.slice(0, 12).map(productCard).join('')}</div>`;
  } catch (err) {
    const el = $('#homeProducts');
    if (el) el.innerHTML = errorBox(err);
  }
}

async function pageCategories() {
  view.innerHTML = `<h1 style="margin-bottom:14px">Kategorije</h1><div id="catList">${'<div class="skeleton" style="height:64px;margin-bottom:8px"></div>'.repeat(8)}</div>`;
  try {
    const cats = await shop.getCategories();
    $('#catList').innerHTML = `<div class="cat-list">${cats
      .map(
        (c) => `<details>
          <summary>${c.image ? `<img src="${esc(c.image)}" alt="" loading="lazy">` : '<span style="width:44px"></span>'}${esc(c.name)}${icons.chev}</summary>
          <ul>${c.children.map((s) => `<li><a href="#/shop/${esc(s.path)}">${esc(s.name)}</a></li>`).join('')}
            <li><a class="all" href="#/shop/${esc(c.path)}">Pogledaj sve</a></li></ul>
        </details>`,
      )
      .join('')}</div>`;
  } catch (err) {
    $('#catList').innerHTML = errorBox(err);
  }
}

async function pageProduct(slug, id) {
  view.innerHTML = `<div class="pd"><div class="skeleton" style="aspect-ratio:1"></div><div class="skeleton" style="height:260px"></div></div>`;
  let p;
  try {
    p = await shop.getProduct(slug, id);
  } catch (err) {
    view.innerHTML = errorBox(err);
    return;
  }
  if (location.hash.indexOf(`/proizvod/${slug}/${id}`) === -1) return;
  remember([p]);
  recent.add(p);
  document.title = `${p.name} | fonTELe.ba`;
  let qty = 1;
  const imgs = p.images.length ? p.images : [''];

  view.innerHTML = `
    <div class="pd">
      <div class="gallery">
        <button class="fav-btn ${favs.has(p.id) ? 'on' : ''}" data-fav="${p.id}" aria-label="Dodaj u omiljene">${icons.heart}</button>
        <div class="track" id="track">${imgs.map((src, i) => `<img src="${esc(src)}" alt="${i === 0 ? esc(p.name) : ''}" ${i ? 'loading="lazy"' : ''}>`).join('')}</div>
        ${imgs.length > 1 ? `<div class="dots" id="dots">${imgs.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}
      </div>
      <div class="pd-info">
        <div class="pd-meta">
          <span class="stock ${p.available ? 'yes' : 'no'}">${p.available ? 'Dostupno' : 'Nije dostupno'}</span>
          ${p.code ? `<span>Šifra: ${esc(p.code)}</span>` : ''}
        </div>
        <h1>${esc(p.name)}</h1>
        <div class="pd-price">
          <div class="price">${money(p.price)}${p.oldPrice && p.oldPrice > p.price ? `<span class="old">MPC ${money(p.oldPrice)}</span>` : ''}</div>
          <div class="note">Cijena za gotovinu, pouzećem ili kartice jednokratno</div>
        </div>
        ${p.installment ? `<div class="rate">Na rate od <b>${money(p.installment)} / mj.</b> karticama ili robnim kreditom</div>` : ''}
        <div class="buy-row">
          <div class="qty"><button data-q="-1" aria-label="Manje">−</button><span id="qty">1</span><button data-q="1" aria-label="Više">+</button></div>
          <button class="btn" id="addBtn" ${p.available && p.price ? '' : 'disabled'}>${icons.cart} Dodaj u korpu</button>
        </div>
        ${p.notes.length ? `<ul class="notes">${p.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
        <a class="btn secondary block" href="${esc(p.url || config.shopUrl)}" target="_blank" rel="noopener">Otvori na fontele.ba</a>
      </div>
    </div>
    ${p.specs.length ? `<details class="panel" open><summary>Tehničke karakteristike</summary><div class="content"><table class="specs">${p.specs
      .map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`)
      .join('')}</table></div></details>` : ''}
    ${p.description.length ? `<details class="panel"><summary>Opis proizvoda</summary><div class="content">${p.description.map((t) => `<p>${esc(t)}</p>`).join('')}</div></details>` : ''}
    <div class="sticky-buy" id="stickyBuy" aria-hidden="true">
      <div><div class="price">${money(p.price)}</div>${p.installment ? `<div class="small muted">ili ${money(p.installment)} / mj.</div>` : ''}</div>
      <button class="btn" id="stickyAdd" tabindex="-1" ${p.available && p.price ? '' : 'disabled'}>${icons.cart} U korpu</button>
    </div>
  `;

  const track = $('#track');
  const dots = $('#dots');
  if (dots)
    track.addEventListener('scroll', () => {
      const i = Math.round(track.scrollLeft / track.clientWidth);
      [...dots.children].forEach((d, j) => d.classList.toggle('on', i === j));
    }, { passive: true });

  view.querySelectorAll('[data-q]').forEach((b) =>
    b.addEventListener('click', () => {
      qty = Math.max(1, Math.min(99, qty + Number(b.dataset.q)));
      $('#qty').textContent = qty;
    }),
  );
  const addToCart = () => {
    cart.add(p, qty);
    toast(`Dodano u korpu (${qty} kom)`);
  };
  $('#addBtn').addEventListener('click', addToCart);
  $('#stickyAdd').addEventListener('click', addToCart);
  // Traka za kupovinu se pojavi kada glavno dugme nestane sa ekrana.
  if ('IntersectionObserver' in window) {
    const bar = $('#stickyBuy');
    new IntersectionObserver(([e]) => bar.classList.toggle('show', !e.isIntersecting && e.boundingClientRect.top < 0)).observe($('#addBtn'));
  }
}

function pageCart() {
  if (!cart.items.length) {
    view.innerHTML = `<div class="empty">${icons.cart}<h2>Korpa je prazna</h2><p>Dodajte proizvode i ovdje ćete vidjeti pregled narudžbe.</p><a class="btn" href="#/">Kreni u kupovinu</a></div>`;
    return;
  }
  view.innerHTML = `<h1 style="margin-bottom:14px">Korpa</h1>
    <div class="cart-list">${cart.items
      .map(
        (it) => `<div class="cart-item">
          <a href="${productHref(it)}"><img src="${esc(it.image)}" alt=""></a>
          <div>
            <a class="name" href="${productHref(it)}">${esc(it.name)}</a>
            <div class="row">
              <div class="qty"><button data-id="${it.id}" data-d="-1" aria-label="Manje">−</button><span>${it.qty}</span><button data-id="${it.id}" data-d="1" aria-label="Više">+</button></div>
              <span class="price">${money(it.price * it.qty)}</span>
            </div>
            <button class="remove" data-remove="${it.id}">Ukloni</button>
          </div>
        </div>`,
      )
      .join('')}</div>
    <div class="summary">
      <div class="line"><span>Proizvodi (${cart.count()})</span><span>${money(cart.total())}</span></div>
      <div class="line muted small"><span>Dostava</span><span>prema uslovima fonTELe.ba</span></div>
      <div class="line total"><span>Ukupno</span><span>${money(cart.total())}</span></div>
      <a class="btn block" href="#/narudzba">Nastavi na narudžbu</a>
    </div>`;
  view.querySelectorAll('[data-d]').forEach((b) =>
    b.addEventListener('click', () => {
      const it = cart.items.find((x) => x.id === Number(b.dataset.id));
      cart.setQty(it.id, it.qty + Number(b.dataset.d));
      pageCart();
    }),
  );
  view.querySelectorAll('[data-remove]').forEach((b) =>
    b.addEventListener('click', () => { cart.setQty(Number(b.dataset.remove), 0); pageCart(); }),
  );
}

function orderText(c) {
  const lines = cart.items.map((it, i) => `${i + 1}. ${it.name}\n   ${it.qty} x ${money(it.price)} = ${money(it.price * it.qty)}\n   ${config.shopUrl}/proizvod/${it.slug}/${it.id}`);
  return [
    'NARUDŽBA – fonTELe aplikacija',
    '',
    ...lines,
    '',
    `UKUPNO: ${money(cart.total())} (+ dostava prema uslovima)`,
    '',
    `Ime i prezime: ${c.name}`,
    `Telefon: ${c.phone}`,
    c.email ? `E-mail: ${c.email}` : null,
    `Adresa: ${c.address}, ${c.zip} ${c.city}`,
    `Način plaćanja: ${c.payment}`,
    c.note ? `Napomena: ${c.note}` : null,
  ]
    .filter((x) => x !== null)
    .join('\n');
}

function pageCheckout() {
  if (!cart.items.length) { location.hash = '#/korpa'; return; }
  const c = store.get('customer', {});
  view.innerHTML = `<h1 style="margin-bottom:6px">Podaci za dostavu</h1>
    <p class="muted small" style="margin:0 0 14px">Ukupno ${money(cart.total())} · ${cart.count()} proizvod/a</p>
    <form class="form" id="orderForm" novalidate>
      <label>Ime i prezime<input name="name" required autocomplete="name" value="${esc(c.name)}"></label>
      <label>Telefon<input name="phone" required type="tel" autocomplete="tel" inputmode="tel" value="${esc(c.phone)}" placeholder="06x xxx xxx"></label>
      <label>E-mail (opcionalno)<input name="email" type="email" autocomplete="email" value="${esc(c.email)}"></label>
      <label>Adresa<input name="address" required autocomplete="street-address" value="${esc(c.address)}"></label>
      <div class="two">
        <label>Grad<input name="city" required autocomplete="address-level2" value="${esc(c.city)}"></label>
        <label>Poštanski broj<input name="zip" required inputmode="numeric" autocomplete="postal-code" value="${esc(c.zip)}"></label>
      </div>
      <div class="radio-group" role="radiogroup" aria-label="Način plaćanja">
        ${['Pouzećem (gotovina pri preuzimanju)', 'Kartica', 'Na rate (kartice ili robni kredit)', 'Preuzimanje u poslovnici']
          .map((m, i) => `<label class="radio"><input type="radio" name="payment" value="${esc(m)}" ${(c.payment ? c.payment === m : i === 0) ? 'checked' : ''}> ${esc(m)}</label>`)
          .join('')}
      </div>
      <label>Napomena<textarea name="note" rows="3" placeholder="npr. najbolje vrijeme za dostavu">${esc(c.note)}</textarea></label>
      <p class="error-box" id="formErr" hidden></p>
      <button class="btn block" type="submit">Pregledaj narudžbu</button>
    </form>`;

  $('#orderForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const data = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v).trim()]));
    const missing = ['name', 'phone', 'address', 'city', 'zip'].filter((k) => !data[k]);
    const err = $('#formErr');
    if (missing.length || !/^[+\d][\d\s/-]{5,}$/.test(data.phone)) {
      err.textContent = missing.length ? 'Molimo popunite sva obavezna polja.' : 'Unesite ispravan broj telefona.';
      err.hidden = false;
      return;
    }
    store.set('customer', data);
    pageConfirm(data);
  });
}

function pageConfirm(c) {
  const text = orderText(c);
  const mail = `mailto:${config.orderEmail}?subject=${encodeURIComponent('Narudžba iz aplikacije – ' + c.name)}&body=${encodeURIComponent(text)}`;
  const tel = 'tel:+387' + config.phone.replace(/\D/g, '').replace(/^0/, '');
  view.innerHTML = `<h1 style="margin-bottom:6px">Pošaljite narudžbu</h1>
    <p class="muted small" style="margin:0 0 14px">Narudžba se šalje prodaji fonTELe.ba, koja vas kontaktira radi potvrde i dostave.</p>
    <div class="order-box">${esc(text)}</div>
    <div class="actions" style="margin-top:14px">
      <a class="btn block" id="sendMail" href="${esc(mail)}">Pošalji narudžbu e-mailom</a>
      <a class="btn dark block" href="${esc(tel)}">Pozovi ${esc(config.phone)}</a>
      <button class="btn secondary block" id="copyBtn">Kopiraj tekst narudžbe</button>
      <button class="btn secondary block" id="doneBtn">Narudžba je poslana, isprazni korpu</button>
    </div>`;
  $('#copyBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (!ok) { toast('Kopiranje nije podržano'); return; }
    }
    toast('Narudžba kopirana');
  });
  $('#doneBtn').addEventListener('click', () => {
    cart.clear();
    view.innerHTML = `<div class="empty"><svg viewBox="0 0 24 24" style="color:var(--green)"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg><h2>Hvala na narudžbi!</h2><p>fonTELe.ba će vas kontaktirati radi potvrde.</p><a class="btn" href="#/">Nazad na početnu</a></div>`;
  });
}

function pageFavs() {
  remember(favs.items);
  view.innerHTML = favs.items.length
    ? `<h1 style="margin-bottom:14px">Omiljeni</h1><div class="grid">${favs.items.map(productCard).join('')}</div>`
    : `<div class="empty">${icons.heart}<h2>Nema omiljenih</h2><p>Dodirnite srce na proizvodu da ga sačuvate ovdje.</p><a class="btn" href="#/">Pregledaj ponudu</a></div>`;
}

function pageInfo() {
  const u = config.shopUrl;
  const tel = 'tel:+387' + config.phone.replace(/\D/g, '').replace(/^0/, '');
  view.innerHTML = `<h1 style="margin-bottom:14px">Informacije</h1>
    <div class="info-card"><h2>Podrška</h2>
      <div class="links">
        <a href="${esc(tel)}">Telefon: ${esc(config.phone)}</a>
        <a href="mailto:${esc(config.orderEmail)}">E-mail: ${esc(config.orderEmail)}</a>
      </div></div>
    <div class="info-card"><h2>Pogodnosti</h2>
      <div class="links">
        <a href="${u}/stranica/nacini-placanja/24" target="_blank" rel="noopener">Načini plaćanja</a>
        <a href="${u}/stranica/placanje-na-rate/25" target="_blank" rel="noopener">Plaćanje na rate</a>
        <a href="${u}/stranica/brza-i-pouzdana-dostava/26" target="_blank" rel="noopener">Brza i pouzdana dostava</a>
        <a href="${u}/stranica/preuzimanje-u-poslovnici/27" target="_blank" rel="noopener">Preuzimanje u poslovnici</a>
        <a href="${u}/stranica/mogucnost-povrata/28" target="_blank" rel="noopener">Mogućnost povrata</a>
        <a href="${u}/stranica/servis/30" target="_blank" rel="noopener">Servis</a>
      </div></div>
    <div class="info-card"><h2>O nama</h2>
      <div class="links">
        <a href="${u}/stranica/o-nama/1" target="_blank" rel="noopener">O nama</a>
        <a href="${u}/stranica/poslovnice" target="_blank" rel="noopener">Poslovnice</a>
        <a href="${u}/stranica/cesta-pitanja" target="_blank" rel="noopener">Česta pitanja</a>
        <a href="${u}/kontakt" target="_blank" rel="noopener">Kontakt</a>
        <a href="${u}" target="_blank" rel="noopener">Web shop fontele.ba</a>
      </div></div>`;
}

// ---------- ruter ----------
const TAB_ROUTES = { '': 'home', kategorije: 'cats', omiljeni: 'fav', korpa: 'cart', narudzba: 'cart' };

function render() {
  const [rawPath, rawQuery] = location.hash.replace(/^#\/?/, '').split('?');
  const parts = rawPath.split('/').filter(Boolean).map(decodeURIComponent);
  const qs = new URLSearchParams(rawQuery || '');
  const sort = SORT_LABELS[qs.get('sort')] ? qs.get('sort') : '';
  const root = parts[0] || '';

  document.title = 'fonTELe.ba';
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === TAB_ROUTES[root]));
  $('#backBtn').hidden = root in TAB_ROUTES && root !== 'narudzba';
  if (root !== 'pretraga') $('#searchInput').value = '';
  window.scrollTo(0, 0);

  switch (root) {
    case '': return pageHome();
    case 'kategorije': return pageCategories();
    case 'shop': {
      const path = parts.slice(1, 3).join('/');
      return renderListing({
        title: true,
        path,
        sort,
        intro: `<h1 id="listTitle" style="margin-bottom:12px">${path ? '&nbsp;' : 'Svi proizvodi'}</h1>`,
      });
    }
    case 'pretraga': {
      const q = qs.get('q') || '';
      $('#searchInput').value = q;
      if (!q) { view.innerHTML = `<div class="empty">${icons.search}<h2>Šta tražite?</h2><p>Upišite naziv, brend ili model.</p></div>`; return; }
      return renderListing({ q, sort, intro: `<h1 style="margin-bottom:12px">Rezultati za „${esc(q)}”</h1>` });
    }
    case 'proizvod': return pageProduct(parts[1] || '', parts[2] || '');
    case 'korpa': return pageCart();
    case 'narudzba': return pageCheckout();
    case 'omiljeni': return pageFavs();
    case 'info': return pageInfo();
    default:
      view.innerHTML = `<div class="empty"><h2>Stranica ne postoji</h2><a class="btn" href="#/">Početna</a></div>`;
  }
}

$('#searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = $('#searchInput').value.trim();
  if (!q) return;
  $('#searchInput').blur();
  location.hash = `#/pretraga?q=${encodeURIComponent(q)}`;
});

let navigated = false; // da li postoji prethodna stranica unutar aplikacije
window.addEventListener('hashchange', () => { navigated = true; render(); });
$('#backBtn').addEventListener('click', () => {
  if (navigated && history.length > 1) history.back();
  else location.hash = '#/';
});

updateBadge();
render();

if (!IS_NATIVE && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
