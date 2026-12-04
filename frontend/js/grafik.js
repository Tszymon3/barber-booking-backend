/* =========================================================================
   grafik.js — widok dnia dla barbera / administratora
   (wzorowany na szablonie „Barbershop Visit Booking”, styl widoku dnia z iOS)

   Z backendem: wymaga logowania. ADMIN widzi cały salon (/appointments/calendar/all),
   BARBER tylko swoją kolumnę (/appointments/calendar). Anulowanie: PATCH /cancel.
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
  };

  const st = (b) => Api.displayStatus(b);
  const endOf = (b) => toHHMM(toMin(b.time) + b.durationMin);
  const initials = (name) => name.split(/\s+/).filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const statusKeys = () => Object.keys(Api.statuses).filter((k) => Api.can.statusChange || k !== "ARRIVED");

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
    const working = state.barbers.filter((b) => barberWorks(b, state.date)).length;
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
      const works = barberWorks(b, state.date);
      const n = list.filter((x) => x.barberId === b.id).length;
      return `<div class="col-head">
        <span class="avatar">${esc(b.initials)}</span>
        <span><b>${esc(b.name)}</b><small>${works ? `${esc(b.role)} · ${n} wiz.` : "Dzień wolny"}</small></span>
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
      return `<div class="col" style="height:${nHours * HOUR_PX}px">${closed}${blocks}</div>`;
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
    load(state.date);
  }

  /* ---------- Zdarzenia ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest("[data-logout]")) { Api.logout().then(() => (Api.mode === "api" ? requireLogin() : location.reload())); return; }
    if (document.body.classList.contains("needs-login")) return;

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
