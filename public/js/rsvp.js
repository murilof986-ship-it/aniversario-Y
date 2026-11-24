"use strict";
function getRsvpErrorMessage(error, fallback) {
    if (!(error instanceof Error))
        return fallback;
    if (/fetch|network|failed/i.test(error.message))
        return fallback;
    return error.message;
}
const form = document.querySelector("#rsvp-form");
const phoneInput = document.querySelector("#phone");
const submitButton = document.querySelector("#submit-button");
const formMessage = document.querySelector("#form-message");
const formCard = document.querySelector("#rsvp-card");
const successCard = document.querySelector("#success-card");
function formatPhone(value) {
    const digits = value.replace(/\D/g, "").slice(0, 11);
    if (digits.length === 0)
        return "";
    if (digits.length < 3)
        return `(${digits}`;
    if (digits.length <= 6)
        return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    if (digits.length <= 10) {
        return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    }
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}
phoneInput?.addEventListener("input", () => {
    phoneInput.value = formatPhone(phoneInput.value);
});
form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity() || !submitButton || !formMessage)
        return;
    const nameInput = form.querySelector("#name");
    const name = nameInput?.value.trim() ?? "";
    submitButton.disabled = true;
    submitButton.textContent = "Confirmando...";
    formMessage.textContent = "";
    formMessage.classList.remove("is-error");
    try {
        const response = await fetch("/api/guests", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, phone: phoneInput?.value ?? "" }),
        });
        let result;
        try {
            result = (await response.json());
        }
        catch {
            throw new Error("O servidor retornou uma resposta inválida.");
        }
        if (!response.ok)
            throw new Error(result.error ?? "Não foi possível confirmar.");
        const confirmationName = document.querySelector("#confirmed-name");
        if (confirmationName)
            confirmationName.textContent = result.name;
        formCard?.classList.add("is-hidden");
        successCard?.classList.remove("is-hidden");
    }
    catch (error) {
        formMessage.textContent = getRsvpErrorMessage(error, "Não foi possível confirmar. Tente novamente.");
        formMessage.classList.add("is-error");
        submitButton.disabled = false;
        submitButton.textContent = "Confirmar Presença";
    }
});
