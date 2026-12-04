# Instrukcja API dla Frontendu (HTML / CSS / JS)

Krótki przewodnik po backendzie salonu barberskiego — ułożony dokładnie pod ekrany w aplikacji.

---

## 1. Jak uruchomić i się połączyć

- **Adres backendu:** `http://localhost:8080`
- **Baza danych:** H2 w pamięci — **ładuje się sama przy starcie aplikacji** (nie trzeba niczego instalować ani konfigurować; po restarcie backendu wracają czyste dane startowe).
- **CORS:** Otwarty — możesz odpalać frontend przez Live Server (`127.0.0.1:5500`), `localhost` albo otwierać plik `.html` prosto z dysku.

**Gotowe konta testowe (stworzone automatycznie przy starcie):**
- **Klient (`CLIENT`):** `klient@barber.pl` / `klient123`
- **Fryzjer 1 (`BARBER`):** `jan@barber.pl` / `barber123`
- **Fryzjer 2 (`BARBER`):** `marek@barber.pl` / `barber123`
- **Admin (`ADMIN`):** `admin@barber.pl` / `admin123`

*(Godziny pracy salonu na start: pon.–pt. 09:00–19:00, sob. 09:00–15:00, niedziela zamknięte. Wszystkie komunikaty błędów wracają po polsku w polu `message`.)*

---

## 2. Ekran: Logowanie i Rejestracja

Z odpowiedzi po logowaniu lub rejestracji zapisz `token` (do wysyłania w nagłówku `Authorization`) oraz `role` (`"CLIENT"`, `"BARBER"` albo `"ADMIN"`), żeby wiedzieć, które zakładki i ekrany pokazać użytkownikowi.

### Logowanie
- **Metoda i URL:** `POST /api/auth/login`
- **Kto ma dostęp:** każdy (bez tokena)
- **JSON do wysłania:**
```json
{
  "email": "klient@barber.pl",
  "password": "klient123"
}
```
- **JSON, który wróci:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "userId": 4,
  "firstName": "Adam",
  "lastName": "Kliencki",
  "email": "klient@barber.pl",
  "role": "CLIENT"
}
```

### Rejestracja (nowy klient)
- **Metoda i URL:** `POST /api/auth/register`
- **Kto ma dostęp:** każdy (bez tokena)
- **JSON do wysłania:**
```json
{
  "firstName": "Tomasz",
  "lastName": "Zieliński",
  "email": "tomasz@example.com",
  "phone": "600123456",
  "password": "haslo123"
}
```
- **JSON, który wróci:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "userId": 5,
  "firstName": "Tomasz",
  "lastName": "Zieliński",
  "email": "tomasz@example.com",
  "role": "CLIENT"
}
```

---

## 3. Ekran: Rezerwacja wizyty (Klient)

### Krok 1: Pobranie listy usług (z opcjonalnym filtrem kategorii i wyszukiwarką)
- **Metoda i URL:** `GET /api/services` *(opcjonalnie: `?category=Strzyżenie&search=broda`)*
- **Kto ma dostęp:** każdy (bez tokena)
- **JSON, który wróci:**
```json
[
  {
    "id": 1,
    "name": "Strzyżenie męskie",
    "description": "Klasyczne strzyżenie + mycie głowy i stylizacja",
    "category": "Strzyżenie",
    "price": 80.00,
    "durationMinutes": 30
  },
  {
    "id": 2,
    "name": "Combo (Włosy + Broda)",
    "description": "Kompleksowe strzyżenie włosów oraz trymowanie brody",
    "category": "Kombo",
    "price": 130.00,
    "durationMinutes": 60
  }
]
```

### Krok 2: Pobranie listy barberów z najbliższym wolnym terminem
Lista wraca już posortowana — na górze są barberzy z najszybszym wolnym terminem.
- **Metoda i URL:** `GET /api/barbers` *(opcjonalnie: `?serviceId=1` — wtedy szuka terminu pod długość tej usługi)*
- **Kto ma dostęp:** każdy (bez tokena)
- **JSON, który wróci:**
```json
[
  {
    "id": 2,
    "firstName": "Jan",
    "lastName": "Kowalski",
    "nextAvailableSlot": "2026-12-03T09:00:00"
  },
  {
    "id": 3,
    "firstName": "Marek",
    "lastName": "Nowak",
    "nextAvailableSlot": "2026-12-03T09:15:00"
  }
]
```

