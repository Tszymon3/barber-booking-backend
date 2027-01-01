# Brzytwa: rezerwacja wizyt w barbershopie (frontend)

Projekt zespołowy na studia. Andrzej robi frontend, Szymon backend. Termin oddania: **9 stycznia 2027**.
Odpowiadaj po polsku. Teksty na stronie też są po polsku.

## Granice zmian

- Edytuj tylko `frontend/`, `docs/` i ten plik. Backend (`src/`, `pom.xml`, `API_CONTRACT.md`, `GEMINI.md`) należy do Szymona: **tylko czytaj**.
- Pracuj na branchu `frontend`. Przed operacją Git sprawdź `git branch --show-current`.
- Commit i push rób tylko, gdy o to poproszę. Nigdy `git merge` do `main` ani `git push --force`.
- W katalogu mogą być niezacommitowane zmiany. Zacznij od `git status` i nie cofaj ich (`git restore`, `git checkout`, `git clean`, `git reset`) bez pytania.
- Rezerwacja, grafik i „Moje wizyty” działają. Nie przebudowuj ich bez polecenia.

## Stack

- Czysty HTML, CSS i JavaScript: bez frameworków, npm i kroku budowania. Skrypty to zwykłe `<script src>`, nie moduły ES. Nie dodawaj bibliotek bez pytania.
- Backend: Java 21, Spring Boot, JWT. Lokalnie baza H2 w pamięci (restart czyści dane), docelowo PostgreSQL (Supabase).

## Uruchamianie (Windows, PowerShell)

- Backend, z głównego folderu: `.\mvnw.cmd spring-boot:run` → `http://localhost:8080`
- Frontend, z folderu `frontend`: `python -m http.server 5500` → `http://localhost:5500`
- Bez backendu strona przechodzi w **tryb demo** na danych testowych. Nie ma w nim konta admina ani barbera.

| Rola | E-mail | Hasło |
|---|---|---|
| Klient | `klient@barber.pl` | `klient123` |
| Barber | `jan@barber.pl` | `barber123` |
| Admin | `admin@barber.pl` | `admin123` |

## Struktura `frontend/`

| Strona | Pliki |
|---|---|
| Główna | `index.html`, `css/start.css`, `js/start.js` |
| Usługi, zespół, kontakt | `uslugi`, `zespol`, `kontakt` (każda: `.html`, `css/`, `js/`) |
| Rezerwacja | `rezerwacja.html`, `css/rezerwacja.css`, `js/rezerwacja.js` |
| Moje wizyty i wspólne logowanie | `moje-wizyty.html`, `css/moje-wizyty.css`, `js/moje-wizyty.js`, `js/login-gate.js` |
| Grafik (barber, admin) | `grafik.html`, `css/grafik.css`, `js/grafik.js` |

Wspólne:
- `css/base.css`: zmienne CSS (kolory, fonty, promienie), przyciski, kalendarz.
- `css/wspolne.css`, `js/wspolne.js`: menu na telefonie, stopka, cennik, godziny (obiekt `Strona`).
- `js/api.js`: **jedyne** miejsce komunikacji z backendem (obiekt `Api`), adres API (`API_CONFIG`), dane salonu (`SALON`) i tryb demo.

Każda strona ma osobne pliki. Zachowaj ten podział.
`rezerwacja.html?usluga=ID` i `rezerwacja.html?barber=ID` otwierają rezerwację z gotowym wyborem.

## Zasady kodu

- Nowe zapytanie do API dodawaj w `js/api.js` w obu trybach: `ApiBackend` i `ApiMock`.
- Obsłuż ładowanie, brak danych i błąd. Komunikat błędu bierz z pola `message`. Kod 409 oznacza zajęty termin.
- O dostępności terminów decyduje backend. Walidacja w formularzu to tylko wygoda.
- Teksty z API wstawiane do HTML przepuszczaj przez `esc()`.
- Menu i widoki pokazuj zgodnie z rolą (`Api.isStaff`, `user.role`).

## Wygląd

- Styl: surowy barber loft. Tło grafit `#1C1E21`, uzupełnienie koniak `#A0522D`, akcent miedź `#B85D43` tylko dla akcji. Nagłówki Oswald, treść Inter.
- Źródłem kolorów i fontów jest `css/base.css`. Używaj zmiennych, nie wpisuj wartości na sztywno.
- Figma ma tylko te widoki. Zajrzyj do niej, gdy je zmieniasz:
  - Rezerwacja: https://www.figma.com/design/DBDDvwlLIe6Vn20yDwBSwl
  - Grafik: https://www.figma.com/design/NylbK3Wwzs9Oqol9LCTphs
- Strona główna nie ma makiety. Jej opis jest w `docs/strona-glowna.md`: przeczytaj go przed zmianą `index.html`.
- Ikony: SVG w kodzie, liniowe, `viewBox="0 0 24 24"`, jak w obecnych plikach.
- Zdjęcia: `frontend/assets/images/`, format `.webp`, z `alt`, `width` i `height`. Tylko z licencją pozwalającą na użycie; źródło dopisz do `frontend/assets/images/ZRODLA.md`.
- Nie wymyślaj opinii klientów, nagród ani roku założenia.

## Skille

- **`frontend-design`**: wczytaj przed projektowaniem nowego widoku lub większą zmianą wyglądu (strona główna, nowa podstrona, nowy panel). Przy drobnych poprawkach CSS nie jest potrzebny.
  - Służy do układu, hierarchii, typografii i dopracowania detali. **Nie zmienia** naszej palety ani fontów: pierwszeństwo mają `css/base.css` i `docs/strona-glowna.md`.
  - Najpierw pokaż krótki plan układu, kod pisz po mojej akceptacji.
- **`playwright-cli`**: używaj do sprawdzania zmian w przeglądarce, zgodnie z listą na końcu tego pliku. Loguj się tylko kontami testowymi z tabeli wyżej.
- Jeśli któregoś skilla nie ma na liście dostępnych, powiedz mi o tym, zamiast go pomijać.

## Zakres z dokumentu projektu (DPU)

Gotowe:
- **Klient:** usługi z cennikiem, wolne terminy, rezerwacja, lista wizyt, anulowanie.
- **Barber:** własny grafik, zapis klienta, zmiana statusu, anulowanie, nieobecności.
- **Admin:** to samo dla całego salonu.

Brakuje, bo **backend nie ma jeszcze endpointów**:
- przekładanie wizyty na inny termin,
- edycja stałego grafiku pracy barbera,
- dodawanie, edycja i usuwanie usług,
- zmiana godzin pracy salonu,
- zarządzanie kontami użytkowników.

Zanim zaczniesz któryś z tych widoków, sprawdź `API_CONTRACT.md` i kontrolery w `src/main/java`. Jeśli endpointu nadal nie ma, powiedz mi o tym. Nie zgaduj adresów.

## Zanim uznasz zadanie za skończone

- Otwórz zmienioną stronę przez `playwright-cli` na szerokościach 360, 768 i 1280 px: bez poziomego przewijania i bez błędów w konsoli. Obejrzyj zrzut ekranu, nie tylko strukturę strony.
- Sprawdź tryb demo i, jeśli backend działa, dane z bazy.
- Przy zmianach logowania lub menu sprawdź wszystkie trzy role.
- Strona ma działać w aktualnym Chrome, Firefox, Edge i Safari.
