'use strict';

const path = require('path');
const express = require('express');
const shop = require('./lib/scraper');

const app = express();
app.disable('x-powered-by');

const wrap = (fn) => async (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=300');
    res.json(await fn(req));
  } catch (err) {
    const status = err.status || 502;
    if (status >= 500) console.error(req.originalUrl, err.message);
    res.status(status).json({ error: status >= 500 ? 'Shop trenutno nije dostupan. Pokušajte ponovo.' : err.message });
  }
};

app.get('/api/categories', wrap(() => shop.getCategories()));

// /api/products?path=mobiteli-i-oprema/mobiteli&q=iphone&sort=price_asc&page=2
app.get(
  '/api/products',
  wrap((req) =>
    shop.getProducts({
      path: String(req.query.path || ''),
      q: String(req.query.q || ''),
      sort: String(req.query.sort || ''),
      page: req.query.page,
    }),
  ),
);

app.get('/api/product/:slug/:id', wrap((req) => shop.getProduct(req.params.slug, req.params.id)));

app.get('/api/config', (req, res) =>
  res.json({
    shopUrl: shop.BASE,
    orderEmail: process.env.ORDER_EMAIL || 'info@fontele.ba',
    phone: process.env.SHOP_PHONE || '062 455 779',
  }),
);

app.use('/api', (req, res) => res.status(404).json({ error: 'Nepoznata ruta' }));

app.use(
  express.static(path.join(__dirname, 'public'), {
    setHeaders(res, file) {
      if (file.endsWith('sw.js') || file.endsWith('.html')) res.set('Cache-Control', 'no-cache');
    },
  }),
);

// SPA: sve ostale rute vraćaju index.html
app.use((req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => console.log(`fonTELe app radi na http://localhost:${port}`));
}

module.exports = app;
