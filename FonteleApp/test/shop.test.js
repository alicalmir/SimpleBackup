'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

globalThis.DOMParser = new JSDOM('').window.DOMParser;
const s = require('../public/shop.js');
const { upstreamUrl } = require('../server.js');

const fx = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');

test('parsePrice', () => {
  assert.strictEqual(s.parsePrice('549,00 KM'), 549);
  assert.strictEqual(s.parsePrice('6.043,50 KM'), 6043.5);
  assert.strictEqual(s.parsePrice('MPC 12.850,00 KM'), 12850);
  assert.strictEqual(s.parsePrice('Cijena'), null);
  assert.strictEqual(s.parsePrice(''), null);
});

test('parseListing: shop page', () => {
  const r = s.parseListing(fx('shop.html'));
  assert.strictEqual(r.total, 3101);
  assert.strictEqual(r.products.length, 24);
  const p = r.products[0];
  assert.strictEqual(p.id, 107);
  assert.strictEqual(p.slug, 'samsung-pametni-sat-galaxy-watch-4-r890-crni');
  assert.strictEqual(p.name, 'SAMSUNG pametni sat Galaxy Watch 4 R890 Crni');
  assert.strictEqual(p.price, 549);
  assert.strictEqual(p.oldPrice, null);
  assert.strictEqual(p.badge, 'SUPER PONUDA');
  assert.strictEqual(p.badgeColor, '#000000');
  assert.match(p.image, /^https:\/\/fontele\.ba\/assets\/photos\/product\//);
  assert.ok(r.products.every((x) => x.id && x.name && typeof x.price === 'number'));
});

test('parseListing: category page has subcategory tiles', () => {
  const r = s.parseListing(fx('category.html'));
  assert.ok(r.subcategories.length >= 5);
  assert.ok(r.subcategories.some((c) => c.path === 'mobiteli-i-oprema/mobiteli' && c.image));
});

test('parseMenu', () => {
  const cats = s.parseMenu(fx('shop.html'));
  assert.strictEqual(cats.length, 13);
  const mob = cats.find((c) => c.path === 'mobiteli-i-oprema');
  assert.strictEqual(mob.name, 'Mobiteli i oprema');
  assert.ok(mob.image);
  assert.ok(mob.children.some((c) => c.path === 'mobiteli-i-oprema/mobiteli' && c.name === 'Mobiteli'));
  assert.ok(!mob.children.some((c) => c.name === 'Pogledaj sve'));
});

test('parseProduct', () => {
  const p = s.parseProduct(fx('product.html'));
  assert.strictEqual(p.id, 107);
  assert.strictEqual(p.name, 'SAMSUNG pametni sat Galaxy Watch 4 R890 Crni');
  assert.strictEqual(p.code, 'R28568');
  assert.strictEqual(p.available, true);
  assert.strictEqual(p.price, 549);
  assert.strictEqual(p.oldPrice, 850);
  assert.strictEqual(p.installment, 47);
  assert.strictEqual(p.images.length, 5);
  assert.strictEqual(p.brand, 'Samsung');
  assert.ok(p.specs.some(([k, v]) => k === 'Baterija' && v === '361 mAh'));
  assert.ok(p.description.length >= 5);
  assert.ok(p.notes.some((n) => /24 mjeseca/.test(n)));
});

test('client rejects bad input', async () => {
  await assert.rejects(s.getProducts({ path: '../etc' }), { status: 400 });
  await assert.rejects(s.getProducts({ sort: 'drop' }), { status: 400 });
  await assert.rejects(s.getProduct('a/b', '1'), { status: 400 });
});

test('proxy only allows shop pages', () => {
  assert.strictEqual(upstreamUrl('/shop', {}), 'https://fontele.ba/shop');
  assert.strictEqual(upstreamUrl('/shop/it-gaming/laptopi', { page: '2' }), 'https://fontele.ba/shop/it-gaming/laptopi?page=2');
  assert.strictEqual(upstreamUrl('/pretraga', { keywords: 'iphone 17' }), 'https://fontele.ba/pretraga?keywords=iphone+17');
  assert.strictEqual(upstreamUrl('/proizvod/abc-1/107', {}), 'https://fontele.ba/proizvod/abc-1/107');
  assert.strictEqual(upstreamUrl('/korpa', {}), null);
  assert.strictEqual(upstreamUrl('/auth/login', {}), null);
  assert.strictEqual(upstreamUrl('/shop/../korpa', {}), null);
  assert.strictEqual(upstreamUrl('/shop', { redirect: 'x' }), null);
  assert.strictEqual(upstreamUrl('/shop', { page: ['1', '2'] }), null);
});
