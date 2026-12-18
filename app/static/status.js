function showStatus(element, message, isError = false) {
    element.classList.toggle("danger", isError);
    element.textContent = message;
}
