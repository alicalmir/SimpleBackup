'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const s = require('../lib/scraper');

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

test('getProducts rejects bad input', async () => {
  await assert.rejects(s.getProducts({ path: '../etc' }), { status: 400 });
  await assert.rejects(s.getProducts({ sort: 'drop' }), { status: 400 });
  await assert.rejects(s.getProduct('a/b', '1'), { status: 400 });
});
