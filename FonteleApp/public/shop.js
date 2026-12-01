/* Čitanje podataka sa fontele.ba (sajt nema javni API).
 * Radi u pregledniku, u Android aplikaciji i u Node testovima (uz jsdom DOMParser).
 * Stranice sa fontele.ba dolaze preko "/fontele/<putanja>", što poslužuje
 * Node server (server.js) ili Android aplikacija (MainActivity.java). */
(function (root) {
  'use strict';

  const PROXY = '/fontele';
  const PAGE_SIZE = 24;
  const SORTS = {
    price_asc: ['price', 'asc'],
    price_desc: ['price', 'desc'],
    newest: ['created_at', 'desc'],
    oldest: ['created_at', 'asc'],
    stock: ['available_quantity', 'desc'],
  };
  const PATH_RE = /^[a-z0-9-]+(\/[a-z0-9-]+)?$/;
  const SLUG_RE = /^[a-z0-9-]+$/;

  // "6.043,50 KM" -> 6043.5
  function parsePrice(text) {
    if (!text) return null;
    const m = String(text).match(/(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})\s*KM/);
    return m ? Number(m[1].replace(/\./g, '') + '.' + m[2]) : null;
  }

  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const text = (el) => clean(el && el.textContent);
  const attr = (el, name) => (el && el.getAttribute(name)) || null;
  const all = (root, sel) => Array.from(root.querySelectorAll(sel));

  function relPath(href) {
    if (!href) return '';
    return href.replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '').split(/[?#]/)[0];
  }

  function toDoc(html) {
    return new root.DOMParser().parseFromString(html, 'text/html');
  }

  function parseListing(html) {
    const d = typeof html === 'string' ? toDoc(html) : html;
    const products = [];
    for (const card of all(d, '.productItemWrapper')) {
      const nameLink = card.querySelector('.product-name a');
      const link = attr(card.querySelector('a.product-img'), 'href') || attr(nameLink, 'href');
      const m = relPath(link).match(/^proizvod\/([^/]+)\/(\d+)$/);
      if (!m) continue;
      const badge = card.querySelector('.badge-position .badge');
      const badgeColor = ((attr(badge, 'style') || '').match(/color:\s*(#[0-9a-fA-F]{3,6})/) || [])[1] || null;
      products.push({
        id: Number(m[2]),
        slug: m[1],
        name: text(nameLink),
        image: attr(card.querySelector('a.product-img img'), 'src'),
        price: parsePrice(text(card.querySelector('.price span'))),
        oldPrice: parsePrice(text(card.querySelector('.old-price'))),
        badge: badge ? text(badge) : null,
        badgeColor,
      });
    }

    const subcategories = [];
    for (const a of all(d, '.subcategory-box')) {
      const path = relPath(attr(a, 'href')).replace(/^shop\//, '');
      if (!PATH_RE.test(path)) continue;
      subcategories.push({ path, name: text(a.querySelector('.category-name')), image: attr(a.querySelector('img'), 'src') });
    }

    const total = Number(text(d.querySelector('.product-counter'))) || products.length;
    return { title: text(d.querySelector('h1.section-title')) || null, total, pageSize: PAGE_SIZE, products, subcategories };
  }

  function parseMenu(html) {
    const d = typeof html === 'string' ? toDoc(html) : html;
    const categories = [];
    for (const sub of all(d, '.submenu')) {
      const top = sub.querySelector('h2.menu-title a');
      const path = relPath(attr(top, 'href')).replace(/^shop\//, '');
      if (!SLUG_RE.test(path) || categories.some((c) => c.path === path)) continue;
      const children = [];
      for (const a of all(sub, 'li a.nav-link')) {
        const p = relPath(attr(a, 'href')).replace(/^shop\//, '');
        if (p === path || !PATH_RE.test(p)) continue; // preskoči "Pogledaj sve"
        children.push({ path: p, name: text(a) });
      }
      categories.push({ path, name: text(top), image: null, children });
    }
    // Slike glavnih kategorija su u pločicama na /shop stranici.
    const tiles = parseListing(d).subcategories;
    for (const c of categories) {
      const t = tiles.find((x) => x.path === c.path);
      if (t) c.image = t.image;
    }
    return categories;
  }

  function parseProduct(html) {
    const d = typeof html === 'string' ? toDoc(html) : html;
    const details = d.querySelector('#product-details') || d;
    const priceEl = details.querySelector('.price-wrapper .price');
    const ownPriceText = priceEl
      ? Array.from(priceEl.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ')
      : '';

    const images = [];
    for (const a of all(d, '.gallery-img')) {
      const href = attr(a, 'href');
      if (href && !images.includes(href)) images.push(href);
    }
    if (!images.length) {
      const og = attr(d.querySelector('meta[property="og:image"]'), 'content');
      if (og) images.push(og);
    }

    const description = all(d, '#collapse-product-details .product-etf p, #collapse-product-details .product-etf li, #collapse-product-details .product-etf h3, #collapse-product-details .product-etf h4')
      .map(text)
      .filter(Boolean);

    const specs = [];
    for (const tr of all(d, '#collapse-specification table tr')) {
      const tds = tr.querySelectorAll('td');
      if (tds.length >= 2) {
        const k = text(tds[0]);
        const v = text(tds[1]);
        if (k && v) specs.push([k, v]);
      }
    }

    const notes = all(details, '.details-note').map(text).filter((t) => t && !/Pravno ste lice/i.test(t));
    const url = attr(d.querySelector('meta[property="og:url"]'), 'content');
    const m = relPath(url).match(/^proizvod\/([^/]+)\/(\d+)$/);
    const brand = specs.find(([k]) => k === 'Brend');
    const availEl = details.querySelector('.availbity-check');

    return {
      id: m ? Number(m[2]) : null,
      slug: m ? m[1] : null,
      name: text(details.querySelector('h1')) || clean(attr(d.querySelector('meta[property="og:title"]'), 'content')),
      code: text(details.querySelector('.product-code')).replace(/^Šifra:\s*/i, '') || null,
      available: !!(availEl && availEl.classList.contains('available')),
      price: parsePrice(ownPriceText),
      oldPrice: parsePrice(text(priceEl && priceEl.querySelector('.old-price'))),
      installment: parsePrice(text(details.querySelector('.credit-price .price2'))),
      images,
      summary: clean(attr(d.querySelector('meta[name="description"]'), 'content')) || null,
      description,
      specs,
      notes,
      brand: brand ? brand[1] : null,
      url,
    };
  }

  // ---------- dohvat ----------
  function fail(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
  }

  const TTL = 5 * 60 * 1000;
  const cache = new Map();

  function fetchPage(path, params) {
    const qs = params && params.toString();
    const url = `${PROXY}/${path}${qs ? '?' + qs : ''}`;
    const hit = cache.get(url);
    if (hit && Date.now() - hit.at < TTL) return hit.promise;
    const promise = root
      .fetch(url)
      .catch(() => {
        throw fail(0, 'Nema internet konekcije.');
      })
      .then((r) => {
        if (r.status === 404) throw fail(404, 'Stranica nije pronađena.');
        if (!r.ok) throw fail(502, 'Shop trenutno nije dostupan. Pokušajte ponovo.');
        return r.text();
      });
    cache.set(url, { at: Date.now(), promise });
    promise.catch(() => cache.delete(url));
    if (cache.size > 200) cache.delete(cache.keys().next().value);
    return promise;
  }

  async function getCategories() {
    return parseMenu(await fetchPage('shop'));
  }

  async function getProducts(opts) {
    let { path = '', q = '', sort = '', page = 1 } = opts || {};
    page = Math.max(1, Math.min(500, parseInt(page, 10) || 1));
    const params = new URLSearchParams();
    let target = 'shop';
    if (q) {
      target = 'pretraga';
      params.set('keywords', String(q).trim().slice(0, 100));
    } else if (path) {
      if (!PATH_RE.test(path)) throw fail(400, 'Neispravna kategorija');
      target = `shop/${path}`;
    }
    if (sort) {
      if (!SORTS[sort]) throw fail(400, 'Neispravno sortiranje');
      params.set('sort', SORTS[sort][0]);
      params.set('sort_order', SORTS[sort][1]);
    }
    if (page > 1) params.set('page', String(page));
    const data = parseListing(await fetchPage(target, params));
    return Object.assign(data, { page, hasMore: page * PAGE_SIZE < data.total });
  }

  async function getProduct(slug, id) {
    if (!SLUG_RE.test(slug) || !/^\d+$/.test(String(id))) throw fail(400, 'Neispravan proizvod');
    const p = parseProduct(await fetchPage(`proizvod/${slug}/${id}`));
    if (!p.name) throw fail(404, 'Proizvod nije pronađen');
    return p;
  }

  const api = { SORTS, parsePrice, parseListing, parseMenu, parseProduct, getCategories, getProducts, getProduct };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FonteleShop = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