### Krok 3: Pobranie wolnych godzin (co 15 minut)
- **Metoda i URL:** `GET /api/slots?date=2026-12-03&serviceId=1` *(opcjonalnie: `&barberId=2` — bez tego zwraca godziny dla opcji „Dowolny fryzjer”)*
- **Kto ma dostęp:** każdy (bez tokena)
- **JSON, który wróci:**
```json
[
  {
    "startTime": "09:00:00",
    "endTime": "09:30:00",
    "availableBarberIds": [2, 3]
  },
  {
    "startTime": "09:15:00",
    "endTime": "09:45:00",
    "availableBarberIds": [2, 3]
  }
]
```

### Krok 4: Wysłanie rezerwacji
- **Metoda i URL:** `POST /api/appointments`
- **Kto ma dostęp:** zalogowany użytkownik (`CLIENT`, `BARBER`, `ADMIN`)
- **JSON do wysłania:**
```json
{
  "serviceId": 1,
  "barberId": null,
  "startTime": "2026-12-03T10:15:00",
  "notes": "Proszę krótko po bokach"
}
```
*(Ustaw `barberId: null`, jeśli klient wybrał „Dowolny fryzjer”. Pole `notes` jest opcjonalne.)*
- **JSON, który wróci:**
```json
{
  "id": 1,
  "startTime": "2026-12-03T10:15:00",
  "endTime": "2026-12-03T10:45:00",
  "durationMinutes": 30,
  "status": "CONFIRMED",
  "serviceId": 1,
  "serviceName": "Strzyżenie męskie",
  "servicePrice": 80.00,
  "barberId": 2,
  "barberName": "Jan Kowalski",
  "clientName": "Adam Kliencki",
  "clientPhone": "500000004",
  "notes": "Proszę krótko po bokach"
}
```

### Lista moich wizyt (zakładka „Moje wizyty”)
- **Metoda i URL:** `GET /api/appointments/my`
- **Kto ma dostęp:** tylko `CLIENT`
- **JSON, który wróci:**
```json
[
  {
    "id": 1,
    "startTime": "2026-12-03T10:15:00",
    "endTime": "2026-12-03T10:45:00",
    "durationMinutes": 30,
    "status": "CONFIRMED",
    "serviceId": 1,
    "serviceName": "Strzyżenie męskie",
    "servicePrice": 80.00,
    "barberId": 2,
    "barberName": "Jan Kowalski",
    "clientName": "Adam Kliencki",
    "clientPhone": "500000004",
    "notes": "Proszę krótko po bokach"
  }
]
```

### Anulowanie wizyty
- **Metoda i URL:** `PATCH /api/appointments/{id}/cancel`
- **Kto ma dostęp:** `CLIENT` (tylko swoje wizyty ze statusem `CONFIRMED`, najpóźniej 2h przed startem — nie można anulować `ARRIVED` ani `IN_PROGRESS`), `BARBER` (tylko wizyty u siebie), `ADMIN` (każdą)
- **JSON, który wróci:**
```json
{
  "id": 1,
  "startTime": "2026-12-03T10:15:00",
  "endTime": "2026-12-03T10:45:00",
  "durationMinutes": 30,
  "status": "CANCELLED",
  "serviceId": 1,
  "serviceName": "Strzyżenie męskie",
  "servicePrice": 80.00,
  "barberId": 2,
  "barberName": "Jan Kowalski",
  "clientName": "Adam Kliencki",
  "clientPhone": "500000004",
  "notes": "Proszę krótko po bokach"
}
```

---

## 4. Ekran: Kalendarz Fryzjera (tylko BARBER)

