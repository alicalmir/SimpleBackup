// Renderuje slajdove (.slide) u PNG i, opcionalno, cijeli dokument u PDF.
// node render-deck.js <html> <outDir> [pdf] [slideW] [slideH]
const { chromium } = require('playwright');
const path = require('path');
const [, , html, outDir, pdf, w = '1920', h = '1080'] = process.argv;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: Number(w), height: Number(h) } });
  await p.goto('file://' + path.resolve(html));
  await p.waitForLoadState('networkidle');
  await p.evaluate(() => document.fonts.ready);
  const slides = await p.$$('.slide');
  for (let i = 0; i < slides.length; i++) {
    const over = await slides[i].evaluate((s) => {
      const box = s.getBoundingClientRect();
      return [...s.querySelectorAll('*')]
        .filter((e) => !e.closest('.phone') && !e.closest('.free'))
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.bottom > box.bottom + 1 || r.right > box.right + 1;
        })
        .map((e) => e.className || e.tagName)
        .slice(0, 3);
    });
    if (over.length) console.log('slide', i + 1, 'overflow:', over);
    await slides[i].screenshot({ path: `${outDir}/slajd-${String(i + 1).padStart(2, '0')}.png` });
  }
  if (pdf && pdf !== '-') await p.pdf({ path: pdf, width: `${w}px`, height: `${h}px`, printBackground: true });
  console.log(slides.length, 'slides');
  await b.close();
})();
