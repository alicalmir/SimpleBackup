'use strict';

// Čita podatke sa fontele.ba (sajt nema javni API) i pretvara HTML u JSON.
const cheerio = require('cheerio');

const BASE = (process.env.FONTELE_BASE || 'https://fontele.ba').replace(/\/$/, '');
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
  if (!m) return null;
  return Number(m[1].replace(/\./g, '') + '.' + m[2]);
}

const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

// Pretvara apsolutni fontele.ba link u relativnu putanju ("shop/a/b", "proizvod/x/1").
function relPath(href) {
  if (!href) return '';
  return href.replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '').split(/[?#]/)[0];
}

function parseListing(html) {
  const $ = cheerio.load(html);
  const products = [];
  $('.productItemWrapper').each((_, el) => {
    const card = $(el);
    const link = card.find('a.product-img').attr('href') || card.find('.product-name a').attr('href');
    const m = relPath(link).match(/^proizvod\/([^/]+)\/(\d+)$/);
    if (!m) return;
    const priceSpans = card.find('.price span');
    const badge = card.find('.badge-position .badge').first();
    const badgeStyle = badge.attr('style') || '';
    const badgeColor = (badgeStyle.match(/color:\s*(#[0-9a-fA-F]{3,6})/) || [])[1] || null;
    products.push({
      id: Number(m[2]),
      slug: m[1],
      name: clean(card.find('.product-name a').text()),
      image: card.find('a.product-img img').attr('src') || null,
      price: parsePrice(priceSpans.first().text()),
      oldPrice: parsePrice(card.find('.old-price').text()),
      badge: badge.length ? clean(badge.text()) : null,
      badgeColor,
    });
  });

  const subcategories = [];
  $('.subcategory-box').each((_, el) => {
    const a = $(el);
    const path = relPath(a.attr('href')).replace(/^shop\//, '');
    if (!PATH_RE.test(path)) return;
    subcategories.push({
      path,
      name: clean(a.find('.category-name').text()),
      image: a.find('img').attr('src') || null,
    });
  });

  const total = Number(clean($('.product-counter').first().text())) || products.length;
  return {
    title: clean($('h1.section-title').first().text()) || null,
    total,
    pageSize: PAGE_SIZE,
    products,
    subcategories,
  };
}

function parseMenu(html) {
  const $ = cheerio.load(html);
  const categories = [];
  $('.submenu').each((_, el) => {
    const sub = $(el);
    const top = sub.find('h2.menu-title a').first();
    const path = relPath(top.attr('href')).replace(/^shop\//, '');
    if (!SLUG_RE.test(path)) return;
    if (categories.some((c) => c.path === path)) return;
    const children = [];
    sub.find('li a.nav-link').each((__, a) => {
      const p = relPath($(a).attr('href')).replace(/^shop\//, '');
      if (p === path || !PATH_RE.test(p)) return; // preskoči "Pogledaj sve"
      children.push({ path: p, name: clean($(a).text()) });
    });
    categories.push({ path, name: clean(top.text()), image: null, children });
  });
  // Slike glavnih kategorija nalaze se u pločicama na /shop stranici.
  const tiles = parseListing(html).subcategories;
  for (const c of categories) {
    const t = tiles.find((x) => x.path === c.path);
    if (t) c.image = t.image;
  }
  return categories;
}

function parseProduct(html) {
  const $ = cheerio.load(html);
  const details = $('#product-details');
  const priceEl = details.find('.price-wrapper .price').first();
  const oldText = priceEl.find('.old-price').text();
  const priceText = priceEl.clone().children().remove().end().text();

  const images = [];
  $('.gallery-img').each((_, a) => {
    const href = $(a).attr('href');
    if (href && !images.includes(href)) images.push(href);
  });
  if (!images.length) {
    const og = $('meta[property="og:image"]').attr('content');
    if (og) images.push(og);
  }

  const description = [];
  $('#collapse-product-details .product-etf')
    .find('p, li, h3, h4')
    .each((_, el) => {
      const t = clean($(el).text());
      if (t) description.push(t);
    });

  const specs = [];
  $('#collapse-specification table tr').each((_, tr) => {
    const tds = $(tr).find('td');
    if (tds.length >= 2) {
      const k = clean($(tds[0]).text());
      const v = clean($(tds[1]).text());
      if (k && v) specs.push([k, v]);
    }
  });

  const notes = [];
  details.find('.details-note').each((_, el) => {
    const t = clean($(el).text());
    if (t && !/Pravno ste lice/i.test(t)) notes.push(t);
  });

  const url = $('meta[property="og:url"]').attr('content') || null;
  const m = relPath(url).match(/^proizvod\/([^/]+)\/(\d+)$/);
  const brand = specs.find(([k]) => k === 'Brend');

  return {
    id: m ? Number(m[2]) : null,
    slug: m ? m[1] : null,
    name: clean(details.find('h1').first().text()) || clean($('meta[property="og:title"]').attr('content')),
    code: clean(details.find('.product-code').text()).replace(/^Šifra:\s*/i, '') || null,
    available: details.find('.availbity-check').hasClass('available'),
    price: parsePrice(priceText),
    oldPrice: parsePrice(oldText),
    installment: parsePrice(details.find('.credit-price .price2').text()),
    images,
    summary: clean($('meta[name="description"]').attr('content')) || null,
    description,
    specs,
    notes,
    brand: brand ? brand[1] : null,
    url,
  };
}

// --- dohvat sa kešom ---------------------------------------------------------

const TTL_MS = Number(process.env.CACHE_TTL_MS || 10 * 60 * 1000);
const MAX_ENTRIES = 500;
const cache = new Map(); // url -> { at, promise }

async function fetchHtml(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.promise;
  const promise = (async () => {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'FonteleApp/1.0 (+mobilna aplikacija)', Accept: 'text/html' },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) {
      const err = new Error(`fontele.ba je vratio ${res.status}`);
      err.status = res.status === 404 ? 404 : 502;
      throw err;
    }
    return res.text();
  })();
  cache.set(url, { at: Date.now(), promise });
  promise.catch(() => cache.delete(url));
  if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
  return promise;
}

function badRequest(msg) {
  const err = new Error(msg);
  err.status = 400;
  return err;
}

async function getCategories() {
  return parseMenu(await fetchHtml(`${BASE}/shop`));
}

async function getProducts({ path = '', q = '', sort = '', page = 1 } = {}) {
  page = Math.max(1, Math.min(500, parseInt(page, 10) || 1));
  const params = new URLSearchParams();
  let url;
  if (q) {
    q = String(q).trim().slice(0, 100);
    url = `${BASE}/pretraga`;
    params.set('keywords', q);
  } else if (path) {
    if (!PATH_RE.test(path)) throw badRequest('Neispravna kategorija');
    url = `${BASE}/shop/${path}`;
  } else {
    url = `${BASE}/shop`;
  }
  if (sort) {
    if (!SORTS[sort]) throw badRequest('Neispravno sortiranje');
    params.set('sort', SORTS[sort][0]);
    params.set('sort_order', SORTS[sort][1]);
  }
  if (page > 1) params.set('page', String(page));
  const qs = params.toString();
  const data = parseListing(await fetchHtml(qs ? `${url}?${qs}` : url));
  return { ...data, page, hasMore: page * PAGE_SIZE < data.total };
}

async function getProduct(slug, id) {
  if (!SLUG_RE.test(slug) || !/^\d+$/.test(String(id))) throw badRequest('Neispravan proizvod');
  const p = parseProduct(await fetchHtml(`${BASE}/proizvod/${slug}/${id}`));
  if (!p.name) {
    const err = new Error('Proizvod nije pronađen');
    err.status = 404;
    throw err;
  }
  return p;
}

module.exports = {
  BASE,
  SORTS,
  parsePrice,
  parseListing,
  parseMenu,
  parseProduct,
  getCategories,
  getProducts,
  getProduct,
};
