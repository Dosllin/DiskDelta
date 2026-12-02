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
    renderFileList(collectFiles(input.files));
    input.value = ""; // Позволяет снова выбрать ту же папку.
});

prev.addEventListener("click", () => renderPage(currentPage - 1));
next.addEventListener("click", () => renderPage(currentPage + 1));

if (!("webkitdirectory" in input)) {
    input.disabled = true;
    notice.textContent = "Этот браузер не поддерживает выбор папки. Попробуйте Chrome или Edge.";
}
