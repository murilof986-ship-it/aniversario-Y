"use strict";
const loginForm = document.querySelector("#login-form");
const loginCard = document.querySelector("#login-card");
const dashboard = document.querySelector("#dashboard");
const loginMessage = document.querySelector("#login-message");
const guestRows = document.querySelector("#guest-rows");
const totalCount = document.querySelector("#total-count");
const searchInput = document.querySelector("#guest-search");
const exportButton = document.querySelector("#export-button");
const logoutButton = document.querySelector("#logout-button");
const dashboardStatus = document.querySelector("#dashboard-status");
const tokenStorageKey = "yasmin-admin-token";
let guests = [];
function getToken() {
    return sessionStorage.getItem(tokenStorageKey);
}
function formatDate(value) {
    const date = new Date(`${value.replace(" ", "T")}Z`);
    if (Number.isNaN(date.getTime()))
        return "Data indisponível";
    return new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
    }).format(date);
}
function getAdminErrorMessage(error, fallback) {
    if (!(error instanceof Error))
        return fallback;
    if (/fetch|network|failed/i.test(error.message))
        return fallback;
    return error.message;
}
function whatsappUrl(phone) {
    const digits = phone.replace(/\D/g, "");
    const internationalDigits = digits.startsWith("55") ? digits : `55${digits}`;
    return `https://wa.me/${internationalDigits}`;
}
function showLogin() {
    dashboard?.classList.add("is-hidden");
    loginCard?.classList.remove("is-hidden");
}
function showDashboard() {
    loginCard?.classList.add("is-hidden");
    dashboard?.classList.remove("is-hidden");
}
function setDashboardStatus(message, type = "loading") {
    if (!dashboardStatus)
        return;
    dashboardStatus.textContent = message;
    dashboardStatus.className = `dashboard-status dashboard-status-${type}`;
}
function clearDashboardStatus() {
    dashboardStatus?.classList.add("is-hidden");
}
async function loadGuests() {
    const token = getToken();
    if (!token) {
        showLogin();
        return;
    }
    setDashboardStatus("Carregando confirmações...");
    let response;
    try {
        response = await fetch("/api/admin/guests", {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
        });
    }
    catch {
        setDashboardStatus("Não foi possível conectar ao servidor.", "error");
        throw new Error("Não foi possível conectar ao servidor.");
    }
    if (response.status === 401) {
        sessionStorage.removeItem(tokenStorageKey);
        showLogin();
        return;
    }
    if (!response.ok) {
        setDashboardStatus("Não foi possível carregar a lista de convidados.", "error");
        throw new Error("Não foi possível carregar a lista de convidados.");
    }
    let result;
    try {
        result = (await response.json());
    }
    catch {
        setDashboardStatus("O servidor retornou uma resposta inválida.", "error");
        throw new Error("O servidor retornou uma resposta inválida.");
    }
    if (!Array.isArray(result.guests)) {
        setDashboardStatus("A resposta da lista está incompleta.", "error");
        throw new Error("O servidor retornou uma lista de convidados inválida.");
    }
    guests = result.guests;
    if (totalCount)
        totalCount.textContent = String(result.total ?? guests.length);
    showDashboard();
    renderGuests();
    clearDashboardStatus();
}
function renderGuests() {
    if (!guestRows || !searchInput)
        return;
    const query = searchInput.value.trim().toLocaleLowerCase("pt-BR");
    const filteredGuests = guests.filter((guest) => `${guest.name} ${guest.phone}`.toLocaleLowerCase("pt-BR").includes(query));
    guestRows.replaceChildren();
    if (filteredGuests.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 4;
        cell.className = "empty-state";
        cell.textContent = guests.length ? "Nenhum convidado encontrado." : "Ainda não há confirmações.";
        row.append(cell);
        guestRows.append(row);
        return;
    }
    for (const guest of filteredGuests) {
        const row = document.createElement("tr");
        const nameCell = document.createElement("td");
        const phoneCell = document.createElement("td");
        const dateCell = document.createElement("td");
        const actionCell = document.createElement("td");
        const phoneLink = document.createElement("a");
        const deleteButton = document.createElement("button");
        nameCell.textContent = guest.name;
        nameCell.dataset.label = "Convidado";
        phoneLink.href = whatsappUrl(guest.phone);
        phoneLink.target = "_blank";
        phoneLink.rel = "noopener noreferrer";
        phoneLink.textContent = guest.phone;
        phoneCell.dataset.label = "Telefone / WhatsApp";
        phoneCell.append(phoneLink);
        dateCell.textContent = formatDate(guest.created_at);
        dateCell.dataset.label = "Confirmação";
        actionCell.dataset.label = "Ação";
        deleteButton.type = "button";
        deleteButton.className = "delete-button";
        deleteButton.textContent = "Excluir";
        deleteButton.setAttribute("aria-label", `Excluir ${guest.name}`);
        deleteButton.addEventListener("click", () => void deleteGuest(guest));
        actionCell.append(deleteButton);
        row.append(nameCell, phoneCell, dateCell, actionCell);
        guestRows.append(row);
    }
}
async function deleteGuest(guest) {
    if (!window.confirm("Deseja realmente remover este convidado?"))
        return;
    setDashboardStatus("Excluindo confirmação...");
    try {
        const response = await fetch(`/api/admin/guests/${guest.id}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${getToken() ?? ""}` },
        });
        if (response.status === 401) {
            sessionStorage.removeItem(tokenStorageKey);
            showLogin();
            return;
        }
        if (!response.ok) {
            setDashboardStatus("Não foi possível excluir este convidado.", "error");
            return;
        }
        guests = guests.filter((item) => item.id !== guest.id);
        if (totalCount)
            totalCount.textContent = String(guests.length);
        renderGuests();
        setDashboardStatus("Confirmação excluída.", "success");
        window.setTimeout(clearDashboardStatus, 1800);
    }
    catch {
        setDashboardStatus("Não foi possível conectar ao servidor.", "error");
    }
}
logoutButton?.addEventListener("click", () => {
    sessionStorage.removeItem(tokenStorageKey);
    guests = [];
    if (searchInput)
        searchInput.value = "";
    showLogin();
});
loginForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const passwordInput = loginForm.querySelector("#admin-password");
    const loginButton = loginForm.querySelector("button[type='submit']");
    if (!passwordInput || !loginButton || !loginMessage)
        return;
    loginButton.disabled = true;
    loginButton.textContent = "Verificando...";
    loginMessage.textContent = "";
    loginMessage.classList.remove("is-error");
    try {
        const response = await fetch("/api/admin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password: passwordInput.value }),
        });
        let result;
        try {
            result = (await response.json());
        }
        catch {
            throw new Error("O servidor retornou uma resposta inválida.");
        }
        if (!response.ok || !result.token) {
            throw new Error(result.error ?? "Não foi possível entrar.");
        }
        sessionStorage.setItem(tokenStorageKey, result.token);
        passwordInput.value = "";
        await loadGuests();
    }
    catch (error) {
        loginMessage.textContent = getAdminErrorMessage(error, "Não foi possível entrar. Tente novamente.");
        loginMessage.classList.add("is-error");
    }
    finally {
        loginButton.disabled = false;
        loginButton.textContent = "Acessar painel";
    }
});
searchInput?.addEventListener("input", renderGuests);
exportButton?.addEventListener("click", async () => {
    const csv = [
        ["Nome", "Telefone", "Confirmado em"].map(csvCell).join(";"),
        ...guests.map((guest) => [guest.name, guest.phone, formatDate(guest.created_at)].map(csvCell).join(";")),
    ].join("\r\n");
    try {
        if (!navigator.clipboard?.writeText)
            throw new Error("Área de transferência indisponível.");
        await navigator.clipboard.writeText(csv);
        exportButton.textContent = "Lista copiada!";
        window.setTimeout(() => {
            exportButton.textContent = "Copiar lista";
        }, 1800);
    }
    catch {
        const file = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
        const link = document.createElement("a");
        const url = URL.createObjectURL(file);
        link.href = url;
        link.download = "confirmados-xv-yasmin.csv";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
    }
});
function csvCell(value) {
    return `"${value.replace(/"/g, '""')}"`;
}
void loadGuests().catch((error) => {
    if (loginMessage) {
        loginMessage.textContent = getAdminErrorMessage(error, "Não foi possível carregar o painel.");
        loginMessage.classList.add("is-error");
    }
});
