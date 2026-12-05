/* =========================================================================
   api.js — warstwa danych.

   Strona sama sprawdza, czy działa backend Spring Boot (barber-booking-backend):
   - backend odpowiada  → wszystko idzie do prawdziwego API (baza H2/PostgreSQL),
   - backend nie działa → strona przechodzi w tryb demo na danych testowych.
   Wymuszenie trybu: API_CONFIG.MODE = "api" albo "mock".

   Kontrakt API: barber-booking-backend/API_CONTRACT.md (Szymon).
   Reszta aplikacji korzysta tylko z obiektu `Api` na dole pliku.
   ========================================================================= */

const API_CONFIG = {
  MODE: "auto",                          // "auto" | "api" | "mock"
  BASE_URL: "http://localhost:8080/api", // adres backendu
  DETECT_TIMEOUT_MS: 2500,               // ile czekamy na backend przy starcie
};

/* ---------- Dane salonu (takie same godziny ma backend w DataInitializer) ---------- */

const SALON = {
  name: "Brzytwa",
  tagline: "Barber Loft",
  address: "ul. Piotrkowska 112, Łódź",
  phone: "+48 600 123 456",
  // 0 = niedziela ... 6 = sobota; null = nieczynne
  hours: { 0: null, 1: [9, 19], 2: [9, 19], 3: [9, 19], 4: [9, 19], 5: [9, 19], 6: [9, 15] },
};

const STATUSES = {
  CONFIRMED: "Potwierdzona",
  ARRIVED: "Klient na miejscu",
  IN_SERVICE: "W trakcie",
  COMPLETED: "Zakończona",
  CANCELLED: "Anulowana",
};

const ROLE_LABELS = { CLIENT: "Klient", BARBER: "Barber", ADMIN: "Administrator" };

/* ---------- Pomocnicze: daty i czas ---------- */

const pad2 = (n) => String(n).padStart(2, "0");
const toISODate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const fromISODate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const toHHMM = (min) => `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`;
const nowMinutes = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };

function openingHours(dateISO) {
  return SALON.hours[fromISODate(dateISO).getDay()];
}

/* Status do wyświetlenia. Z backendem pokazujemy dokładnie status z bazy
   (ustawia go barber w grafiku). W trybie demo wizyty testowe nie mają
   prawdziwych statusów, więc „W trakcie” i „Zakończona” wyliczamy z godziny. */
function displayStatus(b) {
  if (b.status !== "CONFIRMED" || impl === ApiBackend) return b.status;
  const today = toISODate(new Date());
  if (b.date < today) return "COMPLETED";
  if (b.date > today) return "CONFIRMED";
  const start = toMin(b.time), end = start + b.durationMin, now = nowMinutes();
  if (end <= now) return "COMPLETED";
  if (start <= now) return "IN_SERVICE";
  return "CONFIRMED";
}

/* ---------- Pamięć przeglądarki ---------- */

const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(value)); } catch { /* brak dostępu */ }
  },
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const apiError = (message, status, fieldErrors) => Object.assign(new Error(message), { status, fieldErrors });

function splitName(full) {
  const parts = full.trim().split(/\s+/);
  return { firstName: parts[0] || "", lastName: parts.slice(1).join(" ") };
}
const initialsOf = (name) => name.split(/\s+/).filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

/* =========================================================================
   TRYB API — prawdziwy backend
   ========================================================================= */

const SESSION_KEY = "brzytwa.api.session"; // { token, user }

async function http(path, { method = "GET", body, signal } = {}) {
  const session = store.get(SESSION_KEY, null);
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;

  let res;
  try {
    res = await fetch(API_CONFIG.BASE_URL + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal });
  } catch {
    throw apiError("Brak połączenia z serwerem. Sprawdź, czy backend działa (localhost:8080).", 0);
  }
  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch { /* pusta odpowiedź */ }
  if (!res.ok) {
    if (res.status === 401 && session) store.set(SESSION_KEY, null); // token wygasł
    const fieldMsg = data?.errors ? Object.values(data.errors).join(" ") : "";
    throw apiError(fieldMsg || data?.message || `Błąd serwera (${res.status})`, res.status, data?.errors || null);
  }
  return data;
}

