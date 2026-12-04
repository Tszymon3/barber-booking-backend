/* =========================================================================
   calendar.js — kalendarz miesiąca w stylu iOS (używany na obu stronach).

   createMonthCalendar(element, {
     selected: "2026-12-02",                 // wybrany dzień (ISO)
     onSelect(iso) {},                       // kliknięcie w dzień
     onMonthChange(year, monthIndex) {},     // zmiana miesiąca strzałkami
     isDisabled(iso) { return false },       // np. niedziele, przeszłość
     dotFor(iso) { return false },           // kropka pod dniem (są wolne terminy)
     minMonth: new Date(),                   // opcjonalnie: nie cofaj się przed ten miesiąc
   })
   ========================================================================= */

const MONTHS_PL = ["Styczeń", "Luty", "Marzec", "Kwiecień", "Maj", "Czerwiec", "Lipiec", "Sierpień", "Wrzesień", "Październik", "Listopad", "Grudzień"];
const MONTHS_PL_GEN = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
const WEEKDAYS_PL = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];
const WEEKDAYS_SHORT = ["Pn", "Wt", "Śr", "Cz", "Pt", "So", "Nd"];

function formatDayLong(iso) {
  const d = fromISODate(iso);
  return `${WEEKDAYS_PL[d.getDay()]}, ${d.getDate()} ${MONTHS_PL_GEN[d.getMonth()]}`;
}

function createMonthCalendar(el, opts) {
  const start = opts.selected ? fromISODate(opts.selected) : new Date();
  const state = { year: start.getFullYear(), month: start.getMonth(), selected: opts.selected || null };
  const todayISO = toISODate(new Date());

  function canGoBack() {
    if (!opts.minMonth) return true;
    const m = opts.minMonth;
    return state.year > m.getFullYear() || (state.year === m.getFullYear() && state.month > m.getMonth());
  }

  function render() {
    const first = new Date(state.year, state.month, 1);
    const offset = (first.getDay() + 6) % 7; // poniedziałek jako pierwszy dzień tygodnia
    const daysInMonth = new Date(state.year, state.month + 1, 0).getDate();

    let cells = "";
    for (let i = 0; i < offset; i++) cells += `<span class="cal-empty"></span>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${state.year}-${pad2(state.month + 1)}-${pad2(d)}`;
      const disabled = opts.isDisabled ? opts.isDisabled(iso) : false;
      const dot = !disabled && opts.dotFor ? opts.dotFor(iso) : false;
      const cls = ["cal-day"];
      if (iso === todayISO) cls.push("is-today");
      if (iso === state.selected) cls.push("is-selected");
      cells += `<button type="button" class="${cls.join(" ")}" data-date="${iso}" ${disabled ? "disabled" : ""}
        aria-label="${formatDayLong(iso)}${dot ? ", są wolne terminy" : ""}" ${iso === state.selected ? 'aria-pressed="true"' : ""}>
        <span class="cal-num">${d}</span>${dot ? '<i class="cal-dot"></i>' : '<i class="cal-dot is-hidden"></i>'}
      </button>`;
    }

    el.innerHTML = `
      <div class="cal-head">
        <h3 class="cal-title">${MONTHS_PL[state.month]} <span>${state.year}</span></h3>
        <div class="cal-nav">
          <button type="button" class="icon-btn" data-nav="-1" aria-label="Poprzedni miesiąc" ${canGoBack() ? "" : "disabled"}>
            <svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button>
          <button type="button" class="icon-btn" data-nav="1" aria-label="Następny miesiąc">
            <svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></button>
        </div>
      </div>
      <div class="cal-week">${WEEKDAYS_SHORT.map((w) => `<span>${w}</span>`).join("")}</div>
      <div class="cal-grid">${cells}</div>`;
  }

  el.addEventListener("click", (e) => {
    const nav = e.target.closest("[data-nav]");
    if (nav) {
      const d = new Date(state.year, state.month + Number(nav.dataset.nav), 1);
      state.year = d.getFullYear();
      state.month = d.getMonth();
      render();
      opts.onMonthChange && opts.onMonthChange(state.year, state.month);
      return;
    }
    const day = e.target.closest("[data-date]");
    if (day && !day.disabled) {
      state.selected = day.dataset.date;
      render();
      el.querySelector(`[data-date="${state.selected}"]`).focus();
      opts.onSelect && opts.onSelect(state.selected);
    }
  });

  render();

  return {
    render,
    get month() { return `${state.year}-${pad2(state.month + 1)}`; },
    select(iso) {
      const d = fromISODate(iso);
      state.selected = iso;
      state.year = d.getFullYear();
      state.month = d.getMonth();
      render();
    },
  };
}