### Pobranie swojego grafiku na dany dzień
Backend sam rozpoznaje fryzjera po tokenie — nie trzeba wysyłać `barberId`.
- **Metoda i URL:** `GET /api/appointments/calendar?date=2026-12-03`
- **Kto ma dostęp:** `BARBER` (widzi wyłącznie swój grafik)
- **JSON, który wróci:**
```json
[
  {
    "id": 1,
    "startTime": "2026-12-03T10:15:00",
    "endTime": "2026-12-03T10:45:00",
    "durationMinutes": 30,
    "status": "CONFIRMED",
    "serviceId": 1,
    "serviceName": "Strzyżenie męskie",
    "servicePrice": 80.00,
    "barberId": 2,
    "barberName": "Jan Kowalski",
    "clientName": "Adam Kliencki",
    "clientPhone": "500000004",
    "notes": "Proszę krótko po bokach"
  }
]
```

### Dopisanie klienta z telefonu lub z ulicy (bez konta)
- **Metoda i URL:** `POST /api/appointments`
- **Kto ma dostęp:** `BARBER`, `ADMIN`
- **JSON do wysłania:**
```json
{
  "serviceId": 1,
  "barberId": 2,
  "startTime": "2026-12-03T11:30:00",
  "guestName": "Piotr Nowak",
  "guestPhone": "501202303",
  "notes": "Zapisał się telefonicznie"
}
```
- **JSON, który wróci:**
```json
{
  "id": 2,
  "startTime": "2026-12-03T11:30:00",
  "endTime": "2026-12-03T12:00:00",
  "durationMinutes": 30,
  "status": "CONFIRMED",
  "serviceId": 1,
  "serviceName": "Strzyżenie męskie",
  "servicePrice": 80.00,
  "barberId": 2,
  "barberName": "Jan Kowalski",
  "clientName": "Piotr Nowak",
  "clientPhone": "501202303",
  "notes": "Zapisał się telefonicznie"
}
```

### Zmiana statusu wizyty z poziomu grafiku
- **Metoda i URL:** `PATCH /api/appointments/{id}/status`
- **Kto ma dostęp:** `BARBER` (tylko wizyty u siebie), `ADMIN` (każdą wizytę)
- **JSON do wysłania:**
```json
{
  "status": "ARRIVED"
}
```
- **JSON, który wróci:**
```json
{
  "id": 1,
  "startTime": "2026-12-03T10:15:00",
  "endTime": "2026-12-03T10:45:00",
  "durationMinutes": 30,
  "status": "ARRIVED",
  "serviceId": 1,
  "serviceName": "Strzyżenie męskie",
  "servicePrice": 80.00,
  "barberId": 2,
  "barberName": "Jan Kowalski",
  "clientName": "Adam Kliencki",
  "clientPhone": "500000004",
  "notes": "Proszę krótko po bokach"
}
```
*(Wszystkie 5 dostępnych wartości pola `status`:*
- *`CONFIRMED` — potwierdzona (domyślny status po rezerwacji)*
- *`ARRIVED` — klient na miejscu*
- *`IN_PROGRESS` — w trakcie*
- *`COMPLETED` — zakończona*
- *`CANCELLED` — anulowana (jako jedyna zwalnia termin w kalendarzu)*

*Uwaga: nie można już zmienić statusu wizyty, która ma status `CANCELLED` albo `COMPLETED`.)*

### Dodanie własnej blokady czasu / nieobecności
- **Metoda i URL:** `POST /api/absences`
- **Kto ma dostęp:** `BARBER` (dodaje wyłącznie sobie — `barberId` może być `null`)
- **JSON do wysłania:**
```json
{
  "barberId": null,
  "startTime": "2026-12-04T12:00:00",
  "endTime": "2026-12-04T13:30:00",
  "reason": "Przerwa obiadowa"
}
```
- **JSON, który wróci:**
```json
{
  "id": 1,
  "barberId": 2,
  "barberName": "Jan Kowalski",
  "startTime": "2026-12-04T12:00:00",
  "endTime": "2026-12-04T13:30:00",
  "reason": "Przerwa obiadowa"
}
```

### Lista swoich blokad
- **Metoda i URL:** `GET /api/absences`
- **Kto ma dostęp:** `BARBER` (widzi wyłącznie swoje blokady)
- **JSON, który wróci:**
```json
[
  {
    "id": 1,
    "barberId": 2,
    "barberName": "Jan Kowalski",
    "startTime": "2026-12-04T12:00:00",
    "endTime": "2026-12-04T13:30:00",
    "reason": "Przerwa obiadowa"
  }
]
```

