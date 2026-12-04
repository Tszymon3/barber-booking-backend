/* =========================================================================
   login-gate.js — prosty ekran logowania dla stron wymagających konta
   (grafik salonu: barber/admin, moje wizyty: klient).

   showLoginGate(element, { title, lead, roles: ["BARBER","ADMIN"], hint, onSuccess(user) })
   ========================================================================= */

function showLoginGate(el, opts) {
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  el.innerHTML = `
    <form class="gate card" novalidate>
      <h2>${esc(opts.title)}</h2>
      <p class="muted">${esc(opts.lead)}</p>
      <label class="field"><span>E-mail</span><input name="email" type="email" autocomplete="email" required></label>
      <label class="field"><span>Hasło</span><input name="password" type="password" autocomplete="current-password" required></label>
      <p class="form-error" role="alert" hidden></p>
      <button type="submit" class="btn btn-primary btn-block">Zaloguj się</button>
      ${opts.hint ? `<p class="proto-note">${esc(opts.hint)}</p>` : ""}
    </form>`;
  const form = el.querySelector("form");
  const errBox = form.querySelector(".form-error");
  const btn = form.querySelector("button");
  const showError = (msg) => { errBox.textContent = msg; errBox.hidden = false; };
  form.elements.email.focus();
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    if (!email || !password) return showError("Podaj e-mail i hasło.");
    btn.disabled = true;
    errBox.hidden = true;
    try {
      const user = await Api.login({ email, password });
      if (opts.roles && !opts.roles.includes(user.role)) {
        await Api.logout();
        btn.disabled = false;
        return showError(`To konto (${Api.roleLabels[user.role] || user.role}) nie ma dostępu do tej strony.`);
      }
      opts.onSuccess(user);
    } catch (err) {
      btn.disabled = false;
      showError(err.message || "Nie udało się zalogować.");
    }
  });
}
