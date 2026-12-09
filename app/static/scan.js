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
let firstSnapshot = null;

const rememberButton = document.getElementById("remember");
const compareButton = document.getElementById("compare");
const compareStatus = document.getElementById("compare-status");
const comparison = document.getElementById("comparison");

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
    const units = ["Байт", "КБ", "МБ", "ГБ", "ТБ", "ПБ"];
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
    renderPage(1);
}

input.addEventListener("change", () => {
    if (!input.files.length) {
        results.hidden = true;
        notice.hidden = false;
        notice.textContent = "Браузер не передал файлы. Выберите непустую папку.";
        return;
    }
    currentSnapshot = collectFiles(input.files);
    renderFileList(currentSnapshot);

    comparison.hidden = true;
    compareButton.disabled = firstSnapshot === null;

    if (firstSnapshot === null) {
        compareStatus.textContent = "Запомните этот замер, чтобы сравнить его со следующим.";
    } else {
        compareStatus.textContent =
            `До — ${firstSnapshot.root_name}, файлов: ${firstSnapshot.files.length}. ` +
            `После — ${currentSnapshot.root_name}, файлов: ${currentSnapshot.files.length}.`;
    }
    input.value = ""; // Позволяет снова выбрать ту же папку.
});

prev.addEventListener("click", () => renderPage(currentPage - 1));
next.addEventListener("click", () => renderPage(currentPage + 1));

if (!("webkitdirectory" in input)) {
    input.disabled = true;
    notice.textContent = "Этот браузер не поддерживает выбор папки. Попробуйте Chrome или Edge.";
}
rememberButton.addEventListener("click", () => {
    firstSnapshot = currentSnapshot;

    rememberButton.textContent = "Взять текущий замер за первый";
    compareButton.disabled = true;
    comparison.hidden = true;

    compareStatus.textContent =
        `Первый замер сохранён в этой вкладке. Файлов: ${firstSnapshot.files.length}. ` +
        "Теперь выберите папку повторно.";
});

compareButton.addEventListener("click", async () => {
    compareButton.disabled = true;
    rememberButton.disabled = true;
    input.disabled = true;
    comparison.hidden = true;
    compareStatus.textContent = "Сравниваем замеры…";

    try {
        const response = await fetch("/api/compare", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                before: firstSnapshot,
                after: currentSnapshot
            })
        });

        if (!response.ok) {
            const error = await response.json().catch(() => null);
            const message = error?.detail?.[0]?.msg;
            throw new Error(message || `Сервер вернул ошибку ${response.status}`);
        }

        const result = await response.json();

        renderChanges("folder-changes", result.folders);
        renderChanges("file-changes", result.files);

        comparison.hidden = false;
        compareStatus.textContent = `Изменений среди файлов: ${result.files.length}.`;
    } catch (error) {
        compareStatus.textContent = `Не удалось сравнить замеры. ${error.message}`;
    } finally {
        compareButton.disabled = false;
        rememberButton.disabled = false;
        input.disabled = false;
    }
});

function renderChanges(containerId, changes) {
    const container = document.getElementById(containerId);
    container.replaceChildren();

    if (changes.length === 0) {
        container.textContent = "Изменений нет.";
        return;
    }

    const labels = {
        added: "Добавлено",
        deleted: "Удалено",
        changed: "Размер изменился",
        unchanged: "Размер прежний"
    };

    const table = document.createElement("table");
    const header = table.createTHead().insertRow();

    for (const title of ["Путь", "Статус", "Было", "Стало", "Разница"]) {
        const cell = document.createElement("th");
        cell.textContent = title;
        header.appendChild(cell);
    }

    const body = table.createTBody();

    for (const item of changes) {
        const row = body.insertRow();

        let sign = "";
        if (item.delta > 0) sign = "+";
        if (item.delta < 0) sign = "−";

        row.insertCell().textContent = item.path === "." ? "Вся папка" : item.path;
        row.insertCell().textContent = labels[item.status];
        row.insertCell().textContent = item.status === "added" ? "—" : formatBytes(item.before);
        row.insertCell().textContent = item.status === "deleted" ? "—" : formatBytes(item.after);
        row.insertCell().textContent = sign + formatBytes(Math.abs(item.delta));
    }

    container.appendChild(table);
}


async function restoreFirstSnapshot() {
    const id = localStorage.getItem("firstSnapshotId");
    if (id === null) return;

    const pickerWasDisabled = input.disabled;
    input.disabled = true;

    try {
        const response = await fetch(`/api/snapshots/${id}`);

        if (response.status === 404) {
            localStorage.removeItem("firstSnapshotId");
            notice.textContent = "Сохранённый замер удалён. Выбери папку для нового замера.";
            return;
        }

        if (!response.ok) {
            throw new Error(`Сервер вернул код ${response.status}`);
        }

        firstSnapshot = await response.json();
        notice.textContent =
            `Первый замер загружен: ${firstSnapshot.root_name}. Выбери папку для сравнения.`;
    } catch (error) {
        notice.textContent = `Не удалось загрузить первый замер. ${error.message}`;
    } finally {
        input.disabled = pickerWasDisabled;
    }
}

restoreFirstSnapshot();