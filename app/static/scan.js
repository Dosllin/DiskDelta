"use strict";

const input = document.getElementById("folder-input");
const notice = document.getElementById("notice");
const results = document.getElementById("results");
const rows = document.getElementById("file-rows");
const prev = document.getElementById("prev");
const next = document.getElementById("next");
const number = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });

const pageSize = 100;
let currentPage = 1;
let files = [];
let currentSnapshot = null;
let saved = false;
let saving = false;
let awaitingLogin = false;
const star = document.getElementById("remember");
const saveStatus = document.getElementById("save-status");
const favoriteLink = document.getElementById("open-favorite");
const collectionFields = document.getElementById("collection-fields");
const collectionSelect = document.getElementById("snapshot-collection");
const collectionName = document.getElementById("collection-name");
let loadingCollections = false;
let destinations = [];

function chooseDestination(value, name) {
    collectionSelect.value = value;
    collectionSelect.firstElementChild.textContent = name;
    collectionName.hidden = value !== "new";
}

async function loadCollections() {
    loadingCollections = true;
    collectionFields.hidden = false;
    destinations = [];
    chooseDestination("", "Без коллекции");
    collectionName.hidden = true;
    collectionName.value = "";
    updateStar();
    try {
        const response = await fetch("/api/collections");
        if (response.status === 401) {
            collectionFields.hidden = true;
            return;
        }
        if (!response.ok) throw new Error();
        const { collections } = await response.json();
        destinations = collections;
    } catch {
        saveStatus.textContent = "Не удалось загрузить коллекции. Можно сохранить без коллекции или обновить страницу.";
    } finally {
        loadingCollections = false;
        updateStar();
    }
}

collectionSelect.addEventListener("click", async () => {
    const options = [
        {value: "", name: "Без коллекции"},
        ...destinations.map(c => ({value: String(c.id), name: c.name})),
        {value: "new", name: "+ Новая коллекция"}
    ];
    const value = await pickCollection(options, collectionSelect.value, "Коллекция замера", "Выбрать");
    if (value === undefined) return;
    chooseDestination(value, options.find(o => o.value === value).name);
    if (!collectionName.hidden) collectionName.focus();
});

function collectFiles(fileList) {
    // У всех путей одна корневая папка. Сохраняем её имя отдельно.
    const root = fileList[0].webkitRelativePath.split("/")[0];
    const entries = [];
    for (const file of fileList) {
        entries.push({
            path: file.webkitRelativePath.slice(root.length + 1),
            size_bytes: file.size
        });
    }
    return { root_name: root, files: entries };
}

function formatBytes(bytes) {
    const units = ["Б", "КиБ", "МиБ", "ГиБ", "ТиБ", "ПиБ", "ЭиБ"];
    let unit = 0;
    while (bytes >= 1024 && unit < units.length - 1) {
        bytes /= 1024;
        unit++;
    }
    return number.format(bytes) + " " + units[unit];
}

function renderPage(page) {
    currentPage = page;
    const start = (page - 1) * pageSize;
    const pageCount = Math.ceil(files.length / pageSize);

    // Даже для большой папки создаём только 100 строк за раз.
    rows.replaceChildren();
    for (const file of files.slice(start, start + pageSize)) {
        const row = rows.insertRow();
        row.insertCell().textContent = file.path;
        const size = row.insertCell();
        size.textContent = formatBytes(file.size_bytes);
        size.title = number.format(file.size_bytes) + " Б";
    }

    document.getElementById("pages").hidden = pageCount <= 1;
    document.getElementById("page-number").textContent = page + " из " + pageCount;
    prev.disabled = page === 1;
    next.disabled = page === pageCount;
}

function renderFileList(result) {
    files = result.files.sort((a, b) => b.size_bytes - a.size_bytes);
    let total = 0;
    for (const file of files) {
        total += file.size_bytes;
    }

    document.getElementById("folder-name").textContent = result.root_name;
    document.getElementById("file-count").textContent = number.format(files.length);
    document.getElementById("total-size").textContent = formatBytes(total);
    document.getElementById("exact-size").textContent =
        total >= 1024 ? number.format(total) + " Б" : "";

    notice.hidden = true;
    results.hidden = false;
    document.querySelector("[data-atlas]").dispatchEvent(new CustomEvent("scan-map", {detail: result}));
    renderPage(1);
}

