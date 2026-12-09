(() => {
    const key = "diskdelta.theme";
    const choices = ["system", "light", "dark"];
    let theme = "system";
    try {
        const saved = localStorage.getItem(key);
        if (choices.includes(saved)) theme = saved;
    } catch { /* The switch also works with storage disabled. */ }
    document.documentElement.dataset.theme = theme;
    document.addEventListener("DOMContentLoaded", () => {
        const select = document.getElementById("theme");
        select.value = theme;
        select.addEventListener("change", () => {
            document.documentElement.dataset.theme = select.value;
            try { localStorage.setItem(key, select.value); } catch { /* Per-page preference. */ }
        });
    });
})();
