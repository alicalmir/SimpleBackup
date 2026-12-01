# fonTELe.ba – mobilna aplikacija (PWA)

Mobilna aplikacija za web shop [fontele.ba](https://fontele.ba/shop): **Android APK** i web verzija
koja se na iPhone/Android dodaje na početni ekran iz preglednika.

## Šta aplikacija ima

- **Početna**: kategorije sa slikama i izdvojeni proizvodi
- **Kategorije**: sve kategorije i podkategorije sa fontele.ba (13 glavnih)
- **Lista proizvoda**: podkategorije kao „chipovi”, sortiranje (cijena, najnovije, zaliha), „Učitaj još”
- **Pretraga** proizvoda
- **Proizvod**: galerija slika, cijena i MPC, rata mjesečno, dostupnost, šifra, garancija,
  tehničke karakteristike, opis, link na fontele.ba, traka „U korpu” koja prati skrolanje
- **Nedavno pregledano** na početnoj
- **Omiljeni** proizvodi (čuvaju se na uređaju)
- **Korpa** sa količinama i ukupnim iznosom
- **Narudžba**: forma za dostavu i način plaćanja. Narudžba se šalje e-mailom na `info@fontele.ba`,
  telefonom ili kao kopirani tekst
- **Informacije**: kontakt, načini plaćanja, rate, dostava, povrat, poslovnice, servis

## Kako radi

fontele.ba nema javni API, pa aplikacija sama čita stranice shopa i iz njih uzima proizvode,
cijene i kategorije (`public/shop.js`). Stranice dolaze preko putanje `/fontele/...`:

- **Android aplikacija** (`android/`) to radi sama, bez servera, pa je APK dovoljan.
- **Web verzija**: mali Node.js server (`server.js`) prosljeđuje samo dozvoljene stranice
  (`shop`, `pretraga`, `proizvod`) i čuva ih 10 minuta, da se shop ne opterećuje.

## Android aplikacija (APK)

Gotov APK je u `dist/fontele.apk` (≈70 KB, Android 5.0 i noviji). Na telefonu: otvoriti fajl i dozvoliti
„Instaliranje iz nepoznatih izvora”.

Ponovna izrada (Debian/Ubuntu, bez Android Studija):

```bash
sudo apt install aapt android-sdk-platform-23 dalvik-exchange apksigner zipalign default-jdk
cd android
node make-icons.js   # ikone (treba Playwright), samo kad se mijenja ikona
./build.sh           # -> android/build/fontele.apk
```

APK se potpisuje ključem `android/fontele-demo.keystore`. Ključ se ne čuva u gitu. Ako se izgubi, novi
APK se ne može instalirati preko starog, nego staru aplikaciju prvo treba obrisati. Za Google Play
napraviti novi, trajni ključ.

## Web verzija (PWA)

```bash
npm install
npm start          # http://localhost:3000
npm test           # testovi čitanja stranica (snimljene fontele.ba stranice u test/fixtures)
```

Postavke: `PORT` (3000), `CACHE_TTL_MS` (600000), `FONTELE_BASE` (`https://fontele.ba`).
Ako server izlazi na internet preko proxyja, pokrenite ga sa `NODE_USE_ENV_PROXY=1` (Node ≥ 22.21).
Za instalaciju sa web adrese aplikacija mora biti na HTTPS-u (npr. `app.fontele.ba`).

## Ograničenja i sljedeći koraci

- **Narudžba ne ide direktno u fontele.ba korpu.** Korpa sajta je vezana za sesiju u pregledniku, pa
  aplikacija narudžbu šalje e-mailom/telefonom. Za pravu online narudžbu (i plaćanje karticom u
  aplikaciji) treba API endpoint za narudžbe od developera fontele.ba sajta.
- Podaci se čitaju iz HTML-a sajta. Ako se dizajn sajta promijeni, treba prilagoditi selektore u
  `public/shop.js` (testovi u `test/` će to odmah pokazati).
- Za App Store (iPhone) aplikacija se može zapakovati pomoću [Capacitor](https://capacitorjs.com/).
