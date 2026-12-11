const STORAGE_KEY = "aguaVivaOccurrences";
const API_URL = "/api/occurrences";

const starterOccurrences = [
    { id: 1, type: "Vazamento de água", neighborhood: "Centro", address: "Rua Deputado Álvaro Lopes", city: "Montes Claros", description: "O vazamento abriu um buraco na calçada e está desperdiçando água há três dias.", residentName: "Maria Silva", residentPhone: "(38) 98811-2045", residentEmail: "maria.silva@email.com", status: "analise", date: "Hoje, 08:30", denunciations: 2 },
    { id: 2, type: "Esgoto a céu aberto", neighborhood: "Bairro São José", address: "Rua das Mangueiras", city: "Janaúba", description: "O esgoto voltou para a rua após o vazamento da tubulação principal.", residentName: "João Pereira", residentPhone: "(38) 99204-1188", residentEmail: "joao.pereira@email.com", status: "aberta", date: "Hoje, 07:15", denunciations: 5 },
    { id: 3, type: "Falta de água", neighborhood: "Loteamento Primavera", address: "Avenida Brasília", city: "Januária", description: "O abastecimento está interrompido há mais de dois dias em toda a região.", residentName: "Ana Souza", residentPhone: "(38) 98711-6034", residentEmail: "ana.souza@email.com", status: "resolvida", date: "Ontem, 18:40", denunciations: 1 },
    { id: 4, type: "Água imprópria para consumo", neighborhood: "Bairro Santa Luzia", address: "Praça da Fonte", city: "Salinas", description: "A água está com forte alteração de cor e odor desde o último abastecimento.", residentName: "Carlos Mendes", residentPhone: "(38) 99321-8850", residentEmail: "carlos.mendes@email.com", status: "analise", date: "Hoje, 10:05", denunciations: 7 },
    { id: 5, type: "Bueiro entupido", neighborhood: "Nova Pirapora", address: "Rua São João, próximo ao mercado", city: "Pirapora", description: "A boca de lobo está acumulando lixo e a rua já começa a alagar durante a chuva.", residentName: "Beatriz Lima", residentPhone: "(38) 98456-2012", residentEmail: "beatriz.lima@email.com", status: "aberta", date: "11 dez, 16:20", denunciations: 4 },
    { id: 6, type: "Rede de esgoto rompida", neighborhood: "Povoado Várzea", address: "Estrada Vicente Nunes", city: "Francisco Sá", description: "Uma rede exposta está contaminando o terreno próximo às casas da comunidade.", residentName: "Lucas Gomes", residentPhone: "(38) 99118-7821", residentEmail: "lucas.gomes@email.com", status: "aberta", date: "10 dez, 09:12", denunciations: 6 },
    { id: 7, type: "Falta de coleta de esgoto", neighborhood: "Distrito Industrial", address: "Rua dos Tanques", city: "Espinosa", description: "Moradores não recebem coleta regular e o sistema improvisado causa mau cheiro.", residentName: "Fernanda Rocha", residentPhone: "(38) 98502-4401", residentEmail: "fernanda.rocha@email.com", status: "analise", date: "09 dez, 14:35", denunciations: 3 },
    { id: 8, type: "Poço ou nascente contaminada", neighborhood: "Zona Rural", address: "Comunidade São Benedito", city: "São Francisco", description: "A água da nascente usada pela comunidade apresenta espuma e alteração de cor.", residentName: "Antônio Reis", residentPhone: "(38) 99872-6658", residentEmail: "antonio.reis@email.com", status: "aberta", date: "08 dez, 11:50", denunciations: 9 },
    { id: 9, type: "Manutenção de caixa d'água", neighborhood: "Vila Nova", address: "Rua das Palmeiras", city: "Bocaiuva", description: "A caixa comunitária está sem limpeza há meses e o serviço de abastecimento está irregular.", residentName: "Patrícia Alves", residentPhone: "(38) 98844-7723", residentEmail: "patricia.alves@email.com", status: "resolvida", date: "07 dez, 15:10", denunciations: 2 }
];

let occurrences = loadOccurrences();

const dialog = document.getElementById("reportDialog");
const form = document.getElementById("reportForm");
const list = document.getElementById("occurrenceList");
const searchInput = document.getElementById("searchInput");
const statusFilter = document.getElementById("statusFilter");
const cityFilter = document.getElementById("cityFilter");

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
    const city = cityFilter.value;

    const filtered = occurrences.filter((item) => {
        const matchesText = `${item.type} ${item.neighborhood} ${item.address} ${item.city}`.toLowerCase().includes(term);
        const matchesStatus = status === "todos" || item.status === status;
        const matchesCity = city === "todos" || item.city === city;
        return matchesText && matchesStatus && matchesCity;
    });

    document.getElementById("openCount").textContent = occurrences.filter((item) => item.status === "aberta").length;
    document.getElementById("progressCount").textContent = occurrences.filter((item) => item.status === "analise").length;
    document.getElementById("resolvedCount").textContent = occurrences.filter((item) => item.status === "resolvida").length;
    document.getElementById("totalCount").textContent = occurrences.length;
    document.getElementById("openCountCard").textContent = occurrences.filter((item) => item.status === "aberta" || item.status === "analise").length;
    document.getElementById("resolvedCountCard").textContent = occurrences.filter((item) => item.status === "resolvida").length;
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
                ${item.residentPhone || item.residentEmail ? `<p class="card-contact">Contato do morador: ${item.residentPhone ? escapeHtml(item.residentPhone) : ""}${item.residentPhone && item.residentEmail ? " • " : ""}${item.residentEmail ? escapeHtml(item.residentEmail) : ""}</p>` : ""}
            </div>
            <div class="card-actions">
                ${item.status === "resolvida" ? `
                    <button class="denounce-button" type="button" data-denounce="${item.id}" data-reason="Problema continua">Problema continua · ${item.denunciations}</button>
                ` : `
                    <button class="denounce-button" type="button" data-denounce="${item.id}" data-reason="Ainda não resolvido">Ainda não resolvido · ${item.denunciations}</button>
                    <button class="denounce-button secondary-denounce" type="button" data-denounce="${item.id}" data-reason="Sem retorno da equipe">Sem retorno</button>
                `}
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
        residentName: document.getElementById("residentName").value.trim(),
        residentPhone: document.getElementById("residentPhone").value.trim(),
        residentEmail: document.getElementById("residentEmail").value.trim()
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
cityFilter.addEventListener("change", render);

list.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-denounce]");
    if (!button) return;

    const occurrence = occurrences.find((item) => item.id === Number(button.dataset.denounce));
    const reason = button.dataset.reason || "Ocorrência confirmada";
    if (!occurrence) return;

    try {
        const response = await fetch(`${API_URL}/${occurrence.id}/denounce`, { method: "POST" });
        if (!response.ok) throw new Error("Erro ao registrar denúncia.");
        const updatedOccurrence = await response.json();
        const index = occurrences.findIndex((item) => item.id === updatedOccurrence.id);
        occurrences[index] = updatedOccurrence;
        showToast(`${reason}: denúncia registrada e ocorrência reaberta.`);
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