/* --- mapowanie DTO z backendu na obiekty używane przez strony --- */
// Backend nazywa „W trakcie” IN_PROGRESS, frontend (CSS, filtry) używa IN_SERVICE.
const statusFromApi = (s) => (s === "IN_PROGRESS" ? "IN_SERVICE" : s);
const statusToApi = (s) => (s === "IN_SERVICE" ? "IN_PROGRESS" : s);
const mapService = (s) => ({
  id: s.id, category: s.category || "Inne", name: s.name, description: s.description || "",
  durationMin: s.durationMinutes, price: Number(s.price),
});
const mapBarber = (b) => {
  const name = `${b.firstName} ${b.lastName}`.trim();
  return { id: b.id, name, role: "Barber", initials: initialsOf(name), daysOff: [], nextAvailableSlot: b.nextAvailableSlot || null };
};
const mapAppointment = (a) => ({
  id: a.id,
  date: a.startTime.slice(0, 10),
  time: a.startTime.slice(11, 16),
  durationMin: a.durationMinutes,
  serviceId: a.serviceId, serviceName: a.serviceName, price: Number(a.servicePrice),
  barberId: a.barberId, barberName: a.barberName,
  client: { name: a.clientName || "Gość", phone: a.clientPhone || "" },
  note: a.notes || "",
  status: statusFromApi(a.status),
});
// Nieobecność / blokada czasu barbera. start i end jako "YYYY-MM-DDTHH:MM" (koniec bez wliczenia).
const mapAbsence = (a) => ({
  id: a.id, barberId: a.barberId, barberName: a.barberName || "",
  start: String(a.startTime).slice(0, 16), end: String(a.endTime).slice(0, 16),
  reason: a.reason || "",
});
const mapAuth = (r, extra = {}) => ({
  id: r.userId, firstName: r.firstName, lastName: r.lastName,
  name: `${r.firstName} ${r.lastName}`.trim(), email: r.email, role: r.role,
  phone: extra.phone || null,
});

const apiCache = { slots: new Map(), barbers: new Map() };
const clearSlotCache = () => { apiCache.slots.clear(); apiCache.barbers.clear(); };

function apiSlots(serviceId, barberId, date) {
  const key = `${serviceId}|${barberId}|${date}`;
  if (!apiCache.slots.has(key)) {
    const q = new URLSearchParams({ date, serviceId });
    if (barberId !== "any") q.set("barberId", barberId);
    const p = http(`/slots?${q}`).then((list) => list.map((s) => ({ time: s.startTime.slice(0, 5), barberIds: s.availableBarberIds })));
    p.catch(() => apiCache.slots.delete(key));
    apiCache.slots.set(key, p);
  }
  return apiCache.slots.get(key);
}

function apiBarbers(serviceId) {
  const key = serviceId ?? "none";
  if (!apiCache.barbers.has(key)) {
    const p = http(`/barbers${serviceId ? `?serviceId=${serviceId}` : ""}`).then((l) => l.map(mapBarber));
    p.catch(() => apiCache.barbers.delete(key));
    apiCache.barbers.set(key, p);
  }
  return apiCache.barbers.get(key);
}

