# Strona główna: założenia

Zmieniamy `frontend/index.html`, `css/start.css` i `js/start.js`. Z inspiracji bierzemy **układ**, a kolory, fonty i przyciski zostają nasze (`css/base.css`). Nie kopiujemy z nich zdjęć, logo ani tekstów.

Przed pracą wczytaj skill `frontend-design`, a efekt sprawdź przez `playwright-cli`. Zasady obu są w `CLAUDE.md`.

## Inspiracje

| Strona | Co bierzemy |
|---|---|
| [DS Barbers](https://ds-barbers.webflow.io) | góra strony z dużą nazwą i brzytwami, dwa duże kafle ze strzyżeniem i brodą, mozaika zdjęć |
| [Enzo's Barber Shop](https://enzos-barber-shop.webflow.io) | spokojny rytm sekcji zdjęcie + tekst, zespół, FAQ |
| [Harrow & Blade (Figma Make)](https://www.figma.com/make/jAXNYHMfLlZeai5S4SplS2/Barbershop-Website) | pasek „otwarte dziś / adres”, usługi jako numerowane, klikalne wiersze |
| [Barbershop Jordaan](https://barbershop-jordaan.webflow.io) | lokalizacja: ciemna mapa na całą szerokość i panel z danymi po lewej |

## Sekcje po kolei

1. **Góra strony.** Na środku duży napis „BRZYTWA”, za nim dwie brzytwy w lustrzanym odbiciu (jest już rysunek SVG `.razor` z animacją otwierania). Pod napisem przycisk „Umów wizytę”. Na dole pasek: godziny na dziś, adres, najbliższy wolny termin.
2. **Dwa kafle ze zdjęciami** na całą szerokość: „Strzyżenie” i „Broda”. Prowadzą do odpowiednich części `uslugi.html`. Na telefonie jeden pod drugim.
3. **Usługi.** Do 4 numerowanych wierszy z API: nazwa, opis, czas, cena, strzałka. Cały wiersz prowadzi do `rezerwacja.html?usluga=ID`. Pod spodem link do pełnego cennika.
4. **O salonie.** Zdjęcie po jednej stronie, krótki tekst po drugiej.
5. **Galeria strzyżeń.** Mozaika 5–7 zdjęć o różnych proporcjach. Na telefonie 2 kolumny.
6. **Zespół.** Barberzy z API, klik prowadzi do `rezerwacja.html?barber=ID`.
7. **FAQ.** 4–5 pytań w `<details>`: rezerwacja, konto, odwołanie wizyty (najpóźniej 2 godziny przed), płatność na miejscu.
8. **Lokalizacja.** Przyciemniona mapa na całą szerokość, a na niej po lewej panel: godziny, telefon, adres, „Pokaż na mapie”. Na telefonie panel nad mapą.
9. **Stopka** wspólna, bez linków „Umów wizytę” i „Panel salonu”. Barber i admin logują się przez „Zaloguj się” w menu.

## Czego nie robimy

- Opinii klientów, dopóki nie mamy prawdziwych.
- Newslettera, sklepu i ofert pracy: backend tego nie obsługuje.
- Formularza rezerwacji w okienku: rezerwacja jest w `rezerwacja.html`.

## Wskazówki techniczne

- Mapa: `<iframe>` z OpenStreetMap (bez klucza API) z filtrem CSS. Podpis „© OpenStreetMap contributors” ma zostać widoczny. Położenie znajdź po adresie z `SALON.address`.
- Zdjęcia poza górą strony: `loading="lazy"`.
- Kontrast tekstu na zdjęciu zapewnij ciemną warstwą, minimum 4,5:1.
- Animacje wyłączaj przy `prefers-reduced-motion`.
- Rytm sekcji rób naprzemiennie z `--bg` i `--surface`, bez białego tła.
