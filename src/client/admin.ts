interface Guest {
  id: number;
  name: string;
  phone: string;
  created_at: string;
}

interface GuestListResponse {
  guests: Guest[];
  total: number;
  error?: string;
}

const loginForm = document.querySelector<HTMLFormElement>("#login-form");
const loginCard = document.querySelector<HTMLElement>("#login-card");
const dashboard = document.querySelector<HTMLElement>("#dashboard");
const loginMessage = document.querySelector<HTMLElement>("#login-message");
const guestRows = document.querySelector<HTMLElement>("#guest-rows");
const totalCount = document.querySelector<HTMLElement>("#total-count");
const searchInput = document.querySelector<HTMLInputElement>("#guest-search");
const exportButton = document.querySelector<HTMLButtonElement>("#export-button");
const tokenStorageKey = "yasmin-admin-token";
let guests: Guest[] = [];

function getToken(): string | null {
  return sessionStorage.getItem(tokenStorageKey);
}

function formatDate(value: string): string {
  const date = new Date(`${value.replace(" ", "T")}Z`);
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function showLogin(): void {
  dashboard?.classList.add("is-hidden");
  loginCard?.classList.remove("is-hidden");
}

function showDashboard(): void {
  loginCard?.classList.add("is-hidden");
  dashboard?.classList.remove("is-hidden");
}

async function loadGuests(): Promise<void> {
  const token = getToken();
  if (!token) {
    showLogin();
    return;
  }

  const response = await fetch("/api/admin/guests", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) {
    sessionStorage.removeItem(tokenStorageKey);
    showLogin();
    return;
  }
  if (!response.ok) throw new Error("Não foi possível carregar a lista de convidados.");

  const result = (await response.json()) as GuestListResponse;
  guests = result.guests;
  if (totalCount) totalCount.textContent = String(result.total);
  showDashboard();
  renderGuests();
}

function renderGuests(): void {
  if (!guestRows || !searchInput) return;
  const query = searchInput.value.trim().toLocaleLowerCase("pt-BR");
  const filteredGuests = guests.filter((guest) =>
    `${guest.name} ${guest.phone}`.toLocaleLowerCase("pt-BR").includes(query),
  );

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
    phoneLink.href = `https://wa.me/55${guest.phone}`;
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

async function deleteGuest(guest: Guest): Promise<void> {
  if (!window.confirm("Deseja realmente remover este convidado?")) return;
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
    window.alert("Não foi possível excluir este convidado. Tente novamente.");
    return;
  }
  guests = guests.filter((item) => item.id !== guest.id);
  if (totalCount) totalCount.textContent = String(guests.length);
  renderGuests();
}

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const passwordInput = loginForm.querySelector<HTMLInputElement>("#admin-password");
  const loginButton = loginForm.querySelector<HTMLButtonElement>("button[type='submit']");
  if (!passwordInput || !loginButton || !loginMessage) return;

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
    const result = (await response.json()) as { token?: string; error?: string };
    if (!response.ok || !result.token) {
      throw new Error(result.error ?? "Não foi possível entrar.");
    }
    sessionStorage.setItem(tokenStorageKey, result.token);
    passwordInput.value = "";
    await loadGuests();
  } catch (error) {
    loginMessage.textContent =
      error instanceof Error ? error.message : "Não foi possível entrar. Tente novamente.";
    loginMessage.classList.add("is-error");
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = "Acessar painel";
  }
});

searchInput?.addEventListener("input", renderGuests);

exportButton?.addEventListener("click", async () => {
  const csv = [
    ["Nome", "Telefone", "Confirmado em"].map(csvCell).join(";"),
    ...guests.map((guest) =>
      [guest.name, guest.phone, formatDate(guest.created_at)].map(csvCell).join(";"),
    ),
  ].join("\r\n");
  try {
    await navigator.clipboard.writeText(csv);
    exportButton.textContent = "Lista copiada!";
    window.setTimeout(() => {
      exportButton.textContent = "Copiar lista";
    }, 1800);
  } catch {
    const file = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "confirmados-xv-yasmin.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  }
});

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

void loadGuests().catch((error: unknown) => {
  if (loginMessage) {
    loginMessage.textContent =
      error instanceof Error ? error.message : "Não foi possível carregar o painel.";
    loginMessage.classList.add("is-error");
  }
});
