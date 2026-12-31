/* =========================================================================
   moje-wizyty.js — lista wizyt zalogowanego klienta z możliwością anulowania
   Backend: GET /api/appointments/my, PATCH /api/appointments/{id}/cancel
   (klient może anulować najpóźniej 2 godziny przed wizytą — pilnuje tego backend).
   ========================================================================= */
{
  const $ = (sel) => document.querySelector(sel);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const zl = (n) => `${Number(n).toLocaleString("pl-PL", { maximumFractionDigits: 2 })} zł`;
  const MONTHS_SHORT = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];

  const state = { user: null, visits: [], confirmId: null };

  const startOf = (v) => new Date(`${v.date}T${v.time}:00`);
  // Nadchodząca = jeszcze się nie zaczęła i nie jest anulowana ani zakończona.
  const isUpcoming = (v) => ["CONFIRMED", "ARRIVED"].includes(v.status) && startOf(v) > new Date() && Api.displayStatus(v) !== "COMPLETED";
  // Klient może anulować tylko potwierdzoną wizytę (backend pilnuje jeszcze zasady 2 godzin).
  const canCancelVisit = (v) => v.status === "CONFIRMED" && startOf(v) > new Date();

  function renderAccount() {
    const u = state.user;
    $("#account").innerHTML = u
      ? `<div class="user-chip"><span class="avatar">${esc((u.firstName?.[0] || "") + (u.lastName?.[0] || ""))}</span>
           <button type="button" class="btn btn-ghost btn-sm" data-logout>Wyloguj</button></div>`
      : "";
  }

  function card(v) {
    const d = fromISODate(v.date);
    const s = Api.displayStatus(v);
    const end = toHHMM(toMin(v.time) + v.durationMin);
    const canCancel = canCancelVisit(v);
    const confirming = String(state.confirmId) === String(v.id);
    return `<li class="visit ${v.status === "CANCELLED" ? "is-cancelled" : ""}">
      <div class="visit-date"><b>${d.getDate()}</b><span>${MONTHS_SHORT[d.getMonth()]}</span></div>
      <div class="visit-main">
        <h3>${esc(v.serviceName)}</h3>
        <p class="muted">${formatDayLong(v.date)}, ${v.time}–${end} · ${esc(v.barberName)}</p>
        ${v.note ? `<p class="visit-note">„${esc(v.note)}”</p>` : ""}
      </div>
      <div class="visit-side">
        <strong>${zl(v.price)}</strong>
        <span class="pill st-${s}">${Api.statuses[s]}</span>
        ${canCancel ? `<button type="button" class="btn ${confirming ? "btn-danger" : "btn-ghost"} btn-sm" data-cancel="${esc(v.id)}">${confirming ? "Na pewno anulować?" : "Anuluj"}</button>` : ""}
      </div>
    </li>`;
  }

  function render() {
    const upcoming = state.visits.filter(isUpcoming).sort((a, b) => startOf(a) - startOf(b));
    const history = state.visits.filter((v) => !isUpcoming(v)).sort((a, b) => startOf(b) - startOf(a));
    $("#upcoming").innerHTML = upcoming.length ? upcoming.map(card).join("")
      : `<li class="empty">Nie masz zaplanowanych wizyt. <a href="rezerwacja.html">Umów wizytę</a></li>`;
    $("#history").innerHTML = history.length ? history.map(card).join("") : `<li class="empty">Tu pojawią się odbyte i anulowane wizyty.</li>`;
  }

  async function load() {
    $("#error").hidden = true;
    try {
      state.visits = await Api.getMyBookings();
      render();
    } catch (err) {
      if (err.status === 401) return requireLogin();
      showError(err.message);
    }
  }

  function showError(msg) { $("#error").textContent = msg; $("#error").hidden = false; }

  function requireLogin() {
    state.user = null;
    renderAccount();
    $("#content").hidden = true;
    showLoginGate($("#gate"), {
      title: "Zaloguj się",
      lead: "Klient zobaczy swoje wizyty, a barber i administrator grafik salonu.",
      hint: Api.mode === "api" ? "Konto testowe: klient@barber.pl / klient123" : "Tryb demo: zaloguj się kontem założonym przy rezerwacji.",
      onSuccess: (user) => enter(user),
    });
  }

  // Klient zostaje tutaj, a barber i administrator przechodzą do grafiku.
  function enter(user) {
    if (Api.isStaff(user)) return location.replace("grafik.html");
    start(user);
  }

  function start(user) {
    state.user = user;
    $("#gate").innerHTML = "";
    $("#content").hidden = false;
    $("#modeNote").textContent = Api.mode === "api"
      ? "Wizyty pobrane z bazy salonu. Anulować można najpóźniej 2 godziny przed wizytą."
      : "Tryb demo — backend nie odpowiada; widzisz wizyty zapisane w tej przeglądarce.";
    renderAccount();
    load();
  }

  document.addEventListener("click", async (e) => {
    const t = e.target;
    if (t.closest("[data-logout]")) { await Api.logout(); return requireLogin(); }
    const c = t.closest("[data-cancel]");
    if (c) {
      const id = c.dataset.cancel;
      if (String(state.confirmId) !== String(id)) { state.confirmId = id; return render(); }
      c.disabled = true;
      try {
        const updated = await Api.cancelBooking(isNaN(id) ? id : Number(id));
        const v = state.visits.find((x) => String(x.id) === String(id));
        if (v) Object.assign(v, updated);
      } catch (err) {
        showError(err.message);
      }
      state.confirmId = null;
      render();
    }
  });

  (async () => {
    await Api.ready;
    const user = await Api.currentUser();
    if (!user) return requireLogin();
    enter(user);
  })();
}