const ApiBackend = {
  async getServices() { return (await http("/services")).map(mapService); },

  async getBarbers() { return apiBarbers(null); },

  async getAvailability({ serviceId, barberId, date }) {
    return (await apiSlots(serviceId, barberId, date)).map((s) => s.time);
  },

  // Backend nie ma endpointu „cały miesiąc”, więc pytamy o każdy dzień osobno (równolegle).
  async getMonthAvailability({ serviceId, barberId, month }) {
    const [y, m] = month.split("-").map(Number);
    const count = new Date(y, m, 0).getDate();
    const today = toISODate(new Date());
    const days = {};
    const jobs = [];
    for (let d = 1; d <= count; d++) {
      const iso = `${y}-${pad2(m)}-${pad2(d)}`;
      if (iso < today || openingHours(iso) === null) { days[iso] = 0; continue; }
      jobs.push(apiSlots(serviceId, barberId, iso).then((s) => { days[iso] = s.length; }).catch(() => { days[iso] = 0; }));
    }
    await Promise.all(jobs);
    return days;
  },

  async getNextFree({ serviceId, barberId }) {
    const list = await apiBarbers(serviceId);
    const slots = (barberId === "any" ? list : list.filter((b) => b.id === barberId)).map((b) => b.nextAvailableSlot).filter(Boolean).sort();
    return slots.length ? { date: slots[0].slice(0, 10), time: slots[0].slice(11, 16) } : null;
  },

  async register({ name, phone, email, password }) {
    const { firstName, lastName } = splitName(name);
    const r = await http("/auth/register", { method: "POST", body: { firstName, lastName, email: email.trim(), phone: phone.replace(/\s+/g, ""), password } });
    const user = mapAuth(r, { phone: phone.trim() });
    store.set(SESSION_KEY, { token: r.token, user });
    return user;
  },

  async login({ email, password }) {
    const r = await http("/auth/login", { method: "POST", body: { email: email.trim(), password } });
    const user = mapAuth(r);
    store.set(SESSION_KEY, { token: r.token, user });
    return user;
  },

  async logout() { store.set(SESSION_KEY, null); },

  async currentUser() { return store.get(SESSION_KEY, null)?.user || null; },

  // Klient rezerwuje dla siebie (token). Barber/admin zapisuje gościa (imię + telefon).
  async createBooking({ serviceId, barberId, date, time, client, note }) {
    const user = await this.currentUser();
    if (!user) throw apiError("Zaloguj się albo załóż konto, żeby zarezerwować wizytę.", 401);
    const body = { serviceId, barberId: barberId === "any" ? null : barberId, startTime: `${date}T${time}:00`, notes: note || null };
    if (user.role !== "CLIENT") { body.guestName = client.name; body.guestPhone = client.phone; }
    try {
      const r = await http("/appointments", { method: "POST", body });
      return mapAppointment(r);
    } finally {
      clearSlotCache(); // terminy się zmieniły (albo ktoś zajął nasz) — pobierz je od nowa
    }
  },

  async getMyBookings() { return (await http("/appointments/my")).map(mapAppointment); },

  async cancelBooking(id) {
    const r = await http(`/appointments/${id}/cancel`, { method: "PATCH" });
    clearSlotCache();
    return mapAppointment(r);
  },

  // Kolumny grafiku: admin widzi wszystkich barberów, barber tylko siebie.
  async getStaffBarbers() {
    const user = await this.currentUser();
    const all = await apiBarbers(null);
    return user?.role === "BARBER" ? all.filter((b) => b.id === user.id) : all;
  },

  async getBookings({ date }) {
    const user = await this.currentUser();
    const path = user?.role === "ADMIN" ? `/appointments/calendar/all?date=${date}` : `/appointments/calendar?date=${date}`;
    return (await http(path)).map(mapAppointment);
  },

  // PATCH /api/appointments/{id}/status — barber (swoje wizyty) i admin (każdą)
  async updateStatus(id, status) {
    const r = await http(`/appointments/${id}/status`, { method: "PATCH", body: { status: statusToApi(status) } });
    if (status === "CANCELLED") clearSlotCache();
    return mapAppointment(r);
  },

  /* --- Nieobecności (urlop, przerwa itp.) — /api/absences, tylko BARBER i ADMIN ---
     Barber widzi i dodaje tylko swoje (barberId pomijamy), admin wszystkie (barberId wymagany). */
  async getAbsences({ barberId } = {}) {
    const q = barberId ? `?barberId=${barberId}` : "";
    return (await http(`/absences${q}`)).map(mapAbsence);
  },

  async createAbsence({ barberId, start, end, reason }) {
    const user = await this.currentUser();
    const body = { startTime: `${start}:00`, endTime: `${end}:00`, reason: reason || null };
    if (user?.role === "ADMIN") body.barberId = barberId;
    const r = await http("/absences", { method: "POST", body });
    clearSlotCache(); // wolne terminy się zmieniły
    return mapAbsence(r);
  },

  async deleteAbsence(id) {
    await http(`/absences/${id}`, { method: "DELETE" });
    clearSlotCache();
  },
};

/* =========================================================================
   TRYB DEMO — dane testowe w przeglądarce (gdy backend nie działa)
   ========================================================================= */

