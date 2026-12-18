(() => {
  const account = document.getElementById("dd-account");
  if (!account) return;

  const guest = document.getElementById("account-link");
  const member = account.querySelector(".dd-member");
  const name = member.querySelector(".dd-name");
  const dialog = document.getElementById("account-dialog");
  const pageForm = document.querySelector(".dd-login-page .dd-auth");
  let loginVersion = 0;

  function showUser(user) {
    name.textContent = user ? user.username : "";
    name.title = name.textContent;
    guest.hidden = Boolean(user);
    member.hidden = !user;
    if (user) {
      for (const link of document.querySelectorAll("nav a")) {
        if (link.textContent.trim() === "Избранное") link.href = "/favorites";
      }
    }
  }

  guest.addEventListener("click", () => {
    if (!pageForm && !dialog.open) dialog.showModal();
    (pageForm || dialog).querySelector('[name="username"]').focus();
  });
  dialog.querySelector(".dd-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    dialog.querySelector('[name="password"]').value = "";
  });

  async function loadUser() {
    const version = loginVersion;
    try {
      const response = await fetch(account.dataset.me);
      if (response.status === 401 && version === loginVersion) showUser(null);
      if (response.ok) {
        const user = await response.json();
        if (version === loginVersion) showUser(user);
      }
    } catch {
      // The server-rendered controls remain usable if this lookup fails.
    }
  }
  if (!member.hidden) loadUser();

  async function sendCredentials(action, credentials) {
    const response = await fetch("/api/auth/" + action, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(credentials)
    });
    if (response.status === 409) throw new Error("Этот логин уже занят. Выберите другой или войдите.");
    if (response.status === 401) throw new Error("Проверьте логин и пароль.");
    if (response.status === 403) throw new Error("Аккаунт заблокирован.");
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      if (typeof body.detail === "string") throw new Error(body.detail);
      if (response.status === 422 && Array.isArray(body.detail)) {
        const issue = body.detail[0];
        const label = issue?.loc?.includes("password") ? "Пароль" : "Логин";
        throw new Error(label + " — " + (issue?.msg || "проверьте значение."));
      }
      throw new Error("Сервер не смог выполнить запрос. Попробуйте ещё раз.");
    }
    if (action === "login") return response.json();
  }

  for (const form of document.querySelectorAll(".dd-auth")) {
    const submit = form.querySelector(".dd-submit");
    const toggle = form.querySelector(".dd-switch");
    const password = form.elements.password;
    const message = form.querySelector(".dd-message");
    let register = false;

    function setMode(value) {
      register = value;
      form.querySelector("h2").textContent = register ? "Создать аккаунт" : "Вход в DiskDelta";
      submit.textContent = register ? "Зарегистрироваться" : "Войти";
      toggle.textContent = register ? "Уже есть аккаунт? Войти" : "Создать аккаунт";
      password.autocomplete = register ? "new-password" : "current-password";
      message.textContent = "";
    }
    toggle.addEventListener("click", () => setMode(!register));
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = toggle.disabled = true;
      message.textContent = "";
      const credentials = {username: form.elements.username.value, password: password.value};
      let created = false;
      try {
        if (register) {
          await sendCredentials("register", credentials);
          created = true;
          setMode(false);
        }
        const user = await sendCredentials("login", credentials);
        loginVersion++;
        showUser(user);
        password.value = "";
        document.dispatchEvent(new CustomEvent("account-login", {detail: user}));
        if (dialog.open) dialog.close();
        if (form === pageForm) window.location.assign("/favorites");
      } catch (error) {
        const reason = error instanceof TypeError ? "Проверьте соединение и повторите попытку." : error.message;
        message.textContent = (created ? "Аккаунт создан. Осталось войти. " : "") + reason;
      } finally {
        submit.disabled = toggle.disabled = false;
      }
    });
  }
})();
