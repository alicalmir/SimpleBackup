// Pravi ikone aplikacije (PNG) iz SVG-a. Pokretanje: node make-icons.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

// Znak: telefon sa zelenom tačkom, na tamnoj podlozi (boje fontele.ba).
const glyph = `
  <rect x="38" y="22" width="32" height="56" rx="7" fill="none" stroke="#fff" stroke-width="4.5"/>
  <circle cx="54" cy="68.5" r="3.2" fill="#8dc442"/>
  <path d="M30 88h48" stroke="#8dc442" stroke-width="4.5" stroke-linecap="round"/>`;
// Puna ikona (stari Androidi): 108x108 platno sa podlogom.
const full = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108"><rect width="108" height="108" rx="24" fill="#07202a"/>${glyph}</svg>`;
// Prednji sloj adaptivne ikone: znak u sigurnoj zoni (66dp u sredini 108dp).
const fg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108"><g transform="translate(54 54) scale(.62) translate(-54 -55)">${glyph}</g></svg>`;

const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  async function render(svg, size, file) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>*{margin:0}body{background:transparent}</style>${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file, omitBackground: true });
  }
  for (const [name, k] of Object.entries(densities)) {
    await render(full, Math.round(48 * k), `res/mipmap-${name}/ic_launcher.png`);
    await render(fg, Math.round(108 * k), `res/mipmap-${name}/ic_launcher_fg.png`);
  }
  await browser.close();
})();
