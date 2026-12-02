# Kontekst Projektu: Barber Shop Booking System (Backend — Prototyp Etap 2)

## 1. Cel projektu i zakres Etapu 2 (WAŻNE!)
Backend systemu rezerwacji wizyt w salonie barberskim (projekt zespołowy).
- **Aktualny cel:** Przygotowanie **działającego prototypu** na Etap 2 oraz podpięcie go dziś pod **frontend** i **bazę PostgreSQL (Supabase)**.
- **Zasada zakresu (NIE ROBIĆ ZA DUŻO):** To jest **prototyp**, a nie wersja końcowa. Implementujemy wyłącznie kluczowe funkcje logowania, ról oraz obsługi kalendarza (Klient / Fryzjer / Admin). Zaawansowane panele administracyjne (CRUD usług, edycja stałych grafików, raporty) celowo zostawiamy na Etap 3.
- **Kontrakt API:** Nie zmieniamy ścieżek ani nazw pól w istniejących DTO (`AuthDtos`, `BookingDtos`), ponieważ frontend integruje się ze schematem z `/swagger-ui.html`.

## 2. Stack technologiczny
- **Język:** Java 21, Spring Boot 4.0.10 (Maven)
- **Baza danych:** Przejście z H2 na docelową bazę **PostgreSQL (Supabase)** (`spring.jpa.hibernate.ddl-auto=update`). Nie commitujemy haseł do bazy na GitHuba.
- **Bezpieczeństwo:** Spring Security + JWT (`JwtService`, `JwtAuthenticationFilter`), CORS otwarty pod lokalny frontend.

## 3. Architektura i konwencje kodu
Pakiet główny `pl.uni.lodz.barberbooking`:
- `entity` — encje JPA (`User`, `BarberService`, `Appointment`, `SalonWorkingHours`, `BarberSchedule`, `BarberAbsence`) oraz enumy (`Role`, `AppointmentStatus`).
- `repository` — interfejsy `JpaRepository`.
- `dto` — wyłącznie **Java `record`** z adnotacjami walidacji.
- `service` — logika biznesowa i transakcje (`@Transactional`), błędy rzucane przez `ApiException(HttpStatus, message)`.
- `controller` — kontrolery REST pod `/api/...`, autoryzacja przez `@PreAuthorize`.
- `config` — `OpenApiConfig` (Swagger) oraz `DataInitializer` (bezpieczny dla trwałej bazy — ładuje dane testowe tylko gdy tabela użytkowników jest pusta).

### Zasady pisania kodu:
1. Komunikaty błędów i walidacji piszemy **po polsku**.
2. Kontrolery zawsze zwracają DTO (`record`), nigdy encje `@Entity`.
3. Fryzjer jest dostępny tylko w godzinach salonu (`SalonWorkingHours`), zgodnie ze swoim grafikiem (`BarberSchedule`), bez nieobecności (`BarberAbsence`) i bez kolizji z innymi wizytami (`Appointment` != `CANCELLED`).

## 4. Role i funkcje kalendarza w Prototypie (Etap 2)
- **Konta testowe:** `klient@barber.pl` / `klient123` (`CLIENT`), `jan@barber.pl` / `barber123` (`BARBER`), `marek@barber.pl` / `barber123` (`BARBER`), `admin@barber.pl` / `admin123` (`ADMIN`).
- **Klient (`CLIENT`):** logowanie/rejestracja, podgląd wolnych terminów (`/api/slots`), rezerwacja wizyty, lista swoich wizyt (`/api/appointments/my`), anulowanie wizyty.
- **Fryzjer (`BARBER`):** podgląd swojego kalendarza na dany dzień (`/api/appointments/calendar`), zapisanie klienta z ulicy/telefonu, anulowanie wizyty, dodanie własnej blokady/nieobecności w kalendarzu (`BarberAbsence`).
- **Administrator (`ADMIN`):** podgląd kalendarza wybranego fryzjera oraz całego salonu na dany dzień, zapisanie klienta/gościa, anulowanie wizyty, dodanie/usunięcie nieobecności/blokady (`BarberAbsence`) dowolnemu fryzjerowi.

## 5. Najbliższe zadania do wykonania teraz (tylko tyle!)
1. **Podpięcie bazy PostgreSQL (Supabase)** w `application.properties` i weryfikacja połączenia z frontendem (CORS + JWT).
2. **Drobne uzupełnienie kalendarza pod prototyp:**
   - Endpointy do dodawania, podglądu i usuwania nieobecności/blokady czasu (`BarberAbsence`) dla `BARBER` (swoich) i `ADMIN` (wszystkich).
   - Endpoint dla `ADMIN` zwracający kalendarz wszystkich fryzjerów na dany dzień (`GET /api/appointments/calendar/all?date=...`).