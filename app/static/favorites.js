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
    const filters = document.getElementById("collection-filters");
    let destinations = [];

    function showCollection(key) {
        for (const button of filters.children) {
            button.setAttribute("aria-pressed", String(button.dataset.filter === key));
        }
        let visible = 0;
        for (const group of sortedGroups) {
            let count = 0;
            for (const label of group.querySelectorAll(".snapshot-card")) {
                label.hidden = key !== "all" && label.dataset.collection !== key;
                if (label.hidden) label.querySelector("input").checked = false;
                else count++;
            }
            group.hidden = count === 0;
            group.querySelector(".count").textContent = count;
            group.style.setProperty("--columns", Math.min(count, 4));
            visible += count;
        }
        const empty = document.getElementById("collection-empty");
        empty.hidden = visible > 0;
        empty.textContent = key === "all" ? "Сохранённых замеров пока нет." : "Здесь пока нет замеров.";
        form.querySelector(".selection-bar").hidden = !visible;
        refresh();
    }

    function addCount(button, count) {
        const badge = document.createElement("span");
        badge.className = "filter-count";
        badge.textContent = count;
        button.append(badge);
    }
    addCount(filters.children[0], cards.length);
    filters.children[1].disabled = true;
    filters.addEventListener("click", event => {
        const button = event.target.closest("button[data-filter]");
        if (button) showCollection(button.dataset.filter);
    });
    async function loadFilters() {
        try {
            const [response, snapshotsResponse] = await Promise.all([
                fetch("/api/collections", {cache: "no-store"}),
                fetch("/api/snapshots", {cache: "no-store"})
            ]);
            if (!response.ok || !snapshotsResponse.ok) throw new Error();
            const { collections } = await response.json();
            const { snapshots } = await snapshotsResponse.json();
            const byId = new Map(snapshots.map(snapshot => [String(snapshot.id), snapshot]));
            const counts = new Map();
            for (const card of cards) {
                const snapshot = byId.get(card.value);
                if (!snapshot || !Object.hasOwn(snapshot, "collection_id")) {
                    document.getElementById("collection-error").textContent = "Сервер не передал данные о коллекциях для этих замеров. Обнови страницу. Если ошибка повторится, перезапусти DiskDelta.";
                    throw new Error();
                }
                const key = String(snapshot.collection_id ?? "");
                card.closest(".snapshot-card").dataset.collection = key;
                counts.set(key, (counts.get(key) || 0) + 1);
            }
            addCount(filters.children[1], counts.get("") || 0);
            filters.children[1].disabled = false;
            destinations = collections;
            for (const button of form.querySelectorAll(".move-collection")) button.disabled = false;
            for (const collection of collections) {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "secondary";
                button.dataset.filter = String(collection.id);
                button.setAttribute("aria-pressed", "false");
                button.textContent = collection.name;
                addCount(button, counts.get(button.dataset.filter) || 0);
                filters.append(button);
            }
        } catch {
            document.getElementById("collection-error").hidden = false;
        }
    }
    loadFilters();

    form.addEventListener("click", async event => {
        const button = event.target.closest(".move-collection");
        if (!button) return;
        const card = button.closest(".snapshot-card");
        const id = card.querySelector(".snapshot-choice").value;
        const status = document.getElementById("move-status");
        status.textContent = "";
        const options = destinations.map(c => ({
            value: String(c.id), name: c.name, disabled: String(c.id) === card.dataset.collection
        }));
        if (!options.some(option => !option.disabled)) {
            status.textContent = "Для переноса нужна другая коллекция. Создай её при сохранении замера.";
            status.scrollIntoView({block: "nearest"});
            return;
        }
        const target = await pickCollection(options, card.dataset.collection, "Перенести замер № " + id, "Перенести");
        if (target === undefined) return;
        button.disabled = true;
        try {
            const result = await fetch("/api/collections/change/" + id + "/" + target, {method: "POST"});
            if (!result.ok) throw new Error();
            const readback = await fetch("/api/snapshots", {cache: "no-store"});
            if (!readback.ok) throw new Error();
            const {snapshots} = await readback.json();
            const saved = snapshots.find(s => String(s.id) === id);
            if (String(saved?.collection_id) === target) {
                window.location.reload();
                return;
            }
            status.textContent = "Сервер ответил, но коллекция замера не изменилась.";
        } catch {
            status.textContent = "Не удалось подтвердить перенос. Обнови избранное и проверь коллекцию.";
        } finally {
            button.disabled = false;
        }
        status.scrollIntoView({block: "nearest"});
    });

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
        cards.find(card => !card.closest(".snapshot-card").hidden)?.focus();
    });
    window.addEventListener("pageshow", event => {
        if (event.persisted) window.location.reload();
        else refresh();
    });
    refresh();
})();
