# Materijal za ponudu

- `fontele-prezentacija.pdf`: 10 slajdova za direktora (16:9)
- `reklame/`: 6 vertikalnih reklamnih slika (1080×1920), za Viber, WhatsApp, Instagram story ili Google Play
- `izvor/`: HTML izvor. Kontakt na zadnjem slajdu je u `izvor/deck.html` (traži `[Vaše ime`).

Ponovno pravljenje PDF-a i slika (treba Playwright):

```bash
cd izvor
mkdir -p out promo-out
node render.js deck.html out ../fontele-prezentacija.pdf
node render.js promo.html promo-out - 1080 1920
```