function updateStar() {
    star.querySelector("span").textContent = saved ? "Сохранено" : saving ? "Сохраняем…" : "Сохранить замер";
    star.disabled = saving || saved || loadingCollections;
    collectionSelect.disabled = star.disabled;
    collectionName.disabled = star.disabled;
    star.classList.toggle("is-saved", saved);
    const label = saved ? "Замер сохранён в избранном" : "Сохранить замер в избранное";
    star.title = label;
    star.setAttribute("aria-label", label);
    favoriteLink.hidden = !saved;
}

input.addEventListener("change", () => {
    if (!input.files.length) return;
    currentSnapshot = collectFiles(input.files);
    renderFileList(currentSnapshot);
    saved = false;
    awaitingLogin = false;
    saveStatus.textContent = "";
    updateStar();
    input.value = "";
});

prev.addEventListener("click", () => renderPage(currentPage - 1));
next.addEventListener("click", () => renderPage(currentPage + 1));

if (!("webkitdirectory" in input)) {
    input.disabled = true;
    notice.textContent = "Этот браузер не поддерживает выбор папки.";
}

async function saveSnapshot() {
    if (!currentSnapshot || saving || saved || loadingCollections) return;
    if (collectionSelect.value === "new") {
        collectionName.value = collectionName.value.trim();
        if (!collectionName.reportValidity()) return;
    }
    saving = true;
    input.disabled = true;
    updateStar();
    saveStatus.textContent = "Сохраняем замер…";
    try {
        if (collectionSelect.value === "new") {
            const created = await fetch("/api/collections", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: collectionName.value })
            });
            if (created.status === 401) {
                promptForLogin();
                return;
            }
            if (!created.ok) {
                saveStatus.textContent = "Не удалось создать коллекцию. Проверь название и попробуй ещё раз.";
                return;
            }
            const collection = await created.json();
            destinations.push(collection);
            chooseDestination(String(collection.id), collection.name);
            collectionName.hidden = true;
            collectionName.value = "";
        }
        const response = await fetch("/api/snapshots", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                ...currentSnapshot,
                collection_id: collectionSelect.value ? Number(collectionSelect.value) : null
            })
        });
        if (response.status === 401) {
            promptForLogin();
        } else if (response.status === 201) {
            saved = true;
            saveStatus.textContent = collectionSelect.value
                ? "Замер сохранён в коллекции «" + collectionSelect.firstElementChild.textContent + "»."
                : "Замер сохранён.";
        } else if (response.status === 404) {
            await loadCollections();
            saveStatus.textContent = "Коллекция недоступна. Выбери, куда сохранить замер.";
        } else {
            saveStatus.textContent = "Не удалось сохранить замер. Попробуй ещё раз.";
        }
    } catch {
        saveStatus.textContent = "Ответ не получен. Перед повтором проверь избранное.";
    } finally {
        saving = false;
        input.disabled = false;
        updateStar();
    }
}

star.addEventListener("click", saveSnapshot);
function promptForLogin() {
    saveStatus.textContent = "Войди, чтобы сохранить этот замер.";
    awaitingLogin = true;
    document.getElementById("account-link").click();
}

if (document.getElementById("account-link").hidden) loadCollections();
document.addEventListener("account-login", async () => {
    const resumeSave = awaitingLogin;
    awaitingLogin = false;
    saved = false;
    saveStatus.textContent = "";
    await loadCollections();
    if (resumeSave && !saveStatus.textContent) {
        if (destinations.length === 0) {
            saveSnapshot();
        } else {
            saveStatus.textContent = "Выбери коллекцию и нажми «Сохранить замер».";
            collectionSelect.focus();
        }
    }
});
document.getElementById("account-dialog")?.addEventListener("close", () => {
    awaitingLogin = false;
});
