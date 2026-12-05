/* =========================================================================
   grafik.js — widok dnia dla barbera / administratora
   (wzorowany na szablonie „Barbershop Visit Booking”, styl widoku dnia z iOS)

   Z backendem: wymaga logowania. ADMIN widzi cały salon (/appointments/calendar/all),
   BARBER tylko swoją kolumnę (/appointments/calendar). Anulowanie: PATCH /cancel.
   Nieobecności (urlop, przerwa): /api/absences — barber swoje, admin wszystkich.
   ========================================================================= */
{
  const $ = (sel) => document.querySelector(sel);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const zl = (n) => `${Number(n).toLocaleString("pl-PL", { maximumFractionDigits: 2 })} zł`;

  const DAY_START = 9;      // pierwsza godzina na osi
  const DAY_END = 19;       // ostatnia godzina na osi
  const HOUR_PX = 112;      // wysokość jednej godziny
  const STATUS_FLOW = ["CONFIRMED", "ARRIVED", "IN_SERVICE", "COMPLETED"];

  const initialDate = (() => {
    try {
      const d = localStorage.getItem("brzytwa.focusDate");
      if (d) { localStorage.removeItem("brzytwa.focusDate"); return d; }
    } catch {}
    return toISODate(new Date());
  })();

  const state = {
    date: initialDate,
    user: null,
    barbers: [],
    bookings: [],
    filter: "ALL",
    query: "",
    selectedId: null,
    confirmCancel: false,
    panelError: "",
    absences: [],          // [{ id, barberId, barberName, start, end, reason }]
    absencesError: "",
    confirmDeleteAbs: null, // id nieobecności czekającej na drugie kliknięcie „Usuń”
  };

  const st = (b) => Api.displayStatus(b);
  const endOf = (b) => toHHMM(toMin(b.time) + b.durationMin);
  const initials = (name) => name.split(/\s+/).filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const statusKeys = () => Object.keys(Api.statuses).filter((k) => Api.can.statusChange || k !== "ARRIVED");

  /* ---------- Nieobecności: pomocnicze ---------- */
  const addDays = (iso, n) => { const d = fromISODate(iso); d.setDate(d.getDate() + n); return toISODate(d); };
  const shortDay = (iso) => fromISODate(iso).toLocaleDateString("pl-PL", { weekday: "short", day: "numeric", month: "short" });
  const barberName = (id) => state.barbers.find((b) => b.id === id)?.name || "";

  // Nieobecności barbera w oglądanym dniu, przycięte do tego dnia (minuty od północy).
  function absencesForDay(barberId, dateISO = state.date) {
    const dayStart = `${dateISO}T00:00`, dayEnd = `${addDays(dateISO, 1)}T00:00`;
    return state.absences
      .filter((a) => a.barberId === barberId && a.start < dayEnd && a.end > dayStart)
      .map((a) => ({ ...a, from: a.start <= dayStart ? 0 : toMin(a.start.slice(11)), to: a.end >= dayEnd ? 1440 : toMin(a.end.slice(11)) }));
  }

  // Czy nieobecność zajmuje całe godziny otwarcia salonu w tym dniu.
  function absentAllDay(barberId, dateISO = state.date) {
    const hours = openingHours(dateISO);
    if (!hours) return false;
    let t = hours[0] * 60;
    for (const r of absencesForDay(barberId, dateISO).sort((a, b) => a.from - b.from)) {
      if (r.from > t) break;
      t = Math.max(t, r.to);
    }
    return t >= hours[1] * 60;
  }

  // Czytelny opis zakresu: „pon., 22 gru · cały dzień”, „22 gru – 31 gru · 10 dni”, „22 gru, 13:00–14:00”.
  function absenceRange(a) {
    const sd = a.start.slice(0, 10), st_ = a.start.slice(11), ed = a.end.slice(0, 10), et = a.end.slice(11);
    if (st_ === "00:00" && et === "00:00") {
      const last = addDays(ed, -1);
      if (last === sd) return `${shortDay(sd)} · cały dzień`;
      const days = Math.round((fromISODate(ed) - fromISODate(sd)) / 864e5);
      return `${shortDay(sd)} – ${shortDay(last)} · ${days} dni`;
    }
    if (sd === ed) return `${shortDay(sd)}, ${st_}–${et}`;
    return `${shortDay(sd)} ${st_} – ${shortDay(ed)} ${et}`;
  }

  function visible() {
    const q = state.query.trim().toLowerCase();
    return state.bookings.filter((b) =>
      (state.filter === "ALL" ? b.status !== "CANCELLED" : st(b) === state.filter) &&
      (!q || `${b.client.name} ${b.serviceName}`.toLowerCase().includes(q)));
  }

  /* ---------- Konto w pasku górnym ---------- */
  function renderAccount() {
    const u = state.user;
    $("#account").innerHTML = u
      ? `<div class="user-chip"><span class="avatar">${esc(initials(u.name))}</span>
           <span class="account-label"><b>${esc(u.firstName || u.name)}</b> <span class="muted">${esc(Api.roleLabels[u.role] || "")}</span></span>
           <button type="button" class="btn btn-ghost btn-sm" data-logout>Wyloguj</button></div>`
      : "";
  }

  /* ---------- Nagłówek dnia ---------- */
  function renderHead() {
    const today = toISODate(new Date());
    const diff = Math.round((fromISODate(state.date) - fromISODate(today)) / 864e5);
    const rel = diff === 0 ? "Dziś" : diff === 1 ? "Jutro" : diff === -1 ? "Wczoraj" : diff > 0 ? `Za ${diff} dni` : `${-diff} dni temu`;
    $("#dayRel").textContent = rel;
    const long = formatDayLong(state.date);
    $("#dayTitle").textContent = long.charAt(0).toUpperCase() + long.slice(1);
  }

  /* ---------- Filtry ---------- */
  function renderFilters() {
    const count = (k) => state.bookings.filter((b) => (k === "ALL" ? b.status !== "CANCELLED" : st(b) === k)).length;
    const opts = [["ALL", "Wszystkie"], ...statusKeys().map((k) => [k, Api.statuses[k]])];
    $("#filters").innerHTML = opts.map(([k, label]) =>
      `<button type="button" class="chip" data-filter="${k}" aria-pressed="${state.filter === k}">${label} <span class="count">${count(k)}</span></button>`
    ).join("");
  }

  /* ---------- Statystyki dnia ---------- */
  function renderStats() {
    const active = state.bookings.filter((b) => b.status !== "CANCELLED");
    const revenue = active.reduce((sum, b) => sum + (b.price || 0), 0);
    const minutes = active.reduce((sum, b) => sum + b.durationMin, 0);
    const hours = openingHours(state.date);
    const working = state.barbers.filter((b) => barberWorks(b, state.date) && !absentAllDay(b.id)).length;
    const capacity = hours ? (hours[1] - hours[0]) * 60 * working : 0;
    const load = capacity ? Math.round((minutes / capacity) * 100) : 0;
    $("#stats").innerHTML = hours ? `
      <h3>Podsumowanie dnia</h3>
      <div class="stat-big">${zl(revenue)}</div>
      <p class="muted">${active.length} wizyt · ${Math.floor(minutes / 60)} h ${minutes % 60} min pracy</p>
      <div class="meter" role="img" aria-label="Obłożenie ${load}%"><span style="width:${Math.min(load, 100)}%"></span></div>
      <p class="muted small">Obłożenie: ${load}%</p>` : `
      <h3>Podsumowanie dnia</h3>
      <p class="muted">Salon nieczynny.</p>`;
  }

  /* ---------- Siatka dnia ---------- */
  function renderBoard() {
    const hours = openingHours(state.date);
    const nHours = DAY_END - DAY_START;
    const list = visible();

    const timeCol = Array.from({ length: nHours }, (_, i) =>
      `<div class="hour-label" style="top:${i * HOUR_PX}px">${pad2(DAY_START + i)}:00</div>`).join("");

    const head = state.barbers.map((b) => {
      const absent = absentAllDay(b.id);
      const works = barberWorks(b, state.date) && !absent;
      const n = list.filter((x) => x.barberId === b.id).length;
      const sub = absent ? `Nieobecny${n ? ` · ${n} wiz.` : ""}` : works ? `${esc(b.role)} · ${n} wiz.` : "Dzień wolny";
      return `<div class="col-head">
        <span class="avatar">${esc(b.initials)}</span>
        <span><b>${esc(b.name)}</b><small>${sub}</small></span>
        <i class="presence ${works ? "on" : ""}"></i>
      </div>`;
    }).join("");

    const columns = state.barbers.map((b) => {
      let closed = "";
      if (!hours || !barberWorks(b, state.date)) {
        closed = `<div class="closed" style="top:0;height:${nHours * HOUR_PX}px"><span>${hours ? "Dzień wolny" : "Salon nieczynny"}</span></div>`;
      } else {
        if (hours[0] > DAY_START) closed += `<div class="closed" style="top:0;height:${(hours[0] - DAY_START) * HOUR_PX}px"></div>`;
        if (hours[1] < DAY_END) closed += `<div class="closed" style="top:${(hours[1] - DAY_START) * HOUR_PX}px;height:${(DAY_END - hours[1]) * HOUR_PX}px"><span>Po godzinach</span></div>`;
      }
      // Nieobecności (paski w kolumnie), przycięte do widocznej osi godzin
      const absBlocks = hours && barberWorks(b, state.date) ? absencesForDay(b.id).map((a) => {
        const from = Math.max(a.from, DAY_START * 60), to = Math.min(a.to, DAY_END * 60);
        if (to <= from) return "";
        const top = ((from - DAY_START * 60) / 60) * HOUR_PX;
        const height = ((to - from) / 60) * HOUR_PX;
        const time = a.from <= hours[0] * 60 && a.to >= hours[1] * 60 ? "Cały dzień" : `${toHHMM(a.from)}–${a.to >= 1440 ? "24:00" : toHHMM(a.to)}`;
        return `<div class="absence" style="top:${top}px;height:${height}px" title="${esc(absenceRange(a))}">
          <span><b>${esc(a.reason || "Nieobecność")}</b>${height >= 44 ? `<small>${time}</small>` : ""}</span>
        </div>`;
      }).join("") : "";
      const blocks = list.filter((x) => x.barberId === b.id).map((x) => {
        const s = st(x);
        const top = ((toMin(x.time) - DAY_START * 60) / 60) * HOUR_PX;
        const height = Math.max((x.durationMin / 60) * HOUR_PX - 4, 30);
        const size = height < 44 ? "is-xs" : height < 72 ? "is-sm" : "";
        return `<button type="button" class="appt st-${s} ${size} ${String(x.id) === String(state.selectedId) ? "is-selected" : ""}"
            style="top:${top + 2}px;height:${height}px" data-id="${esc(x.id)}"
            aria-label="${esc(x.time)}, ${esc(x.client.name)}, ${esc(x.serviceName)}, ${Api.statuses[s]}">
          <span class="appt-top"><b>${x.time}–${endOf(x)}</b><span>${x.durationMin} min</span></span>
          <span class="appt-name">${esc(x.client.name)}</span>
          <span class="appt-svc">${esc(x.serviceName)}</span>
        </button>`;
      }).join("");
      return `<div class="col" style="height:${nHours * HOUR_PX}px">${closed}${absBlocks}${blocks}</div>`;
    }).join("");

    // Linia „teraz” (czerwona, jak w kalendarzu Apple)
    let nowLine = "";
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    if (state.date === toISODate(now) && nowMin >= DAY_START * 60 && nowMin <= DAY_END * 60) {
      const top = ((nowMin - DAY_START * 60) / 60) * HOUR_PX;
      nowLine = `<div class="now" style="top:${top}px"><span>${toHHMM(nowMin)}</span></div>`;
    }

    $("#board").style.setProperty("--cols", Math.max(state.barbers.length, 1));
    $("#board").innerHTML = `
      <div class="board-head"><div class="corner"></div>${head}</div>
      <div class="board-body" style="height:${nHours * HOUR_PX}px">
        <div class="time-col">${timeCol}</div>
        ${columns}
        ${nowLine}
      </div>
      ${list.length === 0 && hours ? `<p class="board-empty">Brak wizyt dla wybranego filtra.</p>` : ""}`;
  }

  /* ---------- Panel szczegółów ---------- */
  function renderDetails() {
    const panel = $("#details");
    const b = state.bookings.find((x) => String(x.id) === String(state.selectedId));
    if (!b) { panel.hidden = true; document.body.classList.remove("has-details"); return; }
    panel.hidden = false;
    document.body.classList.add("has-details");
    const s = st(b);
    const cancelled = b.status === "CANCELLED";
    const finished = s === "COMPLETED";
    const statusBlock = Api.can.statusChange ? `
        <h3 class="det-sub">Zmień status</h3>
        <div class="status-grid">
          ${STATUS_FLOW.map((k) => `<button type="button" class="status-btn" data-status="${k}" aria-pressed="${s === k}">${Api.statuses[k]}</button>`).join("")}
        </div>` : "";
    panel.innerHTML = `
      <div class="det-head">
        <span class="muted small">Wizyta ${esc(b.id)}</span>
        <button type="button" class="icon-btn" data-close aria-label="Zamknij szczegóły"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="det-client">
        <span class="avatar">${esc(initials(b.client.name))}</span>
        <div><h2>${esc(b.client.name)}</h2><span class="pill st-${s}">${Api.statuses[s]}</span></div>
      </div>
      <div class="det-time">
        <strong>${b.time} – ${endOf(b)}</strong>
        <span>${formatDayLong(b.date)}</span>
      </div>
      <dl class="det-list">
        <div><dt>Usługa</dt><dd>${esc(b.serviceName)}<small>${b.durationMin} min · ${zl(b.price)}</small></dd></div>
        <div><dt>Barber</dt><dd>${esc(b.barberName || state.barbers.find((x) => x.id === b.barberId)?.name || "")}</dd></div>
        <div><dt>Telefon</dt><dd>${esc(b.client.phone || "—")}</dd></div>
        ${b.note ? `<div><dt>Uwagi</dt><dd class="note">${esc(b.note)}</dd></div>` : ""}
      </dl>
      ${state.panelError ? `<p class="form-error" role="alert">${esc(state.panelError)}</p>` : ""}
      ${cancelled ? `<p class="muted">Ta wizyta została anulowana.</p>` : finished && Api.mode === "api" ? `<p class="muted">Wizyta zakończona — statusu nie można już zmienić.</p>` : `
        ${statusBlock}
        <button type="button" class="btn ${state.confirmCancel ? "btn-danger" : "btn-ghost"} btn-block" data-cancel>
          ${state.confirmCancel ? "Na pewno anulować? Kliknij ponownie" : "Anuluj wizytę"}
        </button>`}`;
  }

  /* ---------- Lista nieobecności (lewy panel) ---------- */
  function renderAbsences() {
    const now = `${toISODate(new Date())}T${toHHMM(nowMinutes())}`;
    const ids = new Set(state.barbers.map((b) => b.id));
    const upcoming = state.absences.filter((a) => a.end > now && ids.has(a.barberId));
    const showName = state.barbers.length > 1;
    $("#absences").innerHTML = `
      <div class="abs-head">
        <h3>Nieobecności</h3>
        <button type="button" class="btn btn-ghost btn-xs" data-abs-open><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Dodaj</button>
      </div>
      ${state.absencesError ? `<p class="form-error small" role="alert">${esc(state.absencesError)}</p>` : ""}
      ${upcoming.length ? `<ul class="abs-list">${upcoming.map((a) => `
        <li class="${a.start.slice(0, 10) <= state.date && a.end > `${state.date}T00:00` ? "is-today" : ""}">
          <button type="button" class="abs-item" data-abs-goto="${a.start.slice(0, 10) < toISODate(new Date()) ? toISODate(new Date()) : a.start.slice(0, 10)}">
            <b>${esc(a.reason || "Nieobecność")}${showName ? ` · ${esc(a.barberName || barberName(a.barberId))}` : ""}</b>
            <small>${esc(absenceRange(a))}</small>
          </button>
          <button type="button" class="abs-del ${state.confirmDeleteAbs === a.id ? "is-confirm" : ""}" data-abs-del="${a.id}"
            aria-label="Usuń nieobecność ${esc(absenceRange(a))}">${state.confirmDeleteAbs === a.id ? "Usunąć?" : `<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>`}</button>
        </li>`).join("")}</ul>` : `<p class="muted small">Brak zaplanowanych nieobecności.</p>`}`;
  }

  async function loadAbsences() {
    try {
      state.absences = (await Api.getAbsences()).sort((a, b) => a.start.localeCompare(b.start));
      state.absencesError = "";
    } catch (err) {
      if (err.status === 401) return requireLogin();
      state.absences = [];
      state.absencesError = `Nie udało się pobrać nieobecności: ${err.message}`;
    }
  }

  async function deleteAbsence(id) {
    if (state.confirmDeleteAbs !== id) { state.confirmDeleteAbs = id; return renderAbsences(); }
    state.confirmDeleteAbs = null;
    try {
      await Api.deleteAbsence(id);
      state.absences = state.absences.filter((a) => a.id !== id);
      state.absencesError = "";
    } catch (err) {
      state.absencesError = err.message;
    }
    renderAll();
  }

  /* ---------- Okno „Dodaj nieobecność” ---------- */
  const dialog = $("#absenceDialog");
  const REASONS = ["Urlop", "Przerwa", "Choroba", "Szkolenie"];
  const form = { kind: "days", conflictKey: null, busy: false };

  function openAbsenceDialog() {
    const canPick = state.user?.role !== "BARBER";
    const defaultBarber = state.barbers[0]?.id;
    form.kind = "days"; form.conflictKey = null; form.busy = false;
    dialog.innerHTML = `
      <form class="abs-form" id="absForm" novalidate>
        <div class="abs-form-head">
          <h2>Dodaj nieobecność</h2>
          <button type="button" class="icon-btn" data-abs-close aria-label="Zamknij"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
        </div>
        <p class="muted small">W tym czasie klienci nie zarezerwują wizyty u ${canPick ? "wybranego barbera" : "Ciebie"}.</p>
        ${canPick ? `
        <label class="field"><span>Barber</span>
          <select id="absBarber">${state.barbers.map((b) => `<option value="${b.id}" ${b.id === defaultBarber ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select>
        </label>` : ""}
        <div class="field"><span>Na jak długo</span>
          <div class="chips" role="group" aria-label="Rodzaj nieobecności">
            <button type="button" class="chip" data-abs-kind="days" aria-pressed="true">Cały dzień lub kilka dni</button>
            <button type="button" class="chip" data-abs-kind="hours" aria-pressed="false">Kilka godzin</button>
          </div>
        </div>
        <div class="field-row" data-kind="days">
          <label class="field"><span>Od dnia</span><input type="date" id="absFrom" value="${state.date}" required></label>
          <label class="field"><span>Do dnia (włącznie)</span><input type="date" id="absTo" value="${state.date}" required></label>
        </div>
        <div data-kind="hours" hidden>
          <label class="field"><span>Dzień</span><input type="date" id="absDay" value="${state.date}" required></label>
          <div class="field-row">
            <label class="field"><span>Od godziny</span><input type="time" id="absStart" value="13:00" step="900" required></label>
            <label class="field"><span>Do godziny</span><input type="time" id="absEnd" value="14:00" step="900" required></label>
          </div>
        </div>
        <label class="field"><span>Powód <span class="muted">(opcjonalnie)</span></span>
          <input type="text" id="absReason" maxlength="255" value="Urlop" autocomplete="off">
        </label>
        <div class="chips reason-chips">${REASONS.map((r) => `<button type="button" class="chip" data-abs-reason="${r}">${r}</button>`).join("")}</div>
        <div id="absMsg" aria-live="polite"></div>
        <div class="abs-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-abs-close>Anuluj</button>
          <button type="submit" class="btn btn-primary btn-sm" id="absSubmit">Dodaj nieobecność</button>
        </div>
      </form>`;
    dialog.showModal();
    $("#absForm").addEventListener("submit", (e) => { e.preventDefault(); submitAbsence(); });
    $("#absForm").addEventListener("input", () => { form.conflictKey = null; setSubmitLabel(); if (!form.busy) $("#absMsg").innerHTML = ""; });
  }

  function setKind(kind) {
    form.kind = kind; form.conflictKey = null;
    dialog.querySelectorAll("[data-abs-kind]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.absKind === kind)));
    dialog.querySelectorAll("[data-kind]").forEach((el) => { el.hidden = el.dataset.kind !== kind; });
    if (kind === "hours" && $("#absReason").value === "Urlop") $("#absReason").value = "Przerwa";
    if (kind === "days" && $("#absReason").value === "Przerwa") $("#absReason").value = "Urlop";
    $("#absMsg").innerHTML = "";
    setSubmitLabel();
  }

  function setSubmitLabel() {
    const btn = $("#absSubmit");
    if (!btn) return;
    btn.disabled = form.busy;
    btn.textContent = form.busy ? "Zapisuję…" : form.conflictKey ? "Dodaj mimo to" : "Dodaj nieobecność";
  }

  const absMsg = (html, isError = true) => { $("#absMsg").innerHTML = html ? `<div class="${isError ? "form-error" : "abs-warn"}" role="alert">${html}</div>` : ""; };

  // Wartości z formularza → { barberId, start, end, reason } albo komunikat błędu.
  function readAbsenceForm() {
    const barberId = state.user?.role === "BARBER" ? state.user.id : Number($("#absBarber")?.value);
    const reason = $("#absReason").value.trim();
    let start, end;
    if (form.kind === "days") {
      const from = $("#absFrom").value, to = $("#absTo").value;
      if (!from || !to) return { error: "Podaj daty od i do." };
      if (to < from) return { error: "Dzień końca nie może być wcześniej niż dzień początku." };
      start = `${from}T00:00`; end = `${addDays(to, 1)}T00:00`;
    } else {
      const day = $("#absDay").value, a = $("#absStart").value, b = $("#absEnd").value;
      if (!day || !a || !b) return { error: "Podaj dzień i godziny." };
      if (b <= a) return { error: "Godzina końca musi być późniejsza niż godzina początku." };
      start = `${day}T${a}`; end = `${day}T${b}`;
    }
    return { barberId, start, end, reason };
  }

  // Wizyty barbera, które wypadają w czasie nieobecności (backend ich nie odwołuje).
  async function findConflicts({ barberId, start, end }) {
    const days = [];
    for (let d = start.slice(0, 10); d < end.slice(0, 10) || (d === end.slice(0, 10) && end.slice(11) !== "00:00"); d = addDays(d, 1)) {
      days.push(d);
      if (days.length >= 62) break; // dłuższe okresy sprawdzamy tylko na 2 miesiące do przodu
    }
    const lists = await Promise.all(days.map((date) => Api.getBookings({ date }).catch(() => [])));
    return lists.flat()
      .filter((b) => b.barberId === barberId && b.status !== "CANCELLED" && st(b) !== "COMPLETED")
      .filter((b) => `${b.date}T${b.time}` < end && `${b.date}T${endOf(b)}` > start)
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }

  async function submitAbsence() {
    if (form.busy) return;
    const data = readAbsenceForm();
    if (data.error) return absMsg(esc(data.error));
    const key = `${data.barberId}|${data.start}|${data.end}`;
    form.busy = true; setSubmitLabel();
    try {
      if (form.conflictKey !== key) {
        const conflicts = await findConflicts(data);
        if (conflicts.length) {
          form.conflictKey = key;
          const who = state.user?.role === "BARBER" ? "masz" : `${esc(barberName(data.barberId))} ma`;
          absMsg(`<b>W tym czasie ${who} ${conflicts.length} ${conflicts.length === 1 ? "wizytę" : conflicts.length < 5 ? "wizyty" : "wizyt"}.</b>
            Nieobecność ich nie odwoła — po dodaniu odwołaj je w grafiku albo umów klientów na inny termin.
            <ul>${conflicts.slice(0, 5).map((b) => `<li><button type="button" class="link" data-abs-appt="${esc(b.id)}" data-date="${b.date}">${esc(shortDay(b.date))}, ${b.time} · ${esc(b.client.name)} · ${esc(b.serviceName)}</button></li>`).join("")}
            ${conflicts.length > 5 ? `<li class="muted">…i ${conflicts.length - 5} więcej</li>` : ""}</ul>`, false);
          return;
        }
      }
      const created = await Api.createAbsence(data);
      state.absences = [...state.absences, created].sort((a, b) => a.start.localeCompare(b.start));
      state.absencesError = "";
      dialog.close();
      if (data.start.slice(0, 10) !== state.date && !(data.start < `${addDays(state.date, 1)}T00:00` && data.end > `${state.date}T00:00`)) {
        load(data.start.slice(0, 10));
      } else {
        renderAll();
      }
    } catch (err) {
      if (err.status === 401) { dialog.close(); return requireLogin(); }
      form.conflictKey = null;
      absMsg(esc(err.message));
    } finally {
      form.busy = false; setSubmitLabel();
    }
  }

  /* ---------- Mini kalendarz ---------- */
  const miniCal = createMonthCalendar($("#miniCal"), {
    selected: state.date,
    isDisabled: () => false,
    dotFor: (iso) => openingHours(iso) !== null,
    onSelect: (iso) => load(iso),
  });

  async function load(date) {
    state.date = date;
    state.selectedId = null;
    state.confirmCancel = false;
    state.panelError = "";
    miniCal.select(date);
    renderHead();
    $("#board").innerHTML = `<div class="board-loading"><span class="spinner"></span></div>`;
    try {
      const bookings = await Api.getBookings({ date });
      if (state.date !== date) return;
      state.bookings = bookings;
    } catch (err) {
      if (err.status === 401) return requireLogin();
      $("#board").innerHTML = `<p class="form-error" role="alert">${esc(err.message)}</p>`;
      return;
    }
    renderAll();
    scrollToNow();
  }

  function renderAll() {
    renderAbsences();
    renderFilters();
    renderStats();
    renderBoard();
    renderDetails();
  }

  function scrollToNow() {
    const wrap = document.querySelector(".board-wrap");
    const now = new Date();
    if (state.date !== toISODate(now)) { wrap.scrollTop = 0; return; }
    const top = ((now.getHours() * 60 + now.getMinutes() - DAY_START * 60) / 60) * HOUR_PX;
    wrap.scrollTop = Math.max(0, top - 160);
  }

  async function setStatus(status) {
    const b = state.bookings.find((x) => String(x.id) === String(state.selectedId));
    if (!b) return;
    state.panelError = "";
    try {
      if (status === "CANCELLED") {
        const updated = await Api.cancelBooking(b.id);
        Object.assign(b, updated);
        state.selectedId = null;
      } else {
        const updated = await Api.updateStatus(b.id, status);
        Object.assign(b, updated.date ? updated : { status });
      }
    } catch (err) {
      state.panelError = err.message;
    }
    state.confirmCancel = false;
    renderAll();
  }

  /* ---------- Logowanie (tylko z backendem) ---------- */
  function requireLogin() {
    state.user = null;
    renderAccount();
    document.body.classList.add("needs-login");
    $("#details").hidden = true;
    showLoginGate($("#gate"), {
      title: "Grafik salonu",
      lead: "Zaloguj się kontem barbera albo administratora.",
      roles: ["BARBER", "ADMIN"],
      hint: "Konta testowe: jan@barber.pl / barber123 (barber), admin@barber.pl / admin123 (administrator)",
      onSuccess: (user) => start(user),
    });
  }

  async function start(user) {
    state.user = user;
    document.body.classList.remove("needs-login");
    $("#gate").innerHTML = "";
    renderAccount();
    try {
      state.barbers = await Api.getStaffBarbers();
    } catch (err) {
      if (err.status === 401) return requireLogin();
      $("#board").innerHTML = `<p class="form-error" role="alert">${esc(err.message)}</p>`;
      return;
    }
    $("#legendArrived").hidden = !Api.can.statusChange;
    $("#modeNote").textContent = Api.mode === "api"
      ? (user?.role === "BARBER" ? "Widzisz swój grafik z bazy salonu." : "Grafik całego salonu z bazy danych.")
      : "Tryb demo — backend nie odpowiada; wizyty to dane testowe, a rezerwacje ze strony „Rezerwacja” też tu trafiają.";
    await loadAbsences();
    if (!state.user && Api.mode === "api") return;
    load(state.date);
  }

  /* ---------- Zdarzenia ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest("[data-logout]")) { Api.logout().then(() => (Api.mode === "api" ? requireLogin() : location.reload())); return; }
    if (document.body.classList.contains("needs-login")) return;

    // Nieobecności
    if (t.closest("[data-abs-open]")) return openAbsenceDialog();
    if (t.closest("[data-abs-close]")) return dialog.close();
    if (t === dialog) return dialog.close(); // kliknięcie w tło okna
    const kind = t.closest("[data-abs-kind]");
    if (kind) return setKind(kind.dataset.absKind);
    const reason = t.closest("[data-abs-reason]");
    if (reason) { $("#absReason").value = reason.dataset.absReason; return; }
    const del = t.closest("[data-abs-del]");
    if (del) return deleteAbsence(Number(del.dataset.absDel));
    const go = t.closest("[data-abs-goto]");
    if (go) return load(go.dataset.absGoto);
    const conflict = t.closest("[data-abs-appt]");
    if (conflict) {
      dialog.close();
      const id = conflict.dataset.absAppt;
      return load(conflict.dataset.date).then(() => { state.selectedId = id; renderBoard(); renderDetails(); });
    }
    if (state.confirmDeleteAbs !== null) { state.confirmDeleteAbs = null; renderAbsences(); }

    const shift = t.closest("[data-shift]");
    if (shift) {
      const d = fromISODate(state.date);
      d.setDate(d.getDate() + Number(shift.dataset.shift));
      return load(toISODate(d));
    }
    if (t.closest("[data-today]")) return load(toISODate(new Date()));

    const f = t.closest("[data-filter]");
    if (f) { state.filter = f.dataset.filter; return renderAll(); }

    const appt = t.closest(".appt");
    if (appt) { state.selectedId = appt.dataset.id; state.confirmCancel = false; state.panelError = ""; renderBoard(); return renderDetails(); }

    if (t.closest("[data-close]")) { state.selectedId = null; renderBoard(); return renderDetails(); }

    const s = t.closest("[data-status]");
    if (s) return setStatus(s.dataset.status);

    if (t.closest("[data-cancel]")) {
      if (state.confirmCancel) return setStatus("CANCELLED");
      state.confirmCancel = true;
      return renderDetails();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.selectedId) { state.selectedId = null; renderBoard(); renderDetails(); }
  });

  $("#search").addEventListener("input", (e) => { state.query = e.target.value; renderBoard(); });

  // Odśwież linię „teraz” co minutę
  setInterval(() => { if (state.user !== undefined && state.date === toISODate(new Date()) && state.bookings.length) renderBoard(); }, 60000);

  /* ---------- Start ---------- */
  (async () => {
    await Api.ready;
    const user = await Api.currentUser();
    if (Api.mode === "api" && !Api.isStaff(user)) return requireLogin();
    start(user);
  })();
}