const MOCK_SERVICES = [
  { id: 1, category: "Strzyżenie", name: "Strzyżenie klasyczne", description: "Konsultacja, strzyżenie nożyczkami i maszynką, mycie oraz stylizacja.", durationMin: 45, price: 55 },
  { id: 2, category: "Strzyżenie", name: "Skin fade", description: "Cieniowanie od zera z precyzyjnym przejściem i wykończeniem brzytwą.", durationMin: 60, price: 70 },
  { id: 3, category: "Strzyżenie", name: "Strzyżenie maszynką", description: "Jedna długość na całej głowie, konturowanie karku i baków.", durationMin: 30, price: 40 },
  { id: 4, category: "Strzyżenie", name: "Strzyżenie długich włosów", description: "Dla włosów dłuższych niż 10 cm, z myciem i suszeniem.", durationMin: 60, price: 75 },
  { id: 5, category: "Strzyżenie", name: "Strzyżenie dziecięce", description: "Dla dzieci do 12 lat.", durationMin: 30, price: 40 },
  { id: 6, category: "Broda", name: "Trymowanie brody", description: "Nadanie kształtu, wyrównanie długości i olejek do brody.", durationMin: 30, price: 40 },
  { id: 7, category: "Broda", name: "Golenie brzytwą", description: "Tradycyjne golenie z gorącym ręcznikiem i pielęgnacją po goleniu.", durationMin: 45, price: 60 },
  { id: 8, category: "Broda", name: "Konturowanie brody", description: "Szybkie odświeżenie linii policzków i szyi.", durationMin: 20, price: 30 },
  { id: 9, category: "Pakiety", name: "Strzyżenie + broda", description: "Strzyżenie klasyczne i trymowanie brody podczas jednej wizyty.", durationMin: 75, price: 90 },
  { id: 10, category: "Pakiety", name: "Ojciec i syn", description: "Strzyżenie dla dwóch osób, jedna po drugiej.", durationMin: 75, price: 85 },
  { id: 11, category: "Pakiety", name: "Pełen rytuał", description: "Strzyżenie, broda, golenie brzytwą, gorący ręcznik i stylizacja.", durationMin: 105, price: 130 },
  { id: 12, category: "Dodatki", name: "Koloryzacja brody", description: "Odsiwianie lub wyrównanie koloru brody.", durationMin: 30, price: 45 },
  { id: 13, category: "Dodatki", name: "Mycie i stylizacja", description: "Mycie, masaż głowy i stylizacja wybranym kosmetykiem.", durationMin: 15, price: 20 },
];

const MOCK_BARBERS = [
  { id: 1, name: "Kuba Nowak", role: "Master barber", initials: "KN", daysOff: [] },
  { id: 2, name: "Marek Wiśniewski", role: "Senior barber", initials: "MW", daysOff: [] },
  { id: 3, name: "Ola Zielińska", role: "Barberka", initials: "OZ", daysOff: [1] }, // wolne w poniedziałki
];

const MOCK_CLIENTS = [
  "Adam Kowalski", "Piotr Lewandowski", "Tomasz Wójcik", "Michał Kamiński", "Paweł Zając",
  "Krzysztof Szymański", "Łukasz Woźniak", "Mateusz Dąbrowski", "Jakub Kozłowski", "Bartosz Jankowski",
  "Kamil Mazur", "Szymon Krawczyk", "Filip Piotrowski", "Wojciech Grabowski", "Dawid Pawłowski",
];

const memory = {
  created: store.get("brzytwa.bookings", []),
  overrides: store.get("brzytwa.overrides", {}),
  users: store.get("brzytwa.users", []),
  session: store.get("brzytwa.session", null),
  absences: store.get("brzytwa.absences", []),
};

// Część dnia (w minutach od północy), którą zajmują nieobecności barbera: [[od, do], ...]
function absenceRangesForDay(absences, barberId, dateISO) {
  const dayStart = `${dateISO}T00:00`;
  const next = fromISODate(dateISO); next.setDate(next.getDate() + 1);
  const dayEnd = `${toISODate(next)}T00:00`;
  return absences
    .filter((a) => a.barberId === barberId && a.start < dayEnd && a.end > dayStart)
    .map((a) => [a.start <= dayStart ? 0 : toMin(a.start.slice(11)), a.end >= dayEnd ? 24 * 60 : toMin(a.end.slice(11))]);
}

async function hashPassword(password) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("brzytwa:" + password));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return "plain:" + password; // przeglądarka bez crypto.subtle
  }
}
const publicUser = (u) => (u ? { id: u.id, name: u.name, ...splitName(u.name), phone: u.phone, email: u.email, role: u.role || "CLIENT" } : null);

