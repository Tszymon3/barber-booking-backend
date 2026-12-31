/* =========================================================================
   kontakt.js — godziny otwarcia i link do mapy (dane z SALON w js/api.js)
   ========================================================================= */
{
  const { $, hoursTable } = Strona;
  hoursTable($("#hours"));
  $("#mapLink").href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(Api.salon.address)}`;
}
