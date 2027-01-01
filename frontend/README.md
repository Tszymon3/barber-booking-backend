# Brzytwa — prototyp frontendu (etap 2)

Prototyp systemu rezerwacji wizyt w barber shopie. Czysty HTML, CSS i JavaScript, bez frameworków i bez budowania.

## Uruchomienie

Wystarczy otworzyć `index.html` (strona główna) w przeglądarce. Wygodniej jest jednak uruchomić prosty serwer:

```bash
# z katalogu projektu
python -m http.server 8000
# albo w VS Code: rozszerzenie Live Server
```

Potem wejdź na http://localhost:8000.

## Struktura

```
index.html          strona główna
uslugi.html         usługi i cennik (z bazy)
zespol.html         barberzy i ich najbliższe terminy (z bazy)
kontakt.html        adres, telefon, godziny otwarcia
rezerwacja.html     rezerwacja: usługa → barber → termin → dane → potwierdzenie
moje-wizyty.html    lista wizyt klienta z anulowaniem
grafik.html         panel barbera/administratora: grafik dnia z kolumnami barberów
css/base.css        kolory, typografia, przyciski, kalendarz (wspólne)
css/wspolne.css     menu na telefonie, stopka, cennik, godziny (strony publiczne)
css/start.css, uslugi.css, zespol.css, kontakt.css   style poszczególnych stron
css/rezerwacja.css  style strony rezerwacji
css/grafik.css      style grafiku
css/moje-wizyty.css style listy wizyt
js/api.js           warstwa danych: backend Spring Boot albo tryb demo
js/wspolne.js       menu, stopka i funkcje wspólne dla stron publicznych
js/start.js, uslugi.js, zespol.js, kontakt.js   logika poszczególnych stron
js/login-gate.js    ekran logowania dla grafiku i „Moich wizyt”
js/moje-wizyty.js   logika „Moich wizyt”
js/calendar.js      kalendarz miesiąca w stylu iOS (używany na obu stronach)
js/rezerwacja.js    logika strony rezerwacji
js/grafik.js        logika grafiku
```

## Makiety w Figmie

- Rezerwacja (komponenty, desktop, mobile): https://www.figma.com/design/DBDDvwlLIe6Vn20yDwBSwl
- Grafik salonu (desktop, mobile): https://www.figma.com/design/NylbK3Wwzs9Oqol9LCTphs

| Ekran w Figmie | Gdzie w kodzie |
|---|---|
| 1 Usługa, 2 Barber, 3 Termin | `rezerwacja.html`, kroki 1–3 w `js/rezerwacja.js` |
| 4 Dane / 4 Dane — zalogowany | krok 4 (`renderForm`) |
| Okno logowania / rejestracji (nakładka) | `<dialog id="auth">`, zakładki Logowanie i Nowe konto (`renderAuth`) |
| 5 Sukces | `renderDone` |
| Wersje mobilne | te same pliki, układ zmienia się poniżej 900 i 600 px (`@media` w CSS) |
| Grafik — desktop i mobile (arkusz wizyty) | `grafik.html`, `js/grafik.js`, `css/grafik.css` |

## Paleta (styl „industrialny loft”)

| Rola | Kolor |
|---|---|
| Tło (grafit) | `#1C1E21` |
| Uzupełniający (koniak) | `#A0522D` / `#8B5A2B` |
| Akcent, przyciski akcji (miedź) | `#B85D43` |
| Tekst | `#FFFFFF`, drugorzędny `#B0B3B8` |

Wszystkie kolory są zmiennymi CSS na początku `css/base.css`.

## Połączenie z backendem (barber-booking-backend)

Frontend współpracuje z backendem Spring Boot Szymona (`barber-booking-backend`, kontrakt w jego `API_CONTRACT.md`).

### Jak uruchomić całość

1. **Backend** (Java 21) — w katalogu backendu:
   ```bash
   ./mvnw spring-boot:run        # Windows: mvnw.cmd spring-boot:run
   ```
   Wstaje na `http://localhost:8080` z bazą H2 i kontami testowymi.
2. **Frontend** — otwórz ten folder w VS Code i uruchom **Live Server** (albo `python -m http.server 5500`), potem wejdź na `http://127.0.0.1:5500`.

Strona sama sprawdza przy starcie, czy backend odpowiada (`GET /api/services`):
- **backend działa** → dane z bazy; pod treścią widać „Połączono z backendem salonu”,
- **backend nie działa** → tryb demo na danych testowych (jak wcześniej).

Wymuszenie trybu i adres: `js/api.js` → `API_CONFIG.MODE` (`"auto"`, `"api"`, `"mock"`) i `API_CONFIG.BASE_URL`.

### Konta testowe (z `DataInitializer`)