### Usunięcie blokady
- **Metoda i URL:** `DELETE /api/absences/{id}`
- **Kto ma dostęp:** `BARBER` (tylko swoje), `ADMIN` (każdą)
- **JSON, który wróci:** brak treści (status `204 No Content`)

---

## 5. Ekran: Grafik Salonu (tylko ADMIN)

### Kalendarz całego salonu na dany dzień (wszyscy fryzjerzy razem)
- **Metoda i URL:** `GET /api/appointments/calendar/all?date=2026-12-03`
- **Kto ma dostęp:** wyłącznie `ADMIN`
- **JSON, który wróci:**
```json
[
  {
    "id": 1,
    "startTime": "2026-12-03T10:15:00",
    "endTime": "2026-12-03T10:45:00",
    "durationMinutes": 30,
    "status": "CONFIRMED",
    "serviceId": 1,
    "serviceName": "Strzyżenie męskie",
    "servicePrice": 80.00,
    "barberId": 2,
    "barberName": "Jan Kowalski",
    "clientName": "Adam Kliencki",
    "clientPhone": "500000004",
    "notes": "Proszę krótko po bokach"
  }
]
```

### Kalendarz jednego wybranego fryzjera
- **Metoda i URL:** `GET /api/appointments/calendar?barberId=2&date=2026-12-03`
- **Kto ma dostęp:** `ADMIN`
- **JSON, który wróci:** tablica wizyt w takim samym formacie jak wyżej.

### Zmiana statusu dowolnej wizyty
- **Metoda i URL:** `PATCH /api/appointments/{id}/status`
- **Kto ma dostęp:** `ADMIN` (dla dowolnego fryzjera)
- **JSON do wysłania:** `{ "status": "IN_PROGRESS" }` *(wartości: `CONFIRMED`, `ARRIVED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`)*
- **JSON, który wróci:** zaktualizowany obiekt wizyty (jak w sekcji 4).

### Zarządzanie blokadami (dla dowolnego fryzjera)
- **Dodanie blokady:** `POST /api/absences` — dostęp: `ADMIN`
  - **JSON do wysłania:**
  ```json
  {
    "barberId": 2,
    "startTime": "2026-12-05T09:00:00",
    "endTime": "2026-12-05T19:00:00",
    "reason": "Urlop"
  }
  ```
  - **JSON, który wróci:**
  ```json
  {
    "id": 2,
    "barberId": 2,
    "barberName": "Jan Kowalski",
    "startTime": "2026-12-05T09:00:00",
    "endTime": "2026-12-05T19:00:00",
    "reason": "Urlop"
  }
  ```
- **Lista wszystkich blokad (lub jednego fryzjera):** `GET /api/absences` *(opcjonalnie: `?barberId=2`)* — dostęp: `ADMIN`
  - **JSON, który wróci:** tablica blokad w formacie jak wyżej.
- **Usunięcie dowolnej blokady:** `DELETE /api/absences/{id}` — dostęp: `ADMIN`
  - **JSON, który wróci:** brak treści (status `204 No Content`).

---

## 6. Gotowa ściągawka JavaScript (`fetch`)

### Przykład 1: Logowanie i zapisanie tokena w `localStorage`
```javascript
async function login(email, password) {
  const res = await fetch("http://localhost:8080/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });

  const data = await res.json();
  if (!res.ok) {
    alert(data.message);
    return;
  }

  localStorage.setItem("token", data.token);
  localStorage.setItem("role", data.role);
  localStorage.setItem("userId", data.userId);
}
```

### Przykład 2: Wysłanie zapytania z tokenem (`Authorization: Bearer ...`)
```javascript
async function getSalonCalendar(date) {
  const token = localStorage.getItem("token");

  const res = await fetch(`http://localhost:8080/api/appointments/calendar/all?date=${date}`, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${token}`
    }
  });

  const data = await res.json();
  if (!res.ok) {
    alert(data.message || "Brak dostępu");
    return [];
  }

  return data;
}
```
