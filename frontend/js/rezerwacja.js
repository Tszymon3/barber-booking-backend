/* =========================================================================
   rezerwacja.js — strona „Umów wizytę”
   Kroki: 1 Usługa → 2 Barber → 3 Termin (kalendarz + godziny) → 4 Dane → sukces
   ========================================================================= */
{
  const $ = (sel) => document.querySelector(sel);
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const zl = (n) => `${Number(n).toLocaleString("pl-PL", { maximumFractionDigits: 2 })} zł`;
  const duration = (min) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}` : `${min} min`);

  const ICON_ARROW = '<svg viewBox="0 0 24 24"><path d="M5 12h14m-5-5 5 5-5 5"/></svg>';
  const ICON_CHECK = '<svg viewBox="0 0 24 24"><path d="m5 12 4.5 4.5L19 7"/></svg>';
  const ICON_ANY = '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><path d="M16 5.5a3 3 0 0 1 0 5.5M18 14.5a5 5 0 0 1 2.5 4.5"/></svg>';

  const state = {
    step: 1,
    services: [],
    barbers: [],
    category: "Wszystkie",
    query: "",
    serviceId: null,
    barberId: null,          // liczba albo "any"
    date: null,
    time: null,
    monthDays: {},           // { iso: liczba wolnych terminów }
    slots: null,             // null = ładowanie
    nextFree: {},            // { barberId: {date,time} }
    sending: false,
    error: "",
    done: null,              // utworzona rezerwacja
    user: null,              // zalogowany klient
    draft: {},               // wpisane wartości pól (żeby nie znikały przy przerysowaniu)
    editContact: false,      // zalogowany klient chce zmienić dane do tej wizyty
    createAccount: false,    // „załóż konto przy okazji rezerwacji”
    accountCreated: false,
    menuOpen: false,
    authMode: "login",
    authError: "",
    authSending: false,
  };

  /* ---------- Walidacja pól (wspólna dla rezerwacji i konta) ---------- */
  const RULES = {
    name: (v) => v.trim().split(/\s+/).length >= 2 || "Podaj imię i nazwisko (dwa słowa).",
    phone: (v) => (/^\+?[\d\s-]+$/.test(v.trim()) && v.replace(/\D/g, "").length >= 9) || "Podaj poprawny numer telefonu.",
    email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) || "Podaj poprawny adres e-mail.",
    password: (v) => v.length >= 6 || "Hasło musi mieć co najmniej 6 znaków.",
  };

  function check(form, required, optional = []) {
    const data = Object.fromEntries(new FormData(form));
    const errors = {};
    required.forEach((f) => { const r = RULES[f](data[f] || ""); if (r !== true) errors[f] = r; });
    optional.forEach((f) => { if ((data[f] || "").trim()) { const r = RULES[f](data[f]); if (r !== true) errors[f] = r; } });
    form.querySelectorAll(".field-error").forEach((el) => {
      const n = el.dataset.for;
      el.textContent = errors[n] || "";
      if (form.elements[n]) form.elements[n].setAttribute("aria-invalid", errors[n] ? "true" : "false");
    });
    if (Object.keys(errors).length) { form.querySelector('[aria-invalid="true"]')?.focus(); return null; }
    return data;
  }

  const initials = (name) => name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

  /* Pole formularza: wartość z tego, co już wpisano, albo z konta */
  const field = (name, label, type = "text", attrs = "", hint = "") => `
    <label class="field">
      <span>${label}${hint}</span>
      <input name="${name}" type="${type}" value="${type === "password" ? "" : esc(state.draft[name] ?? state.user?.[name] ?? "")}" ${attrs}>
      <small class="field-error" data-for="${name}"></small>
    </label>`;

  const service = () => state.services.find((s) => s.id === state.serviceId);
  const barber = () => (state.barberId === "any" ? null : state.barbers.find((b) => b.id === state.barberId));
  const barberLabel = () => (state.barberId === "any" ? "Dowolny barber" : barber()?.name);
  const endTime = () => toHHMM(toMin(state.time) + service().durationMin);

  const canEnter = (step) =>
    step === 1 ||
    (step === 2 && state.serviceId) ||
    (step === 3 && state.serviceId && state.barberId) ||
    (step === 4 && state.serviceId && state.barberId && state.date && state.time);

  function go(step) {
    if (!canEnter(step)) return;
    state.step = step;
    state.error = "";
    render();
    if (step === 3) loadMonth();
    if (step === 2) loadNextFree();
    $("#panel").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------- Krok 1: usługa ---------- */
  function renderServices() {
    const categories = ["Wszystkie", ...new Set(state.services.map((s) => s.category))];
    const q = state.query.trim().toLowerCase();
    const list = state.services.filter(
      (s) => (state.category === "Wszystkie" || s.category === state.category) &&
        (!q || (s.name + " " + s.description).toLowerCase().includes(q))
    );
    const groups = [...new Set(list.map((s) => s.category))];

    return `
      <div class="panel-head">
        <h2>Wybierz usługę</h2>
        <label class="search">
          <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
          <span class="sr-only">Szukaj usługi</span>
          <input id="search" type="search" placeholder="Szukaj usługi" value="${esc(state.query)}" autocomplete="off">
        </label>
      </div>
      <div class="chips" role="group" aria-label="Kategorie">
        ${categories.map((c) => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${c === state.category}">${esc(c)}</button>`).join("")}
      </div>
      ${list.length === 0 ? `<p class="empty">Nie znaleziono usługi „${esc(state.query)}”. Spróbuj innej nazwy.</p>` : ""}
      ${groups.map((g) => `
        <h3 class="group-title">${esc(g)}</h3>
        <ul class="service-list">
          ${list.filter((s) => s.category === g).map((s) => `
            <li class="service ${s.id === state.serviceId ? "is-selected" : ""}">
              <div class="service-main">
                <h4>${esc(s.name)}</h4>
                <p>${esc(s.description)}</p>
              </div>
              <div class="service-meta">
                <strong>${zl(s.price)}</strong>
                <span>${duration(s.durationMin)}</span>
              </div>
              <button type="button" class="btn btn-sm ${s.id === state.serviceId ? "btn-primary" : "btn-ghost"}" data-service="${s.id}">
                ${s.id === state.serviceId ? `${ICON_CHECK} Wybrano` : "Wybierz"}
              </button>
            </li>`).join("")}
        </ul>`).join("")}`;
  }

  /* ---------- Krok 2: barber ---------- */
  function nextFreeText(id) {
    const nf = state.nextFree[id];
    if (nf === undefined) return '<span class="muted">Sprawdzam wolne terminy…</span>';
    if (nf === null) return '<span class="muted">Brak wolnych terminów w najbliższym miesiącu</span>';
    const today = toISODate(new Date());
    const tomorrow = toISODate(new Date(Date.now() + 864e5));
    const day = nf.date === today ? "dziś" : nf.date === tomorrow ? "jutro" : formatDayLong(nf.date);
    return `Najbliżej: <b>${day}, ${nf.time}</b>`;
  }

  function renderBarbers() {
    const card = (id, name, role, avatar) => `
      <button type="button" class="barber ${state.barberId === id ? "is-selected" : ""}" data-barber="${id}" aria-pressed="${state.barberId === id}">
        ${avatar}
        <span class="barber-text">
          <b>${esc(name)}</b>
          <span class="muted">${esc(role)}</span>
          <small>${nextFreeText(id)}</small>
        </span>
        <span class="barber-check">${ICON_CHECK}</span>
      </button>`;
    return `
      <div class="panel-head"><h2>Wybierz barbera</h2></div>
      <div class="barber-grid">
        ${card("any", "Dowolny barber", "Pierwszy wolny termin", `<span class="avatar is-any">${ICON_ANY}</span>`)}
        ${state.barbers.map((b) => card(b.id, b.name, b.role, `<span class="avatar">${esc(b.initials)}</span>`)).join("")}
      </div>`;
  }

  /* ---------- Krok 3: termin ---------- */
  function slotGroups() {
    const groups = [["Rano", 0, 12 * 60], ["Popołudnie", 12 * 60, 17 * 60], ["Wieczór", 17 * 60, 24 * 60]];
    return groups
      .map(([label, from, to]) => [label, state.slots.filter((t) => toMin(t) >= from && toMin(t) < to)])
      .filter(([, list]) => list.length);
  }

  function renderSlots() {
    if (!state.date) return `<p class="empty">Wybierz dzień w kalendarzu.</p>`;
    if (state.slots === null) return `<div class="loading"><span class="spinner"></span> Ładuję wolne godziny…</div>`;
    if (openingHours(state.date) === null) return `<p class="empty">W niedziele salon jest nieczynny.</p>`;
    if (state.slots.length === 0) {
      const next = Object.keys(state.monthDays).find((d) => d > state.date && state.monthDays[d] > 0);
      return `<p class="empty">Brak wolnych godzin tego dnia.</p>
        ${next ? `<button type="button" class="btn btn-ghost btn-sm" data-jump="${next}">Pokaż ${formatDayLong(next)}</button>` : ""}`;
    }
    return slotGroups().map(([label, list]) => `
      <div class="slot-group">
        <h4>${label}</h4>
        <div class="slots">
          ${list.map((t) => `<button type="button" class="slot" data-time="${t}" aria-pressed="${t === state.time}">${t}</button>`).join("")}
        </div>
      </div>`).join("");
  }

  function renderDate() {
    return `
      <div class="panel-head">
        <h2>Wybierz termin</h2>
        <span class="muted">${esc(service().name)} · ${duration(service().durationMin)} · ${esc(barberLabel())}</span>
      </div>
      ${state.error ? `<p class="form-error" role="alert">${esc(state.error)}</p>` : ""}
      <div class="date-grid">
        <div class="calendar card" id="calendar"></div>
        <div class="day-slots">
          <h3 class="day-title">${state.date ? formatDayLong(state.date) : "Godzina"}</h3>
          <div id="slots">${renderSlots()}</div>
        </div>
      </div>`;
  }

  let calendar = null;
  function mountCalendar() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    calendar = createMonthCalendar($("#calendar"), {
      selected: state.date,
      minMonth: today,
      isDisabled: (iso) => fromISODate(iso) < today || openingHours(iso) === null || state.monthDays[iso] === 0,
      dotFor: (iso) => state.monthDays[iso] > 0,
      onSelect: (iso) => selectDate(iso),
      onMonthChange: () => loadMonth(),
    });
  }

  async function loadMonth() {
    if (state.step !== 3) return;
    const month = calendar ? calendar.month : toISODate(new Date()).slice(0, 7);
    const days = await Api.getMonthAvailability({ serviceId: state.serviceId, barberId: state.barberId, month });
    Object.assign(state.monthDays, days);
    if (calendar && state.step === 3) calendar.render();
    // Na start zaznacz pierwszy dzień z wolnymi terminami (jak w Booksy)
    if (!state.date) {
      const first = Object.keys(days).sort().find((d) => days[d] > 0);
      if (first) { calendar.select(first); selectDate(first); }
    }
  }

  async function selectDate(iso) {
    state.date = iso;
    state.time = null;
    state.slots = null;
    $(".day-title").textContent = formatDayLong(iso);
    $("#slots").innerHTML = renderSlots();
    renderSummary();
    const slots = await Api.getAvailability({ serviceId: state.serviceId, barberId: state.barberId, date: iso });
    if (state.date !== iso) return; // użytkownik kliknął już inny dzień
    state.slots = slots;
    $("#slots").innerHTML = renderSlots();
  }

  /* ---------- Krok 4: dane klienta ---------- */
  const isStaffUser = () => Api.isStaff(state.user);
  const usingCard = () => state.user && !isStaffUser() && !state.editContact;
  // W trybie backendu rezerwacja wymaga konta (POST /api/appointments tylko z tokenem).
  const accountRequired = () => !state.user && !Api.can.guestCheckout;

  function renderForm() {
    const u = state.user;
    const optional = '<em class="opt"> (opcjonalnie)</em>';
    if (accountRequired()) state.createAccount = true;
    let contact;
    if (isStaffUser()) {
      contact = `<p class="login-hint">Rezerwujesz w imieniu klienta jako <b>${esc(u.name)}</b> (${esc(Api.roleLabels[u.role])}). Wpisz dane klienta.</p>
        ${field("name", "Imię i nazwisko klienta", "text", 'autocomplete="off"')}
        ${field("phone", "Telefon klienta", "tel", 'inputmode="tel" placeholder="np. 600 123 456"')}`;
    } else if (usingCard()) {
      contact = `<div class="contact-card card">
          <span class="avatar">${esc(initials(u.name))}</span>
          <div class="contact-text">
            <b>${esc(u.name)}</b>
            ${u.phone ? `<span class="muted">${esc(u.phone)}</span>` : ""}
            <span class="muted">${esc(u.email)}</span>
          </div>
          ${Api.can.guestCheckout ? '<button type="button" class="link" data-edit-contact>Zmień</button>' : ""}
        </div>`;
    } else {
      const hint = accountRequired()
        ? `Rezerwacja wymaga konta — załóż je poniżej. Masz już konto? <button type="button" class="link" data-auth="login">Zaloguj się</button>.`
        : `Masz konto? <button type="button" class="link" data-auth="login">Zaloguj się</button>, a dane uzupełnią się same.`;
      contact = `${u ? "" : `<p class="login-hint">${hint}</p>`}
        ${field("name", "Imię i nazwisko", "text", 'autocomplete="name"')}
        <div class="field-row">
          ${field("phone", "Telefon", "tel", 'autocomplete="tel" inputmode="tel" placeholder="np. 600 123 456"')}
          ${field("email", "E-mail", "email", 'autocomplete="email"', state.createAccount || u ? "" : optional)}
        </div>`;
    }

    const accountBlock = u ? "" : accountRequired()
      ? `<div id="pwField">${field("password", "Hasło do nowego konta", "password", 'autocomplete="new-password"', '<em class="opt"> (min. 6 znaków)</em>')}</div>`
      : `<label class="check">
            <input type="checkbox" name="createAccount" ${state.createAccount ? "checked" : ""}>
            <span>Załóż konto, żeby następnym razem nie wpisywać danych</span>
          </label>
          <div id="pwField" ${state.createAccount ? "" : "hidden"}>
            ${field("password", "Hasło do konta", "password", 'autocomplete="new-password"', '<em class="opt"> (min. 6 znaków)</em>')}
          </div>`;

    return `
      <div class="panel-head"><h2>${isStaffUser() ? "Dane klienta" : "Twoje dane"}</h2></div>
      <form class="form" id="form" novalidate>
        ${contact}
        <label class="field">
          <span>Uwagi dla barbera <em>(opcjonalnie)</em></span>
          <textarea name="note" rows="3" maxlength="500" placeholder="np. chcę zostawić długość na górze">${esc(state.draft.note || "")}</textarea>
        </label>
        ${accountBlock}
        ${state.error ? `<p class="form-error" role="alert">${esc(state.error)}</p>` : ""}
      </form>`;
  }

  async function submit() {
    const form = $("#form");
    let data;
    if (usingCard()) {
      data = { ...state.user, phone: state.user.phone || "", note: form.elements.note.value };
    } else if (isStaffUser()) {
      data = check(form, ["name", "phone"]);
      if (!data) return;
    } else {
      const needEmail = state.createAccount || state.user;
      const required = ["name", "phone", ...(needEmail ? ["email"] : []), ...(state.createAccount ? ["password"] : [])];
      data = check(form, required, needEmail ? [] : ["email"]);
      if (!data) return;
    }
    state.sending = true;
    state.error = "";
    renderSummary();
    try {
      if (state.createAccount && !state.user) {
        try {
          state.user = await Api.register({ name: data.name, phone: data.phone, email: data.email, password: data.password });
          state.accountCreated = true;
          renderAccount();
        } catch (err) {
          state.sending = false;
          renderSummary();
          const emailTaken = err.status === 409;
          const box = form.querySelector(emailTaken ? '[data-for="email"]' : '[data-for="name"]');
          if (emailTaken && box) {
            box.textContent = "Konto z tym e-mailem już istnieje — zaloguj się.";
            form.elements.email.setAttribute("aria-invalid", "true");
            form.elements.email.focus();
          } else {
            state.error = err.message || "Nie udało się założyć konta.";
            render();
          }
          return;
        }
      }
      state.done = await Api.createBooking({
        serviceId: state.serviceId, barberId: state.barberId, date: state.date, time: state.time,
        client: { name: data.name.trim(), phone: (data.phone || "").trim(), email: (data.email || "").trim() }, note: (data.note || "").trim(),
      });
      state.donePhone = state.done.client.phone || (data.phone || "").trim();
      try { localStorage.setItem("brzytwa.focusDate", state.date); } catch {}
      state.step = 5;
    } catch (err) {
      state.sending = false;
      if (err.status === 409) {
        state.error = `${err.message}. Wybierz inną godzinę.`;
        state.time = null; state.step = 3; render(); loadMonth(); selectDate(state.date); return;
      }
      if (err.status === 401) { state.user = null; renderAccount(); }
      state.error = err.message || "Nie udało się zapisać rezerwacji. Spróbuj ponownie.";
    }
    state.sending = false;
    render();
  }

  /* ---------- Sukces ---------- */
  function renderDone() {
    const b = state.done;
    const barberName = b.barberName || state.barbers.find((x) => x.id === b.barberId)?.name || "";
    const end = toHHMM(toMin(b.time) + (b.durationMin || service().durationMin));
    const phone = state.donePhone;
    return `
      <div class="done">
        <span class="done-icon">${ICON_CHECK}</span>
        <h2>Wizyta zarezerwowana</h2>
        <p class="muted">${phone ? `Potwierdzenie wyślemy SMS-em na numer ${esc(phone)}.` : "Wizytę znajdziesz w zakładce „Moje wizyty”."}</p>
        ${state.accountCreated ? `<p class="account-note">Konto założone. Następnym razem Twoje dane uzupełnią się same.</p>` : ""}
        <dl class="done-list">
          <div><dt>Numer</dt><dd>${esc(b.id)}</dd></div>
          <div><dt>Usługa</dt><dd>${esc(b.serviceName || service().name)}</dd></div>
          <div><dt>Barber</dt><dd>${esc(barberName)}</dd></div>
          <div><dt>Termin</dt><dd>${formatDayLong(b.date)}, ${b.time}–${end}</dd></div>
          <div><dt>Do zapłaty w salonie</dt><dd>${zl(b.price ?? service().price)}</dd></div>
        </dl>
        <div class="done-actions">
          <button type="button" class="btn btn-primary" data-restart>Umów kolejną wizytę</button>
        </div>
      </div>`;
  }

  /* ---------- Podsumowanie (boczny panel + pasek na telefonie) ---------- */
  function primaryAction() {
    const labels = { 1: "Dalej: barber", 2: "Dalej: termin", 3: "Dalej: dane", 4: "Umów wizytę" };
    const ready = canEnter(state.step + 1) || (state.step === 4);
    return `<button type="button" class="btn btn-primary btn-block" data-next ${ready && !state.sending ? "" : "disabled"}>
      ${state.sending ? '<span class="spinner"></span> Rezerwuję…' : `${labels[state.step]} ${ICON_ARROW}`}</button>`;
  }

  function renderSummary() {
    const aside = $("#summary");
    const bar = $("#mobileBar");
    if (state.step === 5) { aside.hidden = true; bar.hidden = true; return; }
    aside.hidden = false; bar.hidden = false;
    const s = service();
    const row = (label, value, step) => `
      <div class="sum-row ${value ? "" : "is-empty"}">
        <dt>${label}</dt>
        <dd>${value || "—"}</dd>
        ${value && step < state.step ? `<button type="button" class="link" data-step="${step}">Zmień</button>` : ""}
      </div>`;
    aside.innerHTML = `
      <h2>Twoja wizyta</h2>
      <dl>
        ${row("Usługa", s && `${esc(s.name)}<small>${duration(s.durationMin)}</small>`, 1)}
        ${row("Barber", state.barberId && esc(barberLabel()), 2)}
        ${row("Termin", state.date && state.time && `${formatDayLong(state.date)}<small>${state.time}–${endTime()}</small>`, 3)}
      </dl>
      <div class="sum-total"><span>Do zapłaty</span><strong>${s ? zl(s.price) : "0 zł"}</strong></div>
      ${primaryAction()}
      <p class="sum-note">Płatność na miejscu w salonie.</p>`;
    bar.innerHTML = `
      <div class="bar-info">
        <strong>${s ? zl(s.price) : "Wybierz usługę"}</strong>
        <span>${s ? [s.name, state.time && `${state.time}`].filter(Boolean).map(esc).join(" · ") : `${state.services.length} usług`}</span>
      </div>
      ${primaryAction()}`;
  }

  function renderSteps() {
    document.querySelectorAll("#steps [data-step]").forEach((btn) => {
      const n = Number(btn.dataset.step);
      btn.parentElement.className = n === state.step ? "is-current" : n < state.step || state.step === 5 ? "is-done" : "";
      btn.disabled = state.step === 5 || !canEnter(n);
      n === state.step ? btn.setAttribute("aria-current", "step") : btn.removeAttribute("aria-current");
    });
  }

  function render() {
    const panel = $("#panel");
    panel.innerHTML = { 1: renderServices, 2: renderBarbers, 3: renderDate, 4: renderForm, 5: renderDone }[state.step]();
    if (state.step === 3) mountCalendar();
    renderSteps();
    renderSummary();
  }

  async function loadNextFree() {
    const ids = ["any", ...state.barbers.map((b) => b.id)];
    state.nextFree = {};
    for (const id of ids) {
      const serviceAtStart = state.serviceId;
      const nf = await Api.getNextFree({ serviceId: state.serviceId, barberId: id });
      if (state.serviceId !== serviceAtStart) return;
      state.nextFree[id] = nf;
      if (state.step === 2) {
        const el = document.querySelector(`[data-barber="${id}"] small`);
        if (el) el.innerHTML = nextFreeText(id);
      }
    }
  }

  /* ---------- Konto: przycisk w nagłówku ---------- */
  function renderAccount() {
    const u = state.user;
    $("#account").innerHTML = u
      ? `<button type="button" class="account-btn" data-account-menu aria-expanded="${state.menuOpen}" aria-label="Konto: ${esc(u.name)}">
          <span class="avatar">${esc(initials(u.name))}</span><span class="account-name">${esc(u.name.split(" ")[0])}</span>
        </button>
        ${state.menuOpen ? `<div class="account-menu card">
          <b>${esc(u.name)}</b>
          <span class="muted">${esc(u.email)} · ${esc(Api.roleLabels[u.role] || "Klient")}</span>
          ${u.role === "CLIENT" ? '<a class="btn btn-ghost btn-sm btn-block" href="moje-wizyty.html">Moje wizyty</a>' : ""}
          ${Api.isStaff(u) ? '<a class="btn btn-ghost btn-sm btn-block" href="grafik.html">Grafik salonu</a>' : ""}
          <button type="button" class="btn btn-ghost btn-sm btn-block" data-logout>Wyloguj się</button>
        </div>` : ""}`
      : `<button type="button" class="btn btn-ghost btn-sm" data-auth="login" aria-label="Zaloguj się"><span class="long">Zaloguj się</span><span class="short">Zaloguj</span></button>`;
    // Z backendem grafik widzą tylko barber i administrator; „Moje wizyty” tylko klient.
    const navGrafik = $("#navGrafik"), navMoje = $("#navMoje");
    if (navGrafik) navGrafik.hidden = Api.mode === "api" && !Api.isStaff(u);
    if (navMoje) navMoje.hidden = !(u && u.role === "CLIENT");
  }

  /* ---------- Konto: okno logowania / rejestracji ---------- */
  function renderAuth() {
    const login = state.authMode === "login";
    $("#auth").innerHTML = `
      <form class="auth-form" id="authForm" novalidate>
        <div class="auth-head">
          <h2 id="authTitle">${login ? "Zaloguj się" : "Załóż konto"}</h2>
          <button type="button" class="icon-btn" data-auth-close aria-label="Zamknij"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
        </div>
        <div class="auth-tabs" role="tablist">
          <button type="button" role="tab" data-auth="login" aria-selected="${login}">Logowanie</button>
          <button type="button" role="tab" data-auth="register" aria-selected="${!login}">Nowe konto</button>
        </div>
        <p class="muted auth-lead">${login ? "Twoje dane uzupełnią się w rezerwacji automatycznie." : "Zapiszemy Twoje dane, żeby kolejne rezerwacje zajmowały kilka sekund."}</p>
        ${login ? "" : field("name", "Imię i nazwisko", "text", 'autocomplete="name"')}
        ${login ? "" : field("phone", "Telefon", "tel", 'autocomplete="tel" inputmode="tel"')}
        ${field("email", "E-mail", "email", 'autocomplete="email"')}
        ${field("password", "Hasło", "password", `autocomplete="${login ? "current-password" : "new-password"}"`, login ? "" : '<em class="opt"> (min. 6 znaków)</em>')}
        ${state.authError ? `<p class="form-error" role="alert">${esc(state.authError)}</p>` : ""}
        <button type="submit" class="btn btn-primary btn-block" ${state.authSending ? "disabled" : ""}>
          ${state.authSending ? '<span class="spinner"></span>' : login ? "Zaloguj się" : "Załóż konto"}
        </button>
        <p class="proto-note">${Api.mode === "api"
          ? (login ? "Konto testowe klienta: klient@barber.pl / klient123" : "Konto zapisze się w bazie salonu.")
          : "Tryb demo: konto zapisuje się tylko w tej przeglądarce."}</p>
      </form>`;
  }

  function openAuth(mode) {
    state.authMode = mode;
    state.authError = "";
    state.menuOpen = false;
    renderAccount();
    renderAuth();
    const dlg = $("#auth");
    if (!dlg.open) dlg.showModal();
    dlg.querySelector("input")?.focus();
  }

  async function authSubmit() {
    const form = $("#authForm");
    const login = state.authMode === "login";
    const data = check(form, login ? ["email", "password"] : ["name", "phone", "email", "password"]);
    if (!data) return;
    state.authSending = true;
    state.authError = "";
    renderAuth();
    try {
      state.user = login ? await Api.login(data) : await Api.register(data);
      state.authSending = false;
      $("#auth").close();
      state.editContact = false;
      state.createAccount = false;
      ["name", "phone", "email", "password"].forEach((k) => delete state.draft[k]);
      renderAccount();
      if (state.step === 4) render();
    } catch (err) {
      state.authSending = false;
      state.authError = err.message || "Coś poszło nie tak. Spróbuj ponownie.";
      renderAuth();
      // zachowaj wpisane wartości (bez hasła)
      Object.entries(data).forEach(([k, v]) => { if (k !== "password" && form.elements[k]) $("#authForm").elements[k].value = v; });
    }
  }

  /* ---------- Zdarzenia ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target;

    // konto
    if (state.menuOpen && !t.closest(".account")) { state.menuOpen = false; renderAccount(); }
    if (t.closest("[data-account-menu]")) { state.menuOpen = !state.menuOpen; return renderAccount(); }
    if (t.closest("[data-logout]")) {
      Api.logout();
      Object.assign(state, { user: null, menuOpen: false, editContact: false, accountCreated: false, createAccount: false });
      renderAccount();
      if (state.step === 4) render();
      return;
    }
    const auth = t.closest("[data-auth]");
    if (auth) return openAuth(auth.dataset.auth);
    if (t.closest("[data-auth-close]") || t.id === "auth") return $("#auth").close();
    if (t.closest("[data-edit-contact]")) { state.editContact = true; return render(); }
    const stepBtn = t.closest("[data-step]");
    if (stepBtn && !stepBtn.disabled) return go(Number(stepBtn.dataset.step));

    const cat = t.closest("[data-cat]");
    if (cat) { state.category = cat.dataset.cat; return render(); }

    const svc = t.closest("[data-service]");
    if (svc) {
      const id = Number(svc.dataset.service);
      if (id !== state.serviceId) { state.serviceId = id; state.date = null; state.time = null; state.monthDays = {}; }
      return go(2);
    }

    const brb = t.closest("[data-barber]");
    if (brb) {
      const id = brb.dataset.barber === "any" ? "any" : Number(brb.dataset.barber);
      if (id !== state.barberId) { state.barberId = id; state.date = null; state.time = null; state.monthDays = {}; }
      return go(3);
    }

    const slot = t.closest("[data-time]");
    if (slot) {
      state.time = slot.dataset.time;
      if (state.error) { state.error = ""; document.querySelector(".panel > .form-error")?.remove(); }
      document.querySelectorAll(".slot").forEach((b) => b.setAttribute("aria-pressed", b === slot));
      return renderSummary();
    }

    const jump = t.closest("[data-jump]");
    if (jump) { calendar.select(jump.dataset.jump); return selectDate(jump.dataset.jump); }

    if (t.closest("[data-next]")) return state.step === 4 ? submit() : go(state.step + 1);

    if (t.closest("[data-restart]")) {
      Object.assign(state, { step: 1, serviceId: null, barberId: null, date: null, time: null, monthDays: {}, done: null, query: "", category: "Wszystkie", draft: {}, editContact: false, createAccount: false, accountCreated: false });
      return render();
    }
  });

  document.addEventListener("input", (e) => {
    // zapamiętuj to, co wpisano w formularzu rezerwacji
    if (e.target.form?.id === "form" && e.target.name && e.target.type !== "checkbox" && e.target.type !== "password") {
      state.draft[e.target.name] = e.target.value;
    }
    if (e.target.name === "createAccount") {
      state.createAccount = e.target.checked;
      $("#pwField").hidden = !e.target.checked;
      $("#form .opt")?.toggleAttribute("hidden", e.target.checked);
      return;
    }
    if (e.target.id === "search") {
      state.query = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const input = $("#search");
      input.focus();
      input.setSelectionRange(pos, pos);
    }
  });

  document.addEventListener("submit", (e) => {
    e.preventDefault();
    e.target.id === "authForm" ? authSubmit() : submit();
  });

  /* ---------- Wybór z linku ----------
     uslugi.html prowadzi do rezerwacja.html?usluga=ID, a zespol.html do rezerwacja.html?barber=ID.
     Po odczytaniu czyścimy adres, żeby odświeżenie strony zaczynało rezerwację od nowa. */
  function applyLinkChoice() {
    const params = new URLSearchParams(location.search);
    const serviceId = Number(params.get("usluga"));
    const barberId = Number(params.get("barber"));
    if (state.barbers.some((b) => b.id === barberId)) state.barberId = barberId;
    if (state.services.some((s) => s.id === serviceId)) { state.serviceId = serviceId; state.step = 2; }
    if (location.search) try { history.replaceState(null, "", location.pathname); } catch { /* plik otwarty bez serwera */ }
  }

  /* ---------- Start ---------- */
  // Po wykryciu backendu przeładuj stronę tylko, jeśli klient niczego jeszcze nie wybrał.
  Api.setAutoReloadCheck(() => state.step === 1 && !state.serviceId && !state.query && !$("#auth").open);

  (async () => {
    const h = Api.salon.hours;
    $("#salonInfo").textContent = `${Api.salon.address} · pn–pt ${h[1][0]}:00–${h[1][1]}:00, sob ${h[6][0]}:00–${h[6][1]}:00`;
    $("#panel").innerHTML = `<div class="loading"><span class="spinner"></span> Ładuję usługi…</div>`;
    try {
      [state.services, state.barbers, state.user] = await Promise.all([Api.getServices(), Api.getBarbers(), Api.currentUser()]);
    } catch (err) {
      $("#panel").innerHTML = `<p class="form-error" role="alert">${esc(err.message)}</p>`;
      return;
    }
    $("#modeNote").textContent = Api.mode === "api"
      ? "Połączono z backendem salonu — usługi, terminy i rezerwacje pochodzą z bazy."
      : "Tryb demo — backend nie odpowiada, więc usługi, barberzy i terminy to dane testowe.";
    renderAccount();
    applyLinkChoice();
    render();
    if (state.step === 2) loadNextFree();
  })();
}
