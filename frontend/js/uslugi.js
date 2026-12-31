/* =========================================================================
   uslugi.js — cennik pogrupowany według kategorii (GET /api/services)
   ========================================================================= */
{
  const { $, esc, priceRow, loading, failed } = Strona;
  const list = $("#list");
  list.innerHTML = loading("Ładuję cennik…");

  Api.getServices().then((services) => {
    const categories = [...new Set(services.map((s) => s.category))];
    list.innerHTML = categories.map((c) => `
      <section class="group">
        <h2>${esc(c)}</h2>
        <ul class="price-list">${services.filter((s) => s.category === c).map(priceRow).join("")}</ul>
      </section>`).join("") || `<p class="state">Cennik jest w przygotowaniu.</p>`;
  }).catch((err) => { list.innerHTML = failed(err); });
}
