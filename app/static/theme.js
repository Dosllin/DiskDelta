(() => {
    const key = "diskdelta.theme";
    const choices = ["system", "light", "dark"];
    const root = document.documentElement;
    function setTheme(value) {
        const theme = choices.includes(value) ? value : "system";
        root.dataset.theme = theme;
        for (const button of document.querySelectorAll("#theme button")) {
            button.setAttribute("aria-pressed", String(button.value === theme));
        }
    }

    // Apply the stored choice before styles load, including on the login page.
    try {
        setTheme(localStorage.getItem(key));
    } catch { setTheme("system"); }
    document.addEventListener("DOMContentLoaded", () => {
        setTheme(root.dataset.theme);
        document.getElementById("theme").addEventListener("click", event => {
            const button = event.target.closest("button");
            if (!button) return;
            setTheme(button.value);
            try { localStorage.setItem(key, button.value); } catch { /* Per-page preference. */ }
        });
    });
    window.addEventListener("storage", event => {
        if (event.key === key || event.key === null) setTheme(event.newValue);
    });
})();
