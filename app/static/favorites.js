(() => {
    const form = document.getElementById("snapshot-selection");
    const groups = document.getElementById("folder-groups");
    const collator = new Intl.Collator("ru", { numeric: true, sensitivity: "base" });
    const sortedGroups = Array.from(groups.children).sort((a, b) =>
        collator.compare(a.dataset.folder, b.dataset.folder));
    groups.append(...sortedGroups);

    const cards = Array.from(form.querySelectorAll(".snapshot-choice"));
    const clear = document.getElementById("clear");
    const compare = document.getElementById("run-compare");
    const status = document.getElementById("selection-status");

    function refresh() {
        // The API uses a common clock; the ISO strings retain microsecond precision.
        const pair = cards.filter(card => card.checked).sort((a, b) =>
            a.dataset.time.localeCompare(b.dataset.time) || Number(a.value) - Number(b.value));
        const ready = pair.length === 2;
        form.elements.before_id.value = ready ? pair[0].value : "";
        form.elements.after_id.value = ready ? pair[1].value : "";
        compare.disabled = !ready;
        clear.hidden = pair.length === 0;
        document.getElementById("selection-hint").hidden = ready;
        status.textContent = ready
            ? `До: № ${pair[0].value} · После: № ${pair[1].value}`
            : `Выбрано ${pair.length} из 2`;
        for (const card of cards) {
            card.disabled = ready && !card.checked;
            const role = card.parentElement.querySelector(".selection-role");
            role.textContent = ready && card.checked ? (card === pair[0] ? "До" : "После") : "";
        }
    }

    form.addEventListener("change", refresh);
    form.addEventListener("submit", event => {
        refresh();
        if (compare.disabled) event.preventDefault();
    });
    clear.addEventListener("click", () => {
        cards.forEach(card => { card.checked = false; });
        refresh();
        cards[0]?.focus();
    });
    window.addEventListener("pageshow", refresh);
    refresh();
})();
