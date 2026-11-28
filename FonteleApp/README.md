# fonTELe.ba – mobilna aplikacija (PWA)

Mobilna aplikacija za web shop [fontele.ba](https://fontele.ba/shop). Instalira se na Android i iPhone
direktno iz preglednika („Dodaj na početni ekran”), radi preko cijelog ekrana i pamti zadnje učitane
podatke kada nema interneta.

## Šta aplikacija ima

- **Početna**: kategorije sa slikama i izdvojeni proizvodi
- **Kategorije**: sve kategorije i podkategorije sa fontele.ba (13 glavnih)
- **Lista proizvoda**: podkategorije kao „chipovi”, sortiranje (cijena, najnovije, zaliha), „Učitaj još”
- **Pretraga** proizvoda
- **Proizvod**: galerija slika, cijena i MPC, rata mjesečno, dostupnost, šifra, garancija,
  tehničke karakteristike, opis, link na fontele.ba
- **Omiljeni** proizvodi (čuvaju se na uređaju)
- **Korpa** sa količinama i ukupnim iznosom
- **Narudžba**: forma za dostavu i način plaćanja. Narudžba se šalje e-mailom na `info@fontele.ba`,
  telefonom ili kao kopirani tekst
- **Informacije**: kontakt, načini plaćanja, rate, dostava, povrat, poslovnice, servis

## Kako radi

fontele.ba nema javni API, pa mali Node.js server (`server.js`) čita stranice shopa i vraća JSON.
Odgovori se keširaju 10 minuta da se shop ne opterećuje.

| Ruta | Opis |
| --- | --- |
| `GET /api/categories` | kategorije i podkategorije |
| `GET /api/products?path=&q=&sort=&page=` | lista proizvoda (kategorija ili pretraga), 24 po stranici |
| `GET /api/product/:slug/:id` | detalji proizvoda |
| `GET /api/config` | kontakt podaci za narudžbu |

`sort`: `price_asc`, `price_desc`, `newest`, `oldest`, `stock`.

## Pokretanje

```bash
cd FonteleApp
npm install
npm start          # http://localhost:3000
npm test           # testovi parsera na snimljenim stranicama
```

Postavke (environment varijable):

| Varijabla | Zadano |
| --- | --- |
| `PORT` | `3000` |
| `ORDER_EMAIL` | `info@fontele.ba` |
| `SHOP_PHONE` | `062 455 779` |
| `CACHE_TTL_MS` | `600000` (10 min) |
| `FONTELE_BASE` | `https://fontele.ba` |

Ako server izlazi na internet preko proxyja, pokrenite ga sa `NODE_USE_ENV_PROXY=1` (Node ≥ 22.21).

Za instalaciju na telefon aplikacija mora biti na HTTPS adresi (npr. `app.fontele.ba`), jer service
worker radi samo preko HTTPS-a.

## Ograničenja i sljedeći koraci

- **Narudžba ne ide direktno u fontele.ba korpu.** Korpa sajta je vezana za sesiju u pregledniku, pa
  aplikacija narudžbu šalje e-mailom/telefonom. Za pravu online narudžbu (i plaćanje karticom u
  aplikaciji) treba API endpoint za narudžbe od developera fontele.ba sajta.
- Podaci se čitaju iz HTML-a sajta. Ako se dizajn sajta promijeni, treba prilagoditi selektore u
  `lib/scraper.js` (testovi u `test/` će to odmah pokazati).
- Za objavu na Google Play / App Store aplikacija se može zapakovati pomoću
  [Capacitor](https://capacitorjs.com/) ili kao TWA (Trusted Web Activity) za Android.
