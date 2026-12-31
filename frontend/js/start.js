/* =========================================================================
   start.js — strona główna: najbliższy termin, skrót cennika, zespół, godziny
   ========================================================================= */
{
  const { $, esc, termin, priceRow, hoursTable, loading, failed } = Strona;
  const SERVICES_ON_HOME = 4;

  hoursTable($("#hours"));
  $("#services").innerHTML = `<li>${loading("Ładuję usługi…")}</li>`;

  (async () => {
    try {
      const [services, barbers] = await Promise.all([Api.getServices(), Api.getBarbers()]);
      $("#services").innerHTML = services.slice(0, SERVICES_ON_HOME).map(priceRow).join("");
      $("#team").innerHTML = barbers.map((b) => `
        <li><a href="rezerwacja.html?barber=${encodeURIComponent(b.id)}">
          <span class="avatar">${esc(b.initials)}</span>
          <span><b>${esc(b.name)}</b><span class="muted">${esc(b.role)}</span></span>
        </a></li>`).join("");

      // Termin zależy od długości usługi, więc (jak w zespol.js) sprawdzamy go dla najkrótszej.
      const shortest = [...services].sort((a, b) => a.durationMin - b.durationMin)[0];
      if (shortest) {
        const next = await Api.getNextFree({ serviceId: shortest.id, barberId: "any" });
        if (next) $("#nextFree").innerHTML = `Najbliższy wolny termin: <b>${esc(termin(next))}</b>`;
      }
    } catch (err) {
      $("#services").innerHTML = `<li>${failed(err)}</li>`;
    }
  })();
}