| Rola | E-mail | Hasło | Co widzi |
|---|---|---|---|
| Klient | `klient@barber.pl` | `klient123` | rezerwacja, „Moje wizyty” |
| Barber | `jan@barber.pl`, `marek@barber.pl` | `barber123` | swój grafik, zapis klienta bez konta |
| Administrator | `admin@barber.pl` | `admin123` | grafik całego salonu |

### Które ekrany używają których endpointów

| Ekran | Endpoint |
|---|---|
| Strona główna, usługi | `GET /api/services` |
| Strona główna, zespół | `GET /api/barbers`, `GET /api/barbers?serviceId=` |
| Krok 1 — usługi | `GET /api/services` |
| Krok 2 — barberzy i „Najbliżej: …” | `GET /api/barbers?serviceId=` (pole `nextAvailableSlot`) |
| Krok 3 — godziny | `GET /api/slots?date=&serviceId=[&barberId=]` |
| Krok 3 — kropki w kalendarzu | `GET /api/slots` dla każdego dnia miesiąca (równolegle; backend nie ma endpointu miesięcznego) |
| Krok 4 — konto | `POST /api/auth/register`, `POST /api/auth/login` (token JWT w `localStorage`) |
| Krok 4 — rezerwacja | `POST /api/appointments` (klient: dla siebie; barber/admin: `guestName` + `guestPhone`) |
| Moje wizyty | `GET /api/appointments/my`, `PATCH /api/appointments/{id}/cancel` |
| Grafik — admin | `GET /api/appointments/calendar/all?date=` |
| Grafik — barber | `GET /api/appointments/calendar?date=` |
| Grafik — zmiana statusu (Klient na miejscu, W trakcie, Zakończona) | `PATCH /api/appointments/{id}/status` |
| Grafik — anulowanie | `PATCH /api/appointments/{id}/cancel` |
| Grafik — nieobecności (lista) | `GET /api/absences` (barber: swoje, admin: wszystkie) |
| Grafik — dodanie nieobecności | `POST /api/absences` (admin podaje `barberId`, barber nie) |
| Grafik — usunięcie nieobecności | `DELETE /api/absences/{id}` |

### Zasady, które wynikają z backendu

- **Rezerwacja wymaga konta.** Niezalogowany klient w kroku 4 zakłada konto (imię i nazwisko jako dwa słowa, hasło min. 6 znaków) albo się loguje.
- **Barber i admin** mogą zarezerwować wizytę z tej samej strony — w kroku 4 wpisują dane klienta bez konta.
- **Grafik** wymaga logowania barbera lub admina; klient dostaje komunikat o braku dostępu. Link „Grafik salonu” widzą tylko te role.
- **Klient anuluje** najpóźniej 2 godziny przed wizytą — komunikat przychodzi z backendu.
- **Nieobecności (urlop, przerwa)** dodaje się w grafiku przyciskiem „Nieobecność” albo „Dodaj” w lewym panelu. Barber dodaje je tylko sobie, admin dowolnemu barberowi. W tym czasie backend nie pokazuje wolnych terminów u tego barbera i odrzuca rezerwacje.
- **Nieobecność nie odwołuje wizyt**, które już są w tym czasie zarezerwowane. Frontend przed zapisem sprawdza grafik (do 2 miesięcy do przodu) i pokazuje listę takich wizyt; zapis wymaga wtedy drugiego kliknięcia „Dodaj mimo to”.
- **Zajęty termin (409)** — strona wraca do wyboru godziny, pokazuje komunikat i pobiera godziny od nowa.
- **Statusy wizyt** ustawia barber albo admin w grafiku: Potwierdzona → Klient na miejscu → W trakcie → Zakończona. Zakończonej i anulowanej nie da się już zmienić. Backend nazywa „W trakcie” `IN_PROGRESS`, a frontend `IN_SERVICE` — tłumaczy to `js/api.js`.
- **Klient nie anuluje** wizyty, gdy jest już na miejscu albo usługa trwa.
- Wszystkie błędy pokazujemy z pola `message` odpowiedzi backendu (po polsku).

### Czego brakuje w backendzie (do ustalenia z Szymonem)

- **`GET /api/auth/me`** — logowanie nie zwraca telefonu, więc karta klienta w kroku 4 pokazuje tylko imię i e-mail.
- **Wolne terminy dla całego miesiąca** — jeden endpoint zamiast ~30 zapytań do `/api/slots`.
- **Blokady czasu (`/api/absences`)** są w backendzie, ale nie mają jeszcze ekranu we frontendzie (etap 3).

## Tryb demo (bez backendu)

W trybie testowym wizyty są generowane losowo, ale dla danego dnia zawsze tak samo. Rezerwacje zrobione na stronie i zmiany statusów zapisują się w `localStorage` przeglądarki, więc widać je w grafiku. Wyczyszczenie danych strony w przeglądarce przywraca stan początkowy.