function seededRandom(seedText) {
  let h = 2166136261;
  for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function barberWorks(barber, dateISO) {
  return openingHours(dateISO) !== null && !(barber.daysOff || []).includes(fromISODate(dateISO).getDay());
}

const enrich = (b) => {
  const s = MOCK_SERVICES.find((x) => x.id === b.serviceId);
  const br = MOCK_BARBERS.find((x) => x.id === b.barberId);
  return { ...b, durationMin: s.durationMin, serviceName: s.name, price: s.price, barberName: br?.name || "" };
};

const generatedCache = {};
function generatedBookings(dateISO) {
  if (generatedCache[dateISO]) return generatedCache[dateISO];
  const list = [];
  const hours = openingHours(dateISO);
  if (hours) {
    for (const barber of MOCK_BARBERS) {
      if (!barberWorks(barber, dateISO)) continue;
      const rnd = seededRandom(dateISO + "#" + barber.id);
      let t = hours[0] * 60 + Math.floor(rnd() * 3) * 15;
      let n = 0;
      while (true) {
        const service = MOCK_SERVICES[Math.floor(rnd() * MOCK_SERVICES.length)];
        if (t + service.durationMin > hours[1] * 60) break;
        if (rnd() < 0.62) {
          list.push({
            id: `G-${dateISO.replaceAll("-", "")}-${barber.id}${pad2(++n)}`,
            date: dateISO, time: toHHMM(t), serviceId: service.id, barberId: barber.id,
            client: { name: MOCK_CLIENTS[Math.floor(rnd() * MOCK_CLIENTS.length)], phone: `+48 5${Math.floor(rnd() * 90 + 10)} ${Math.floor(rnd() * 900 + 100)} ${Math.floor(rnd() * 900 + 100)}` },
            note: rnd() < 0.2 ? "Stały klient, lubi krótko po bokach." : "",
            status: "CONFIRMED",
          });
          t += service.durationMin;
        }
        t += [0, 15, 15, 30, 45][Math.floor(rnd() * 5)];
      }
    }
  }
  generatedCache[dateISO] = list;
  return list;
}

function mockBookingsForDate(dateISO) {
  return [...generatedBookings(dateISO), ...memory.created.filter((b) => b.date === dateISO)]
    .map((b) => enrich({ ...b, status: memory.overrides[b.id] || b.status }));
}

const SLOT_STEP = 15;
function freeSlotsForBarber(barber, service, dateISO) {
  if (!barberWorks(barber, dateISO)) return [];
  const [open, close] = openingHours(dateISO);
  const busy = mockBookingsForDate(dateISO)
    .filter((b) => b.barberId === barber.id && b.status !== "CANCELLED")
    .map((b) => { const s = toMin(b.time); return [s, s + b.durationMin]; })
    .concat(absenceRangesForDay(memory.absences, barber.id, dateISO)); // urlop blokuje terminy
  const today = toISODate(new Date());
  if (dateISO < today) return [];
  const minStart = dateISO === today ? nowMinutes() : 0;
  const slots = [];
  for (let t = open * 60; t + service.durationMin <= close * 60; t += SLOT_STEP) {
    if (t < minStart) continue;
    const end = t + service.durationMin;
    if (!busy.some(([s, e]) => t < e && end > s)) slots.push(toHHMM(t));
  }
  return slots;
}

function mockAvailability(serviceId, barberId, dateISO) {
  const service = MOCK_SERVICES.find((s) => s.id === serviceId);
  const barbers = barberId === "any" ? MOCK_BARBERS : MOCK_BARBERS.filter((b) => b.id === barberId);
  const set = new Set();
  barbers.forEach((b) => freeSlotsForBarber(b, service, dateISO).forEach((s) => set.add(s)));
  return [...set].sort();
}

const saveMock = () => {
  store.set("brzytwa.bookings", memory.created);
  store.set("brzytwa.overrides", memory.overrides);
  store.set("brzytwa.users", memory.users);
  store.set("brzytwa.session", memory.session);
  store.set("brzytwa.absences", memory.absences);
};

const ApiMock = {
  async getServices() { await wait(150); return MOCK_SERVICES; },
  async getBarbers() { await wait(100); return MOCK_BARBERS; },
  async getAvailability({ serviceId, barberId, date }) { await wait(120); return mockAvailability(serviceId, barberId, date); },
  async getMonthAvailability({ serviceId, barberId, month }) {
    await wait(80);
    const [y, m] = month.split("-").map(Number);
    const days = {};
    for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) {
      const iso = `${y}-${pad2(m)}-${pad2(d)}`;
      days[iso] = mockAvailability(serviceId, barberId, iso).length;
    }
    return days;
  },
  async getNextFree({ serviceId, barberId }) {
    const d = new Date();
    for (let i = 0; i < 30; i++) {
      const iso = toISODate(d);
      const slots = mockAvailability(serviceId, barberId, iso);
      if (slots.length) return { date: iso, time: slots[0] };
      d.setDate(d.getDate() + 1);
    }
    return null;
  },
  async register({ name, phone, email, password }) {
    await wait(400);
    const e = email.trim().toLowerCase();
    if (memory.users.some((u) => u.email === e)) throw apiError("Użytkownik z takim adresem e-mail już istnieje", 409);
    const user = { id: Date.now(), name: name.trim(), phone: phone.trim(), email: e, role: "CLIENT", passwordHash: await hashPassword(password) };
    memory.users.push(user);
    memory.session = user.id;
    saveMock();
    return publicUser(user);
  },
  async login({ email, password }) {
    await wait(350);
    const hash = await hashPassword(password);
    const user = memory.users.find((u) => u.email === email.trim().toLowerCase() && u.passwordHash === hash);
    if (!user) throw apiError("Nieprawidłowy e-mail lub hasło", 401);
    memory.session = user.id;
    saveMock();
    return publicUser(user);
  },
  async logout() { memory.session = null; saveMock(); },
  async currentUser() { return publicUser(memory.users.find((u) => u.id === memory.session)); },
  async createBooking({ serviceId, barberId, date, time, client, note }) {
    await wait(500);
    const service = MOCK_SERVICES.find((s) => s.id === serviceId);
    const candidates = barberId === "any" ? MOCK_BARBERS : MOCK_BARBERS.filter((b) => b.id === barberId);
    const barber = candidates.find((b) => freeSlotsForBarber(b, service, date).includes(time));
    if (!barber) throw apiError(barberId === "any" ? "Brak wolnych fryzjerów w wybranym terminie" : "Wybrany termin u tego fryzjera jest już zajęty", 409);
    const booking = { id: `BR-${Date.now().toString().slice(-6)}`, date, time, serviceId, barberId: barber.id, client, note: note || "", status: "CONFIRMED", userId: memory.session };
    memory.created.push(booking);
    saveMock();
    return enrich(booking);
  },
  async getMyBookings() {
    await wait(150);
    return memory.created.filter((b) => b.userId === memory.session)
      .map((b) => enrich({ ...b, status: memory.overrides[b.id] || b.status }))
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  },
  async cancelBooking(id) {
    await wait(200);
    const all = [...memory.created, ...Object.values(generatedCache).flat()];
    const b = all.find((x) => x.id === id);
    if (!b) throw apiError("Nie znaleziono wizyty", 404);
    const user = await this.currentUser();
    if (user && b.userId === user.id) {
      const start = new Date(`${b.date}T${b.time}:00`);
      if (start - Date.now() < 2 * 3600e3) throw apiError("Wizytę można anulować najpóźniej 2 godziny przed jej rozpoczęciem", 400);
    }
    memory.overrides[id] = "CANCELLED";
    saveMock();
    return enrich({ ...b, status: "CANCELLED" });
  },
  async getStaffBarbers() { return MOCK_BARBERS; },
  async getBookings({ date }) { await wait(120); return mockBookingsForDate(date); },
  async updateStatus(id, status) {
    await wait(150);
    memory.overrides[id] = status;
    saveMock();
    const b = [...memory.created, ...Object.values(generatedCache).flat()].find((x) => x.id === id);
    return b ? enrich({ ...b, status }) : { id, status };
  },
  async getAbsences({ barberId } = {}) {
    await wait(100);
    return memory.absences
      .filter((a) => !barberId || a.barberId === barberId)
      .map((a) => ({ ...a, barberName: MOCK_BARBERS.find((b) => b.id === a.barberId)?.name || "" }))
      .sort((a, b) => a.start.localeCompare(b.start));
  },
  async createAbsence({ barberId, start, end, reason }) {
    await wait(250);
    if (!(start < end)) throw apiError("Data i godzina rozpoczęcia muszą być wcześniejsze niż data i godzina zakończenia", 400);
    if (!barberId) throw apiError("Administrator musi podać ID fryzjera", 400);
    const absence = { id: Date.now(), barberId, start, end, reason: (reason || "").trim() };
    memory.absences.push(absence);
    saveMock();
    return { ...absence, barberName: MOCK_BARBERS.find((b) => b.id === barberId)?.name || "" };
  },
  async deleteAbsence(id) {
    await wait(150);
    memory.absences = memory.absences.filter((a) => a.id !== id);
    saveMock();
  },
};

