/* =========================================================================
   wspolne.js — wspólne dla stron publicznych:
   menu na telefonie, link do konta, dane salonu w stopce i funkcje pomocnicze.
   Strony korzystają z obiektu `Strona`. Dane salonu są w js/api.js (SALON).
   ========================================================================= */

const Strona = (() => {
  const $ = (sel) => document.querySelector(sel);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const zl = (n) => `${Number(n).toLocaleString("pl-PL", { maximumFractionDigits: 2 })} zł`;
  const duration = (min) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}` : `${min} min`);

  /* „dziś, 12:30”, „jutro, 9:00” albo „sobota, 2 stycznia, 9:00” */
  function termin({ date, time }) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const day = date === toISODate(new Date()) ? "dziś" : date === toISODate(tomorrow) ? "jutro" : formatDayLong(date);
    return `${day}, ${time.replace(/^0/, "")}`;
  }

  /* Pozycja cennika (strona główna i Usługi) */
  const priceRow = (s) => `
    <li class="price">
      <div class="price-main">
        <h3>${esc(s.name)}</h3>
        <p>${esc(s.description)}</p>
      </div>
      <div class="price-meta"><strong>${zl(s.price)}</strong><span>${duration(s.durationMin)}</span></div>
      <a class="btn btn-ghost btn-sm" href="rezerwacja.html?usluga=${encodeURIComponent(s.id)}" aria-label="Umów: ${esc(s.name)}">Umów</a>
    </li>`;

  /* Tabela godzin otwarcia, od poniedziałku */
  function hoursTable(el) {
    const today = new Date().getDay();
    el.innerHTML = `<tbody>${[1, 2, 3, 4, 5, 6, 0].map((d) => {
      const h = Api.salon.hours[d];
      const name = WEEKDAYS_PL[d][0].toUpperCase() + WEEKDAYS_PL[d].slice(1);
      return `<tr class="${d === today ? "is-today" : ""}"><th scope="row">${name}</th><td>${h ? `${h[0]}:00–${h[1]}:00` : "nieczynne"}</td></tr>`;
    }).join("")}</tbody>`;
  }

  const loading = (text) => `<div class="state"><span class="spinner"></span>${esc(text)}</div>`;
  const failed = (err) => `<p class="form-error" role="alert">${esc(err.message || "Nie udało się pobrać danych.")} Odśwież stronę, żeby spróbować ponownie.</p>`;

  /* ---------- Menu na telefonie ---------- */
  const menu = $("#menu"), menuBtn = $("#menuBtn");
  if (menu && menuBtn) {
    const toggle = (open) => { menu.classList.toggle("is-open", open); menuBtn.setAttribute("aria-expanded", open); };
    menuBtn.addEventListener("click", () => toggle(!menu.classList.contains("is-open")));
    document.addEventListener("click", (e) => { if (!e.target.closest("#menu, #menuBtn")) toggle(false); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menu.classList.contains("is-open")) { toggle(false); menuBtn.focus(); }
    });
  }

  /* ---------- Dane salonu w treści i w stopce ---------- */
  document.querySelectorAll('[data-salon="address"]').forEach((el) => { el.textContent = Api.salon.address; });
  document.querySelectorAll('[data-salon="phone"]').forEach((el) => {
    el.textContent = Api.salon.phone;
    el.href = `tel:${Api.salon.phone.replace(/\s/g, "")}`;
  });

  /* ---------- Link do konta: zależy od tego, kto jest zalogowany ---------- */
  const konto = $("#navKonto");
  if (konto) {
    Api.currentUser().then((u) => {
      if (Api.isStaff(u)) { konto.textContent = "Grafik salonu"; konto.href = "grafik.html"; }
      else if (u) konto.textContent = "Moje wizyty";
      $("#modeNote").textContent = Api.mode === "mock" ? "Tryb demo: backend nie odpowiada, więc usługi, barberzy i terminy to dane testowe." : "";
    });
  }

  return { $, esc, zl, duration, termin, priceRow, hoursTable, loading, failed };
})();
