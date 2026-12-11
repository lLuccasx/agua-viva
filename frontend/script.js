const STORAGE_KEY = "aguaVivaOccurrences";
const API_URL = "/api/occurrences";

const starterOccurrences = [
    {
        id: 1,
        type: "Vazamento de água",
        neighborhood: "Centro",
        address: "Rua João Pessoa",
        city: "Campina Grande",
        description: "Vazamento constante na calçada ocupa parte da via.",
        residentName: "Maria Silva",
        status: "analise",
        date: "Hoje, 08:30",
        denunciations: 2
    },
    {
        id: 2,
        type: "Esgoto a céu aberto",
        neighborhood: "Jardim Paulistano",
        address: "Rua das Mangueiras",
        city: "Campina Grande",
        description: "Esgoto vem retornando para a rua após cada chuva.",
        residentName: "João Pereira",
        status: "aberta",
        date: "Ontem, 16:10",
        denunciations: 5
    },
    {
        id: 3,
        type: "Falta de água",
        neighborhood: "Bodocongó",
        address: "Avenida Brasília",
        city: "Campina Grande",
        description: "O abastecimento está interrompido há mais de dois dias.",
        residentName: "Ana Souza",
        status: "resolvida",
        date: "09 dez, 11:45",
        denunciations: 1
    }
];

let occurrences = loadOccurrences();

const dialog = document.getElementById("reportDialog");
const form = document.getElementById("reportForm");
const list = document.getElementById("occurrenceList");
const searchInput = document.getElementById("searchInput");
const statusFilter = document.getElementById("statusFilter");

function loadOccurrences() {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : starterOccurrences;
}

function saveOccurrences() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(occurrences));
}

async function loadFromApi() {
    const response = await fetch(API_URL);
    if (!response.ok) throw new Error("Não foi possível consultar o banco.");
    occurrences = await response.json();
    saveOccurrences();
    render();
}

function statusLabel(status) {
    return { aberta: "Aberta", analise: "Em análise", resolvida: "Resolvida" }[status];
}

function render() {
    const term = searchInput.value.trim().toLowerCase();
    const status = statusFilter.value;

    const filtered = occurrences.filter((item) => {
        const matchesText = `${item.type} ${item.neighborhood} ${item.address} ${item.city}`.toLowerCase().includes(term);
        const matchesStatus = status === "todos" || item.status === status;
        return matchesText && matchesStatus;
    });

    document.getElementById("openCount").textContent = occurrences.filter((item) => item.status === "aberta").length;
    document.getElementById("progressCount").textContent = occurrences.filter((item) => item.status === "analise").length;
    document.getElementById("resolvedCount").textContent = occurrences.filter((item) => item.status === "resolvida").length;
    document.getElementById("resultCount").textContent = `${filtered.length} ${filtered.length === 1 ? "resultado" : "resultados"}`;

    if (!filtered.length) {
        list.innerHTML = '<div class="empty-state">Nenhuma ocorrência encontrada para esses filtros.</div>';
        return;
    }

    list.innerHTML = filtered.map((item) => `
        <article class="occurrence-card">
            <div class="category-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M12 2.5C8.5 7 5.8 10.2 5.8 14.3a6.2 6.2 0 0 0 12.4 0C18.2 10.2 15.5 7 12 2.5Z"/></svg>
            </div>
            <div class="card-main">
                <div class="card-title-row">
                    <h3>${escapeHtml(item.type)}</h3>
                    <span class="status ${item.status}">${statusLabel(item.status)}</span>
                </div>
                <p class="card-meta">${escapeHtml(item.neighborhood)} · ${escapeHtml(item.address)} · ${item.date}</p>
                <p class="card-description">${escapeHtml(item.description)}</p>
            </div>
            <div class="card-actions">
                ${item.status === "resolvida" || item.status === "aberta" ? `
                    <button class="denounce-button" type="button" data-denounce="${item.id}" ${item.status === "aberta" ? "disabled" : ""}>
                        ${item.status === "resolvida" ? `Problema continua · ${item.denunciations}` : `Denúncias · ${item.denunciations}`}
                    </button>
                ` : `<span class="card-meta">${item.denunciations} denúncias</span>`}
            </div>
        </article>
    `).join("");
}

function escapeHtml(value) {
    const element = document.createElement("div");
    element.textContent = value;
    return element.innerHTML;
}

function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("show");
    window.setTimeout(() => toast.classList.remove("show"), 3200);
}

document.getElementById("openReportButton").addEventListener("click", () => dialog.showModal());
document.getElementById("closeDialog").addEventListener("click", () => dialog.close());
document.getElementById("cancelDialog").addEventListener("click", () => dialog.close());

form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const occurrence = {
        type: document.getElementById("problemType").value,
        neighborhood: document.getElementById("neighborhood").value.trim(),
        address: document.getElementById("address").value.trim(),
        city: document.getElementById("city").value.trim(),
        description: document.getElementById("description").value.trim(),
        residentName: document.getElementById("residentName").value.trim()
    };

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(occurrence)
        });
        if (!response.ok) throw new Error("Erro ao salvar no banco.");
        const savedOccurrence = await response.json();
        occurrences.unshift(savedOccurrence);
        saveOccurrences();
        showToast("Ocorrência enviada à equipe responsável.");
    } catch (error) {
        const localOccurrence = { id: Date.now(), ...occurrence, status: "aberta", date: "Agora", denunciations: 0 };
        occurrences.unshift(localOccurrence);
        saveOccurrences();
        showToast("Ocorrência salva offline. Conecte o servidor para sincronizar.");
    }

    render();
    form.reset();
    dialog.close();
});

searchInput.addEventListener("input", render);
statusFilter.addEventListener("change", render);

list.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-denounce]");
    if (!button) return;

    const occurrence = occurrences.find((item) => item.id === Number(button.dataset.denounce));
    if (!occurrence) return;

    try {
        const response = await fetch(`${API_URL}/${occurrence.id}/denounce`, { method: "POST" });
        if (!response.ok) throw new Error("Erro ao registrar denúncia.");
        const updatedOccurrence = await response.json();
        const index = occurrences.findIndex((item) => item.id === updatedOccurrence.id);
        occurrences[index] = updatedOccurrence;
        showToast("Denúncia registrada. A ocorrência voltou para aberta.");
    } catch (error) {
        occurrence.denunciations += 1;
        occurrence.status = "aberta";
        occurrence.date = "Reaberta agora";
        showToast("Denúncia salva offline.");
    }

    saveOccurrences();
    render();
});

render();
loadFromApi().catch(() => showToast("Modo offline: exibindo dados locais."));
