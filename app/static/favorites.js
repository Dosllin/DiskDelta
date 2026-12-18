(() => {
    const byId = id => document.getElementById(id);
    const form = byId("snapshot-selection");
    const filters = byId("collection-filters");
    const status = byId("work-status");
    const editor = byId("edit-dialog");
    const menu = byId("record-dialog");
    const allRecords = () => [...form.querySelectorAll(".record")];
    let collections = [];
    let loaded = false;
    let active = "all";
    let record;
    let editAction;
    let editing = false;

    async function request(url, method = "GET", data) {
        const options = {method};
        if (data instanceof FormData) options.body = data;
        else if (data !== undefined) {
            options.headers = {"Content-Type": "application/json"};
            options.body = JSON.stringify(data);
        }
        const response = await fetch(url, options);
        if (!response.ok) {
            const messages = {401: "Войдите в аккаунт.", 403: "Доступ запрещён.", 404: "Запись недоступна. Обновите страницу.", 422: "Проверьте формат и содержимое данных."};
            throw new Error(messages[response.status] || "Сервер не смог выполнить запрос.");
        }
        return response.json();
    }

    const layout = document.querySelector(".library-layout");
    const layoutButtons = layout.querySelectorAll("[data-layout-choice]");
    function setLayout(value) {
        layout.dataset.layout = value === "list" ? "list" : "cards";
        for (const button of layoutButtons) {
            button.setAttribute("aria-pressed", String(button.dataset.layoutChoice === layout.dataset.layout));
        }
    }
    try { setLayout(localStorage.getItem("diskdelta.favorites.layout")); } catch { setLayout("cards"); }
    for (const button of layoutButtons) button.onclick = () => {
        setLayout(button.dataset.layoutChoice);
        try { localStorage.setItem("diskdelta.favorites.layout", layout.dataset.layout); } catch { /* Optional preference. */ }
    };

    function updatePair() {
        const choices = [...form.querySelectorAll(".snapshot-choice")];
        const selected = choices.filter(c => c.checked).sort((a, b) =>
            a.dataset.time.localeCompare(b.dataset.time) || Number(a.value) - Number(b.value));
        const ready = selected.length === 2;
        form.elements.before_id.value = ready ? selected[0].value : "";
        form.elements.after_id.value = ready ? selected[1].value : "";
        byId("clear").hidden = !selected.length;
        byId("run-compare").disabled = !ready;
        byId("selection-hint").hidden = ready;
        byId("selection-status").textContent = ready
            ? "До: № " + selected[0].value + " · После: № " + selected[1].value
            : "Выбрано " + selected.length + " из 2";
        for (const choice of choices) {
            choice.disabled = ready && !choice.checked;
            choice.closest("label").querySelector(".selection-role").textContent =
                ready && choice.checked ? (choice === selected[0] ? "До" : "После") : "";
        }
        form.querySelector(".selection-bar").hidden = !choices.length;
    }

    function render() {
        const records = allRecords();
        const counts = new Map();
        for (const row of records) {
            const key = row.dataset.collection;
            counts.set(key, (counts.get(key) || 0) + 1);
            row.hidden = active !== "all" && key !== active;
        }
        const options = [{id: "all", name: "Все замеры"}, {id: "", name: "Без коллекции"}, ...collections];
        const focusKey = filters.contains(document.activeElement) ? document.activeElement.dataset.filter : null;
        filters.replaceChildren();
        for (const option of options) {
            const key = String(option.id);
            const button = document.createElement("button");
            button.type = "button";
            button.dataset.filter = key;
            button.className = "secondary";
            button.setAttribute("aria-pressed", String(key === active));
            const count = document.createElement("span");
            count.className = "filter-count";
            count.textContent = key === "all" ? records.length : counts.get(key) || 0;
            button.append(document.createTextNode(option.name), count);
            filters.append(button);
            if (key === active) byId("active-title").textContent = option.name;
            if (key === focusKey) button.focus();
        }
        for (const group of form.querySelectorAll(".folder-group")) {
            const count = group.querySelectorAll(".record:not([hidden])").length;
            group.hidden = !count;
            group.style.setProperty("--card-columns", Math.min(count, 4));
            group.querySelector(".count").textContent = count;
        }
        byId("collection-actions").hidden = !active || active === "all";
        byId("collection-empty").hidden = records.some(row => !row.hidden);
        updatePair();
    }

    function edit({title, text = "", name, apply, danger = false, submit}) {
        byId("edit-heading").textContent = title;
        byId("edit-text").textContent = text;
        byId("edit-text").hidden = !text;
        const field = editor.querySelector("input");
        byId("edit-field").hidden = field.disabled = name === undefined;
        field.value = name ?? "";
        byId("edit-apply").textContent = apply;
        byId("edit-apply").classList.toggle("destructive", danger);
        byId("edit-error").textContent = "";
        editAction = submit;
        editor.showModal();
        if (!field.disabled) field.select();
        else editor.querySelector("[data-close]").focus();
    }
    editor.querySelector("form").onsubmit = async event => {
        event.preventDefault();
        if (editing) return;
        const field = editor.querySelector("input");
        field.value = field.value.trim();
        if (!field.disabled && !field.reportValidity()) return;
        editing = true;
        byId("edit-apply").disabled = true;
        editor.querySelector("[data-close]").disabled = true;
        try {
            await editAction(field.value);
            editor.close();
            render();
        } catch (error) {
            byId("edit-error").textContent = error.message;
        } finally {
            editing = false;
            byId("edit-apply").disabled = false;
            editor.querySelector("[data-close]").disabled = false;
        }
    };
    editor.addEventListener("cancel", event => { if (editing) event.preventDefault(); });
    for (const close of document.querySelectorAll("[data-close]")) close.onclick = () => close.closest("dialog").close();
    filters.onclick = event => {
        const button = event.target.closest("[data-filter]");
        if (button) { active = button.dataset.filter; render(); }
    };
    const sortCollections = () => collections.sort((a, b) => a.name.localeCompare(b.name, "ru"));
    byId("new-collection").onclick = () => edit({
        title: "Новая коллекция", name: "", apply: "Создать",
        submit: async name => {
            const created = await request("/api/collections", "POST", {name});
            collections.push(created);
            sortCollections();
            active = String(created.id);
        }
    });
    byId("rename-collection").onclick = () => {
        const selected = collections.find(c => String(c.id) === active);
        edit({title: "Переименовать коллекцию", name: selected.name, apply: "Сохранить",
            submit: async name => {
                const result = await request("/api/collections/rename/" + selected.id, "POST", {name});
                selected.name = result.name;
                sortCollections();
            }});
    };
    byId("delete-collection").onclick = () => {
        const selected = collections.find(c => String(c.id) === active);
        edit({title: "Удалить «" + selected.name + "»?", text: "Замеры останутся в избранном без коллекции.",
            apply: "Удалить", danger: true, submit: async () => {
                await request("/api/collections/" + selected.id, "POST");
                for (const row of allRecords()) if (row.dataset.collection === active) row.dataset.collection = "";
                collections = collections.filter(c => c.id !== selected.id);
                active = "";
            }});
    };

    const recordId = () => record.querySelector("input").value;
    form.onclick = event => {
        const button = event.target.closest(".record-actions");
        if (!button) return;
        record = button.closest(".record");
        byId("record-heading").textContent = "Замер № " + recordId();
        byId("record-export").href = "/api/snapshots/export?snapshot_id=" + recordId();
        byId("record-move").disabled = !loaded;
        menu.showModal();
    };
    byId("record-export").onclick = () => menu.close();
    byId("record-delete").onclick = () => {
        const row = record;
        const id = recordId();
        menu.close();
        edit({title: "Удалить замер № " + id + "?", text: "Он исчезнет из избранного и сравнения.",
            apply: "Удалить", danger: true, submit: async () => {
                await request("/api/snapshots/delete?snapshots_id=" + id, "POST");
                row.remove();
                showStatus(status, "Замер № " + id + " удалён.");
            }});
    };
    byId("record-move").onclick = async () => {
        const row = record;
        const id = recordId();
        menu.close();
        const options = [{value: "", name: "Без коллекции"}, ...collections.map(c => ({value: String(c.id), name: c.name}))];
        const target = await pickCollection(options, row.dataset.collection, "Коллекция замера № " + id, "Сохранить");
        if (target === undefined || target === row.dataset.collection) return;
        const opener = row.querySelector(".record-actions");
        opener.disabled = true;
        try {
            const result = await request("/api/collections/change/" + id + "/collection", "POST", {collection_id: target ? Number(target) : null});
            row.dataset.collection = String(result.collection_id ?? "");
            render();
            showStatus(status, "Коллекция замера № " + id + " изменена.");
        } catch (error) { showStatus(status, error.message, true); }
        finally { opener.disabled = false; }
    };
    form.onchange = updatePair;
    form.onsubmit = event => { updatePair(); if (byId("run-compare").disabled) event.preventDefault(); };
    byId("clear").onclick = () => {
        for (const choice of form.querySelectorAll(":checked")) choice.checked = false;
        updatePair();
    };
    byId("import-file").onchange = async event => {
        const input = event.target;
        if (!input.files.length) return;
        const data = new FormData();
        data.append("file", input.files[0]);
        input.disabled = true;
        showStatus(status, "Импортируем замер…");
        try {
            const imported = await request("/api/snapshots/import", "POST", data);
            // Changing only the fragment keeps the old server-rendered list in the browser.
            location.assign("/favorites?imported=" + imported.id + "#snapshot-" + imported.id);
        } catch (error) { showStatus(status, error.message, true); }
        finally { input.disabled = false; input.value = ""; }
    };
    const importedId = new URLSearchParams(location.search).get("imported");
    if (importedId && byId("snapshot-" + importedId)) {
        showStatus(status, "Замер № " + importedId + " импортирован в избранное.");
        history.replaceState(null, "", "/favorites#snapshot-" + importedId);
    }
    const accounts = byId("accounts");
    if (accounts) byId("accounts-open").onclick = async () => {
        const message = accounts.querySelector("[role=status]");
        const list = byId("user-list");
        list.replaceChildren();
        accounts.showModal();
        showStatus(message, "Загружаем аккаунты…");
        try {
            const result = await request("/api/admin/users");
            showStatus(message, "");
            for (const user of result.users) {
                const row = document.createElement("div");
                const label = document.createElement("strong");
                const state = document.createElement("small");
                const action = document.createElement("button");
                const self = String(user.id) === accounts.dataset.viewer;
                label.textContent = user.username;
                label.append(state);
                action.className = "secondary";
                function display() {
                    row.dataset.blocked = String(user.is_blocked);
                    state.textContent = (user.role === "admin" ? "Администратор" : "Пользователь") + (user.is_blocked ? " · Заблокирован" : "");
                    action.textContent = self ? "Ваш аккаунт" : user.is_blocked ? "Разблокировать" : "Заблокировать";
                    action.disabled = self;
                }
                action.onclick = async () => {
                    action.disabled = true;
                    try {
                        const updated = await request("/api/admin/users/" + user.id, "PATCH", {is_block: !user.is_blocked});
                        user.is_blocked = updated.is_blocked;
                        showStatus(message, user.username + (user.is_blocked ? " заблокирован." : " разблокирован."));
                    } catch (error) { showStatus(message, error.message, true); }
                    finally { display(); }
                };
                display();
                row.append(label, action);
                list.append(row);
            }
        } catch (error) { showStatus(message, error.message, true); }
    };
    render();
    byId("new-collection").disabled = true;
    request("/api/collections").then(result => {
        collections = result.collections;
        loaded = true;
        byId("new-collection").disabled = false;
        render();
    }).catch(() => { byId("collection-error").hidden = false; });
    window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
})();