/* =========================================================================
   Wybór trybu + publiczne API
   ========================================================================= */

async function detectBackend() {
  if (API_CONFIG.MODE === "mock") return false;
  if (API_CONFIG.MODE === "api") return true;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), API_CONFIG.DETECT_TIMEOUT_MS);
  try {
    const res = await fetch(API_CONFIG.BASE_URL + "/services", { signal: ctrl.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

let impl = ApiMock;
const ready = detectBackend().then((ok) => { impl = ok ? ApiBackend : ApiMock; return ok ? "api" : "mock"; });

/* ---------- Automatyczne połączenie, gdy backend wystartuje później niż strona ----------
   Strona często otwiera się, zanim Spring Boot skończy start. Wtedy w trybie „auto”
   co 3 s sprawdzamy backend (najdłużej 2 minuty). Gdy odpowie: przeładowujemy stronę,
   o ile użytkownik niczego jeszcze nie zaczął; w przeciwnym razie pokazujemy pasek z przyciskiem. */
const RECONNECT = { intervalMs: 3000, maxMs: 120000 };
let canAutoReload = () => true;                       // strony mogą to nadpisać (Api.setAutoReloadCheck)
const isLocalPage = ["localhost", "127.0.0.1", ""].includes(location.hostname);

function showReconnectBar() {
  if (document.getElementById("backendBar")) return;
  const bar = document.createElement("div");
  bar.id = "backendBar";
  bar.setAttribute("role", "status");
  bar.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:200;display:flex;align-items:center;gap:14px;padding:10px 12px 10px 18px;border-radius:999px;background:#2b2f34;border:1px solid rgba(255,255,255,.18);box-shadow:0 18px 40px rgba(0,0,0,.35);color:#fff;font:14px/1.4 Inter,system-ui,sans-serif;";
  bar.innerHTML = 'Backend salonu już działa. <button type="button" style="min-height:36px;padding:0 16px;border:0;border-radius:999px;background:#b85d43;color:#fff;font:600 14px Inter,system-ui,sans-serif;cursor:pointer">Przełącz na dane z bazy</button>';
  bar.querySelector("button").addEventListener("click", () => location.reload());
  document.body.appendChild(bar);
}

ready.then((mode) => {
  if (mode !== "mock" || API_CONFIG.MODE !== "auto" || !isLocalPage) return;
  const started = Date.now();
  const timer = setInterval(async () => {
    if (Date.now() - started > RECONNECT.maxMs) return clearInterval(timer);
    if (!(await detectBackend())) return;
    clearInterval(timer);
    if (canAutoReload()) location.reload();
    else showReconnectBar();
  }, RECONNECT.intervalMs);
});

const Api = {
  salon: SALON,
  statuses: STATUSES,
  roleLabels: ROLE_LABELS,
  ready,                                    // Promise<"api" | "mock">
  get mode() { return impl === ApiBackend ? "api" : "mock"; },
  // Co potrafi aktualny tryb (backend nie ma zmiany statusu ani rezerwacji bez konta).
  get can() {
    return impl === ApiBackend
      ? { statusChange: true, guestCheckout: false }
      : { statusChange: true, guestCheckout: true };
  },
  isStaff: (user) => !!user && (user.role === "BARBER" || user.role === "ADMIN"),
  // Strona podaje funkcję: true = można ją bezpiecznie przeładować po wykryciu backendu.
  setAutoReloadCheck: (fn) => { canAutoReload = fn; },
  displayStatus,
  absenceRangesForDay,
};
for (const name of Object.keys(ApiMock)) {
  Api[name] = async (...args) => { await ready; return impl[name].apply(impl, args); };
}
