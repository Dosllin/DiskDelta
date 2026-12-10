function pickCollection(options, selected, title, action) {
    const dialog = document.getElementById("collection-picker");
    const list = dialog.querySelector(".picker-options");
    const apply = document.getElementById("picker-apply");
    document.getElementById("picker-heading").textContent = title;
    apply.textContent = action;
    list.replaceChildren();
    for (const option of options) {
        const label = document.createElement("label");
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "destination";
        radio.value = option.value;
        radio.checked = option.value === selected;
        radio.disabled = Boolean(option.disabled);
        label.append(radio, document.createTextNode(option.name));
        list.append(label);
    }
    const chosen = () => list.querySelector("input:checked:not(:disabled)");
    apply.disabled = !chosen();
    list.onchange = () => { apply.disabled = !chosen(); };
    dialog.returnValue = "";
    return new Promise(resolve => {
        dialog.addEventListener("close", () => {
            resolve(dialog.returnValue === "apply" ? chosen()?.value : undefined);
        }, {once: true});
        dialog.showModal();
        (chosen() || list.querySelector("input:enabled"))?.focus();
    });
}
