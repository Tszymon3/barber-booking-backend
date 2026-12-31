/* =========================================================================
   zespol.js — barberzy i ich najbliższe wolne terminy (GET /api/barbers)
   ========================================================================= */
{
  const { $, esc, termin, loading, failed } = Strona;
  const list = $("#list");
  list.innerHTML = `<li>${loading("Ładuję zespół…")}</li>`;

  (async () => {
    try {
      const [barbers, services] = await Promise.all([Api.getBarbers(), Api.getServices()]);
      list.innerHTML = barbers.map((b) => `
        <li class="member card">
          <span class="avatar" aria-hidden="true">${esc(b.initials)}</span>
          <h2>${esc(b.name)}</h2>
          <p class="muted">${esc(b.role)}</p>
          <p class="member-next" data-next="${esc(b.id)}">Sprawdzam wolne terminy…</p>
          <a class="btn btn-primary" href="rezerwacja.html?barber=${encodeURIComponent(b.id)}" aria-label="Umów się: ${esc(b.name)}">Umów się</a>
        </li>`).join("");

      // Termin zależy od długości usługi, więc sprawdzamy go dla najkrótszej.
      const shortest = [...services].sort((a, b) => a.durationMin - b.durationMin)[0];
      await Promise.all(barbers.map(async (b) => {
        const el = list.querySelector(`[data-next="${b.id}"]`);
        try {
          const next = shortest && await Api.getNextFree({ serviceId: shortest.id, barberId: b.id });
          el.innerHTML = next ? `Najbliższy wolny termin<b>${esc(termin(next))}</b>` : "Brak wolnych terminów w najbliższych dniach.";
        } catch { el.textContent = "Terminy zobaczysz przy rezerwacji."; }
      }));
    } catch (err) {
      list.innerHTML = `<li>${failed(err)}</li>`;
    }
  })();
}
