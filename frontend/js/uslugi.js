/* =========================================================================
   uslugi.js — cennik pogrupowany według kategorii (GET /api/services)
   ========================================================================= */
{
  const { $, esc, priceRow, loading, failed } = Strona;
  const list = $("#list");
  list.innerHTML = loading("Ładuję cennik…");

  // „Strzyżenie” → „strzyzenie”: kotwica dla linków z kafli na stronie głównej (uslugi.html#strzyzenie)
  const slug = (text) => text.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-");

  Api.getServices().then((services) => {
    const categories = [...new Set(services.map((s) => s.category))];
    list.innerHTML = categories.map((c) => `
      <section class="group" id="${slug(c)}">
        <h2>${esc(c)}</h2>
        <ul class="price-list">${services.filter((s) => s.category === c).map(priceRow).join("")}</ul>
      </section>`).join("") || `<p class="state">Cennik jest w przygotowaniu.</p>`;

    // Kategorie pojawiają się dopiero teraz, więc przeglądarka sama do nich nie przewinie.
    const target = location.hash && document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
  }).catch((err) => { list.innerHTML = failed(err); });
}
