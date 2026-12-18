"use strict";

const input = document.getElementById("folder-input");
const dropZone = document.getElementById("folder-drop");
const dropTitle = document.getElementById("drop-title");
const pickerSupported = "webkitdirectory" in input;
let readingFolder = false;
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
        showStatus(saveStatus, "Не удалось загрузить коллекции. Можно сохранить без коллекции или обновить страницу.", true);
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

    results.hidden = false;
    document.querySelector("[data-atlas]").dispatchEvent(new CustomEvent("scan-map", {detail: result}));
    renderPage(1);
}

function updateStar() {
    star.querySelector("span").textContent = saved ? "Сохранено" : saving ? "Сохраняем…" : "Сохранить замер";
    star.disabled = readingFolder || saving || saved || loadingCollections;
    collectionSelect.disabled = star.disabled;
    collectionName.disabled = star.disabled;
    star.classList.toggle("is-saved", saved);
    const label = saved ? "Замер сохранён в избранном" : "Сохранить замер в избранное";
    star.title = label;
    star.setAttribute("aria-label", label);
    favoriteLink.hidden = !saved;
}

function displaySnapshot(snapshot) {
    currentSnapshot = snapshot;
    renderFileList(snapshot);
    saved = false;
    awaitingLogin = false;
    showStatus(saveStatus, "");
    showStatus(notice, files.length ? "Для нового замера перетащите другую папку или выберите её вручную." : "В папке нет файлов. Размер замера — 0 Б.");
    updateStar();
}

input.addEventListener("change", () => {
    if (!input.files.length || saving || readingFolder) return;
    displaySnapshot(collectFiles(input.files));
    input.value = "";
});

async function readDroppedFolder(root) {
    const entries = [];
    const folders = [{directory: root, prefix: ""}];
    while (folders.length) {
        const {directory, prefix} = folders.pop();
        const reader = directory.createReader();
        while (true) {
            const batch = await new Promise((ok, fail) => reader.readEntries(ok, fail));
            if (!batch.length) break;
            const leaves = [];
            for (const child of batch) {
                if (child.isDirectory) folders.push({directory: child, prefix: prefix + child.name + "/"});
                else leaves.push(child);
            }
            for (let i = 0; i < leaves.length; i += 32) {
                const part = await Promise.all(leaves.slice(i, i + 32).map(async child => {
                    const file = await new Promise((ok, fail) => child.file(ok, fail));
                    return {path: prefix + child.name, size_bytes: file.size};
                }));
                entries.push(...part);
            }
            showStatus(notice, "Читаем «" + root.name + "» · файлов: " + number.format(entries.length));
        }
    }
    return {root_name: root.name, files: entries};
}

const isFileDrag = event => Array.from(event.dataTransfer?.types || []).includes("Files");
function highlightDrop(active) {
    dropZone.classList.toggle("is-over", active);
    dropTitle.textContent = active ? "Отпустите папку для анализа" : "Перетащите папку сюда";
}
dropZone.addEventListener("dragover", event => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = saving || readingFolder ? "none" : "copy";
    if (!saving && !readingFolder && !dropZone.classList.contains("is-over")) highlightDrop(true);
});
dropZone.addEventListener("dragleave", event => {
    if (!dropZone.contains(event.relatedTarget)) highlightDrop(false);
});
// Keep an accidental drop outside the target from opening the file over the current scan.
for (const name of ["dragover", "drop"]) {
    window.addEventListener(name, event => {
        if (isFileDrag(event)) {
            event.preventDefault();
            if (!dropZone.contains(event.target)) event.dataTransfer.dropEffect = "none";
        }
    });
}
dropZone.addEventListener("drop", async event => {
    event.preventDefault();
    highlightDrop(false);
    if (saving || readingFolder) return;
    const items = Array.from(event.dataTransfer.items || []).filter(item => item.kind === "file");
    if (items.length !== 1) {
        showStatus(notice, "Перетащите одну папку целиком.", true);
        return;
    }
    const item = items[0];
    const getEntry = item.getAsEntry || item.webkitGetAsEntry;
    if (!getEntry) {
        showStatus(notice, "Этот браузер не поддерживает перенос папок. Используйте кнопку выбора.", true);
        return;
    }
    const directory = getEntry.call(item);
    if (!directory?.isDirectory) {
        showStatus(notice, "Для замера нужна папка. Перетащите её целиком.", true);
        return;
    }
    readingFolder = true;
    input.disabled = true;
    updateStar();
    showStatus(notice, "Читаем «" + directory.name + "»…");
    try {
        displaySnapshot(await readDroppedFolder(directory));
    } catch {
        showStatus(notice, "Не удалось прочитать папку полностью. Проверьте доступ к файлам и выберите папку ещё раз.", true);
    } finally {
        readingFolder = false;
        input.disabled = !pickerSupported;
        updateStar();
    }
});

prev.addEventListener("click", () => renderPage(currentPage - 1));
next.addEventListener("click", () => renderPage(currentPage + 1));

if (!pickerSupported) {
    input.disabled = true;
    showStatus(notice, "Этот браузер не поддерживает выбор папки.", true);
}

async function saveSnapshot() {
    if (!currentSnapshot || readingFolder || saving || saved || loadingCollections) return;
    if (collectionSelect.value === "new") {
        collectionName.value = collectionName.value.trim();
        if (!collectionName.reportValidity()) return;
    }
    saving = true;
    input.disabled = true;
    updateStar();
    showStatus(saveStatus, "Сохраняем замер…");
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
                showStatus(saveStatus, "Не удалось создать коллекцию. Проверьте название и попробуйте ещё раз.", true);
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
            showStatus(saveStatus, collectionSelect.value
                ? "Замер сохранён в коллекции «" + collectionSelect.firstElementChild.textContent + "»."
                : "Замер сохранён.");
        } else if (response.status === 404) {
            await loadCollections();
            showStatus(saveStatus, "Коллекция недоступна. Выберите, куда сохранить замер.", true);
        } else {
            showStatus(saveStatus, "Не удалось сохранить замер. Попробуйте ещё раз.", true);
        }
    } catch {
        showStatus(saveStatus, "Ответ не получен. Перед повтором проверьте избранное.", true);
    } finally {
        saving = false;
        input.disabled = !pickerSupported;
        updateStar();
    }
}

star.addEventListener("click", saveSnapshot);
function promptForLogin() {
    showStatus(saveStatus, "Войдите, чтобы сохранить этот замер.");
    awaitingLogin = true;
    document.getElementById("account-link").click();
}

if (document.getElementById("account-link").hidden) loadCollections();
document.addEventListener("account-login", async () => {
    const resumeSave = awaitingLogin;
    awaitingLogin = false;
    saved = false;
    showStatus(saveStatus, "");
    await loadCollections();
    if (resumeSave && !saveStatus.textContent) {
        if (destinations.length === 0) {
            saveSnapshot();
        } else {
            showStatus(saveStatus, "Выберите коллекцию и нажмите «Сохранить замер».");
            collectionSelect.focus();
        }
    }
});
document.getElementById("account-dialog")?.addEventListener("close", () => {
    awaitingLogin = false;
});
