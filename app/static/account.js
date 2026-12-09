(() => {
    const link = document.getElementById("account-link");
    const dialog = document.getElementById("account-dialog");
    if (link?.dataset.me) {
        fetch(link.dataset.me, { cache: "no-store" })
            .then(async response => {
                if (!response.ok) return;
                const user = await response.json();
                link.querySelector("span").textContent = user.username;
                link.title = user.username;
            })
            .catch(() => { /* The login link remains available offline. */ });
    }

    if (link && dialog && typeof dialog.showModal === "function") {
        link.addEventListener("click", event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            dialog.showModal();
            dialog.querySelector("#username").focus();
        });
        dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
        dialog.addEventListener("close", () => {
            dialog.querySelector("#password").value = "";
            dialog.querySelector("#login-status").textContent = "";
            link.focus();
        });
    }
    window.addEventListener("pageshow", event => {
        if (event.persisted) window.location.reload();
    });
})();
