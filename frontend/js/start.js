/* =========================================================================
   start.js — strona główna: godziny na dziś, najbliższy termin, usługi, zespół
   ========================================================================= */
{
  const { $, esc, zl, duration, termin, hoursTable, loading, failed } = Strona;
  const SERVICES_ON_HOME = 4;

  /* Przejścia między sekcjami. Style i klatki są w start.css (.cut, .rows, .band). */
  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.querySelectorAll(".band h2, .place h2, .tile img, .about img, .gallery img").forEach((el) => el.classList.add("cut"));
    document.querySelectorAll("#services, #team, .faq > div").forEach((el) => el.classList.add("rows"));
    document.querySelectorAll(".tile img, .gallery img").forEach((el, i) => el.style.setProperty("--delay", `${(i % 2) * 0.12}s`));
    document.documentElement.classList.add("anim");

    // Pytania rozwijają się płynnie. Zwijane pytanie zamykamy dopiero po animacji (stąd klasa .is-closing).
    document.querySelectorAll(".faq details").forEach((item) => {
      const summary = item.querySelector("summary");
      const answer = item.querySelector("p");
      let running = [];
      summary.addEventListener("click", (e) => {
        e.preventDefault();
        const opening = !item.open || item.classList.contains("is-closing");
        const from = item.offsetHeight;
        running.forEach((a) => a.cancel());
        item.open = true;
        item.classList.toggle("is-closing", !opening);
        const to = opening ? item.offsetHeight : summary.offsetHeight + 1; // 1 px to dolna linia
        const timing = { duration: 320, easing: "cubic-bezier(0.3, 0, 0.1, 1)" };
        item.style.overflow = "hidden";
        running = [
          item.animate({ height: [`${from}px`, `${to}px`] }, timing),
          answer.animate({ opacity: opening ? [0, 1] : [1, 0] }, timing),
        ];
        running[0].onfinish = () => {
          item.style.overflow = "";
          if (!opening) { item.open = false; item.classList.remove("is-closing"); }
        };
      });
    });

    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      const show = () => el.classList.add("is-in");
      observer.unobserve(el); // każda animacja odtwarza się tylko raz
      if (el.matches("img")) el.decode().then(show, show); // najpierw wczytaj zdjęcie, potem je odsłoń
      else show();
    }), { rootMargin: "0px 0px -12% 0px" });
    document.querySelectorAll(".band, .cut, .rows").forEach((el) => observer.observe(el));

    // Zakryte zdjęcia z loading="lazy" nie pobierają się same, więc włączamy je 800 px przed wejściem na ekran.
    const preloader = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.loading = "eager";
      preloader.unobserve(entry.target);
    }), { rootMargin: "800px 0px" });
    document.querySelectorAll("img.cut").forEach((img) => preloader.observe(img));
  }

  const today = Api.salon.hours[new Date().getDay()];
  $("#todayHours").textContent = today ? `Dziś ${today[0]}:00–${today[1]}:00` : "Dziś nieczynne";
  hoursTable($("#hours"));
  $("#mapLink").href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(Api.salon.address)}`;
  $("#services").innerHTML = `<li>${loading("Ładuję usługi…")}</li>`;
  $("#team").innerHTML = `<li>${loading("Ładuję zespół…")}</li>`;

  /* Najpierw po jednej usłudze z każdej kategorii, potem kolejne, aż zbierze się `limit`. */
  function pickServices(services, limit) {
    const seen = new Set();
    const first = services.filter((s) => !seen.has(s.category) && seen.add(s.category));
    const rest = services.filter((s) => !first.includes(s));
    return [...first, ...rest].slice(0, limit);
  }

  const serviceRow = (s, i) => `
    <li><a class="service" href="rezerwacja.html?usluga=${encodeURIComponent(s.id)}">
      <span class="service-no" aria-hidden="true">${i + 1}</span>
      <div class="service-main"><h3>${esc(s.name)}</h3><p>${esc(s.description)}</p></div>
      <span class="service-time">${duration(s.durationMin)}</span>
      <span class="service-price">${zl(s.price)}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
    </a></li>`;

  const person = (b) => `
    <li><a href="rezerwacja.html?barber=${encodeURIComponent(b.id)}">
      <span class="person-initials" aria-hidden="true">${esc(b.initials)}</span>
      <div><h3>${esc(b.name)}</h3><p>${esc(b.role)}</p><span class="more">Umów się</span></div>
    </a></li>`;

  const noTermLink = (text) => `<a href="rezerwacja.html">${text}</a>`;

  // Termin zależy od długości usługi, więc (jak w zespol.js) sprawdzamy go dla najkrótszej.
  async function showNextFree(services) {
    const el = $("#nextFree");
    try {
      const shortest = [...services].sort((a, b) => a.durationMin - b.durationMin)[0];
      const next = shortest && await Api.getNextFree({ serviceId: shortest.id, barberId: "any" });
      el.innerHTML = next
        ? `Wolny termin: <a href="rezerwacja.html">${esc(termin(next))}</a>`
        : noTermLink("Sprawdź wolne terminy");
    } catch {
      el.innerHTML = noTermLink("Sprawdź wolne terminy");
    }
  }

  // Usługi i zespół ładują się osobno: błąd jednego zapytania nie psuje drugiej sekcji.
  Api.getServices().then((services) => {
    $("#services").innerHTML = pickServices(services, SERVICES_ON_HOME).map(serviceRow).join("")
      || `<li class="state">Cennik jest w przygotowaniu.</li>`;
    return showNextFree(services);
  }).catch((err) => {
    $("#services").innerHTML = `<li>${failed(err)}</li>`;
    $("#nextFree").innerHTML = noTermLink("Sprawdź wolne terminy");
  });

  Api.getBarbers().then((barbers) => {
    $("#team").innerHTML = barbers.map(person).join("") || `<li class="state">Zespół jest w przygotowaniu.</li>`;
  }).catch((err) => { $("#team").innerHTML = `<li>${failed(err)}</li>`; });
}
