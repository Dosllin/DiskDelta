"use strict";

const form = document.getElementById("login-form");
const submitButton = form.querySelector("button");
const statusMessage = document.getElementById("login-status");

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitButton.disabled) return;

    submitButton.disabled = true;
    statusMessage.textContent = "Проверяем логин и пароль…";
    try {
        const response = await fetch(form.action, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                username: form.elements.username.value,
                password: form.elements.password.value
            })
        });

        if (response.ok) {
            const dialog = form.closest("dialog");
            if (!dialog) {
                window.location.assign(form.dataset.successUrl);
                return;
            }

            const user = await response.json();
            const link = document.getElementById("account-link");
            link.querySelector("span").textContent = user.username;
            link.title = user.username;
            document.getElementById("favorites-link").href = link.dataset.favorites;
            dialog.querySelector(".account-exit").hidden = false;

            if (!document.getElementById("folder-input")) {
                window.location.assign(form.dataset.successUrl);
                return;
            }
            document.dispatchEvent(new Event("account-login"));
            dialog.close();
            return;
        }
        statusMessage.textContent = response.status === 401
            ? "Неверный логин или пароль."
            : "Не удалось войти. Проверь введённые данные и попробуй ещё раз.";
    } catch {
        statusMessage.textContent = "Нет связи с сервером. Попробуй ещё раз.";
    } finally {
        submitButton.disabled = false;
    }
});
