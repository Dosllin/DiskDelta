(() => {
    const panel = document.querySelector("[data-atlas]");
    if (!panel) return;
    const plot = panel.querySelector(".atlas-plot");
    const body = panel.querySelector(".atlas-body");
    const items = panel.querySelector(".atlas-items");
    const crumbs = panel.querySelector(".atlas-crumbs");
    const detail = panel.querySelector(".atlas-detail");
    const up = panel.querySelector(".atlas-up");
    const nesting = panel.querySelector(".atlas-nesting");
    try { nesting.checked = localStorage.getItem("diskdelta.map.miniatures") !== "off"; } catch { /* Optional preference. */ }
    nesting.onchange = () => {
        try { localStorage.setItem("diskdelta.map.miniatures", nesting.checked ? "on" : "off"); } catch { /* Optional preference. */ }
        render();
    };
    up.onclick = () => { if (folder?.parent) openFolder(folder.parent, true); };
    const comparison = document.getElementById("map-changes");
    const units = ["Б", "КиБ", "МиБ", "ГиБ", "ТиБ", "ПиБ", "ЭиБ"];
    const number = new Intl.NumberFormat("ru", {maximumFractionDigits: 2});
    const percent = new Intl.NumberFormat("ru", {style: "percent", maximumFractionDigits: 1});
    const pageSize = 24;
    let mode = comparison ? "gain" : "size";
    let root;
    let folder;
    let entries;
    let rootName;
    let page = 0;
    let selected;

    function bytes(value) {
        let unit = 0;
        while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
        return number.format(value) + " " + units[unit];
    }
    function measure(node) {
        return (mode === "gain" ? "+" : mode === "loss" ? "−" : "") + bytes(node.weight);
    }
    function build() {
        root = {name: rootName, children: new Map(), weight: 0};
        for (const entry of entries) {
            const weight = mode === "size" ? entry.size_bytes : mode === "gain" ? entry.delta : -entry.delta;
            if (!(weight > 0)) continue;
            const parts = entry.path.split("/");
            let parent = root;
            parent.weight += weight;
            for (let i = 0; i < parts.length; i++) {
                const name = parts[i];
                const isFolder = i < parts.length - 1;
                const key = isFolder ? name + "/" : name;
                let node = parent.children.get(key);
                if (!node) {
                    node = {name, weight: 0, parent, children: isFolder ? new Map() : null};
                    parent.children.set(key, node);
                }
                node.weight += weight;
                parent = node;
            }
        }
        openFolder(root);
    }
    function openFolder(node, navigate = false) {
        const changed = folder !== node || page !== 0;
        folder = node;
        page = 0;
        selected = null;
        items.scrollTop = 0;
        render();
        if (navigate) {
            crumbs.lastElementChild?.focus({preventScroll: true});
            if (changed) reveal();
        }
    }
    function reveal() {
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
            body.animate([{opacity: 0.25}, {opacity: 1}], {duration: 190, easing: "ease-out"});
        }
    }
    function pick(node) {
        if (node.children) { openFolder(node, true); return; }
        selected = node;
        detail.textContent = describe(node);
        for (const el of panel.querySelectorAll("[data-leaf]")) el.setAttribute("aria-pressed", String(el.dataset.leaf === node.name));
    }
    function describe(node) {
        return node.name + " · " + measure(node) + " · " + percent.format(node.weight / folder.weight);
    }
    function element(tag, value) {
        const node = document.createElement(tag);
        node.textContent = value;
        return node;
    }
    // Split consecutive groups along the longer edge. Area stays proportional to bytes.
    function tiles(nodes, total, x, y, width, height, output) {
        if (nodes.length === 1) {
            output.push({node: nodes[0], x, y, width, height});
            return;
        }
        let split = 1;
        let sum = nodes[0].weight;
        while (split < nodes.length - 1 && Math.abs(sum + nodes[split].weight - total / 2) < Math.abs(sum - total / 2)) {
            sum += nodes[split++].weight;
        }
        const alongX = width >= height;
        const cut = (alongX ? width : height) * sum / total;
        tiles(nodes.slice(0, split), sum, x, y, alongX ? cut : width, alongX ? height : cut, output);
        tiles(nodes.slice(split), total - sum, alongX ? x + cut : x, alongX ? y : y + cut,
            alongX ? width - cut : width, alongX ? height : height - cut, output);
    }

    function ordered(node) {
        if (!node.ordered) {
            node.ordered = [...node.children.values()].sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name, "ru"));
        }
        return node.ordered;
    }

    function pageOf(children, start, limit) {
        const visible = children.slice(start, start + limit);
        const firstHidden = start + visible.length;
        if (firstHidden < children.length) {
            let weight = 0;
            for (let i = firstHidden; i < children.length; i++) weight += children[i].weight;
            visible.push({name: "Ещё " + (children.length - firstHidden), more: true, weight});
        }
        return visible;
    }

    function rectangles(nodes, width, height) {
        const result = [];
        tiles(nodes, nodes.reduce((sum, node) => sum + node.weight, 0), 0, 0, width, height, result);
        return result;
    }

    function place(el, rect) {
        Object.assign(el.style, {left: rect.x + "px", top: rect.y + "px", width: rect.width + "px", height: rect.height + "px"});
    }

    function kind(node) {
        if (node.more) return "more";
        return node.children ? "folder" : "file";
    }

    function titleLabel(node) {
        const label = element("span", "");
        label.className = "atlas-name";
        const icon = element("i", "");
        icon.className = "kind-icon " + kind(node);
        icon.setAttribute("aria-hidden", "true");
        label.append(icon, element("b", node.name));
        return label;
    }

    function addPreview(button, node, width, height) {
        if (!nesting.checked || !node.children || width < 68 || height < 68) return;
        const preview = element("span", "");
        preview.className = "atlas-preview";
        preview.setAttribute("aria-hidden", "true");
        // Pixel coordinates use the actual inset box, including the tile's border.
        button.append(preview);
        const w = preview.clientWidth;
        const h = preview.clientHeight;
        if (!w || !h) return;
        for (const [i, rect] of rectangles(pageOf(ordered(node), 0, 12), w, h).entries()) {
            const child = rect.node;
            const mini = element("span", "");
            mini.className = "atlas-mini mini-" + kind(child);
            mini.style.setProperty("--mini-shade", (12 + (i % 4) * 7) + "%");
            place(mini, rect);
            if (rect.width >= 48 && rect.height >= 20) mini.append(titleLabel(child));
            preview.append(mini);
        }
    }

    function render() {
        if (!folder) return;
        panel.dataset.mode = mode;
        const children = ordered(folder);
        up.disabled = !folder.parent;
        const start = page * pageSize;
        const visible = pageOf(children, start, pageSize);
        crumbs.replaceChildren();
        const path = [];
        for (let node = folder; node; node = node.parent) path.unshift(node);
        for (const node of path) {
            const button = element("button", node.name);
            button.type = "button";
            button.onclick = () => openFolder(node, true);
            if (node === folder) button.setAttribute("aria-current", "location");
            crumbs.append(button);
        }
        if (page) {
            const back = element("button", "← Предыдущие блоки");
            back.type = "button";
            back.onclick = () => showPage(page - 1);
            crumbs.append(back);
        }
        panel.querySelector(".atlas-total").textContent = measure(folder);
        panel.querySelector(".atlas-index h3").textContent = mode === "size" ? "По размеру" : mode === "gain" ? "По приросту" : "По убыли";
        plot.replaceChildren();
        items.replaceChildren();
        const hint = visible.some(node => node.children)
            ? "Нажмите на папку, чтобы открыть её."
            : "Выберите файл, чтобы увидеть его долю в папке.";
        detail.textContent = selected ? describe(selected) : hint;
        if (!visible.length) {
            plot.append(element("p", mode === "gain" ? "Ни один файл не вырос." : mode === "loss" ? "Ни один файл не уменьшился." : "Все файлы имеют нулевой размер."));
            detail.textContent = "";
            return;
        }
        const rects = rectangles(visible, plot.clientWidth, plot.clientHeight);
        // The last tile can group enough small files to outweigh the first.
        const largest = Math.max(visible[0].weight, visible.at(-1).weight);
        for (const [i, rect] of rects.entries()) {
            const {node, width, height} = rect;
            const choose = () => {
                if (node.more) showPage(page + 1);
                else pick(node);
            };
            for (const container of [plot, items]) {
                const button = document.createElement("button");
                button.type = "button";
                button.onclick = choose;
                button.dataset.kind = kind(node);
                button.title = (node.children ? "Открыть папку " : node.more ? "" : "Файл ") + describe(node);
                button.setAttribute("aria-label", button.title);
                if (!node.children && !node.more) {
                    button.dataset.leaf = node.name;
                    button.setAttribute("aria-pressed", String(selected === node));
                }
                const label = titleLabel(node);
                const amount = element("small", measure(node));
                if (container === plot) {
                    button.className = "atlas-tile";
                    place(button, rect);
                    button.style.setProperty("--shade", [35, 18, 30, 12, 24][i % 5] + "%");
                    label.hidden = width < 42 || height < 28;
                    amount.hidden = label.hidden || height < 50 || width < 70;
                } else {
                    button.style.setProperty("--relative-size", (100 * node.weight / largest) + "%");
                }
                button.append(label, amount);
                container.append(button);
                if (container === plot) addPreview(button, node, width, height);
            }
        }
    }
    function showPage(index) {
        page = index;
        selected = null;
        items.scrollTop = 0;
        render();
        reveal();
        crumbs.lastElementChild?.focus({preventScroll: true});
    }

    panel.querySelectorAll("[data-mode]").forEach(button => button.onclick = () => {
        if (mode === button.dataset.mode) return;
        mode = button.dataset.mode;
        panel.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-pressed", String(b === button)));
        panel.querySelector(".atlas-caption").textContent = mode === "gain" ? "Площадь блока — суммарный прирост файлов." : "Площадь блока — суммарное уменьшение файлов.";
        build();
        reveal();
    });
    function update(name, data) {
        rootName = name;
        entries = data;
        build();
    }
    if (comparison) update(comparison.dataset.root, JSON.parse(comparison.textContent));
    else panel.addEventListener("scan-map", event => update(event.detail.root_name, event.detail.files));
    let lastSize = "";
    new ResizeObserver(() => {
        const size = plot.clientWidth + "/" + plot.clientHeight;
        if (size !== lastSize) { lastSize = size; render(); }
    }).observe(plot);
})();
