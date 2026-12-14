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
let session = JSON.parse(sessionStorage.getItem("aguaVivaSession") || "null");
let selectedRole = "morador";
let accountMode = "login";

const regionalNews = [
    { category: "Infraestrutura", date: "14 dez", title: "Operação emergencial reforça abastecimento em Montes Claros", summary: "Equipes iniciaram manutenção preventiva em reservatórios e linhas de distribuição." },
    { category: "Orientação", date: "13 dez", title: "Como proteger a água da residência durante vazamentos", summary: "Guia rápido sobre armazenamento seguro, limpeza de reservatórios e consumo responsável." },
    { category: "Comunidade", date: "12 dez", title: "Moradores aceleram identificação de problemas no Norte de Minas", summary: "A participação comunitária ajuda as equipes a organizar prioridades por região." },
    { category: "Saúde", date: "10 dez", title: "Quando suspeitar que a água está imprópria para consumo", summary: "Mudança de cor, odor ou sabor podem indicar contaminação e exigem análise técnica." }
];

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
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    let response;
    try {
        response = await fetch(API_URL, { signal: controller.signal, cache: "no-store" });
    } finally {
        clearTimeout(timeout);
    }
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
                    ${item.denunciations >= 5 ? `<span class="priority-badge">Alta prioridade · ${item.denunciations} denúncias</span>` : ""}
                </div>
                <p class="card-meta">${escapeHtml(item.neighborhood)} · ${escapeHtml(item.address)} · ${item.date}</p>
                <p class="card-description">${escapeHtml(item.description)}</p>
                ${item.residentPhone || item.residentEmail ? `<p class="card-contact">Contato do morador: ${item.residentPhone ? escapeHtml(item.residentPhone) : ""}${item.residentPhone && item.residentEmail ? " • " : ""}${item.residentEmail ? escapeHtml(item.residentEmail) : ""}</p>` : ""}
            </div>
            <div class="card-actions">
                ${session?.role === "admin" ? `<label class="admin-status">Status
                    <select data-status-id="${item.id}">
                        <option value="aberta" ${item.status === "aberta" ? "selected" : ""}>Aberta</option>
                        <option value="analise" ${item.status === "analise" ? "selected" : ""}>Em análise</option>
                        <option value="resolvida" ${item.status === "resolvida" ? "selected" : ""}>Resolvida</option>
                    </select>
                </label>` : ""}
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

function syncAccount() {
    const accountButton = document.getElementById("accountButton");
    if (session) {
        accountButton.textContent = session.role === "admin" ? "Admin" : "Morador";
        accountButton.title = session.name;
    } else {
        accountButton.textContent = "Entrar";
        accountButton.title = "Entrar no sistema";
    }

    document.body.classList.toggle("auth-gate", !session);
}

function setView(view) {
    document.querySelectorAll(".nav-item").forEach((button) => {
        button.classList.toggle("active", button.dataset.view === view);
    });

    const panels = [".region-stats", ".filters", ".support-banner", ".list-heading"];
    const isOccurrences = view === "ocorrencias";
    panels.forEach((selector) => {
        const element = document.querySelector(selector);
        if (element) element.style.display = isOccurrences ? "" : "none";
    });

    if (isOccurrences) {
        render();
        return;
    }

    if (view === "bairro") {
        const cities = ["Todos", "Montes Claros", "Janaúba", "Januária", "Salinas", "Pirapora", "Francisco Sá", "Espinosa", "São Francisco", "Bocaiuva"];
        list.innerHTML = `
            <section class="area-view"><div class="area-heading"><div><p class="eyebrow">Seu município</p><h2>Meu bairro</h2></div>
            <select id="bairroCity">${cities.map((city) => `<option ${city === "Montes Claros" ? "selected" : ""}>${city}</option>`).join("")}</select></div>
            <div id="bairroResults" class="mini-occurrence-list"></div></section>`;
        document.getElementById("bairroCity").addEventListener("change", (event) => renderBairro(event.target.value));
        renderBairro("Montes Claros");
    }

    if (view === "historico") {
        const resolved = occurrences.filter((item) => item.status === "resolvida");
        list.innerHTML = `<section class="area-view"><div class="area-heading"><div><p class="eyebrow">Andamento dos casos</p><h2>Histórico de ocorrências</h2></div><strong>${resolved.length} resolvidas</strong></div>
            <div class="history-timeline">${occurrences.slice().reverse().map((item) => `
                <article><span class="history-dot ${item.status}"></span><div><strong>${escapeHtml(item.type)}</strong><p>${escapeHtml(item.city)} • ${escapeHtml(item.address)} • ${escapeHtml(item.date)}</p></div><span class="status ${item.status}">${statusLabel(item.status)}</span></article>`).join("")}</div></section>`;
    }

    if (view === "noticias") {
        list.innerHTML = `<section class="area-view news-view"><div class="area-heading"><div><p class="eyebrow">Informação regional</p><h2>Notícias do saneamento</h2></div><span class="online-chip">Atualizado hoje</span></div>
            <div class="news-grid">${regionalNews.map((news, index) => `
                <article class="news-card ${index === 0 ? "featured" : ""}">
                    <div class="news-image" aria-hidden="true"><span>${String(index + 1).padStart(2, "0")}</span></div>
                    <div class="news-content"><div class="news-meta"><span>${escapeHtml(news.category)}</span><time>${escapeHtml(news.date)}</time></div><h3>${escapeHtml(news.title)}</h3><p>${escapeHtml(news.summary)}</p><button type="button" data-news="${index}">Ler resumo</button></div>
                </article>`).join("")}</div></section>`;
        list.querySelectorAll("[data-news]").forEach((button) => {
            button.addEventListener("click", () => {
                const news = regionalNews[Number(button.dataset.news)];
                showToast(`${news.category}: ${news.summary}`);
            });
        });
    }

    if (view === "atendimento") {
        list.innerHTML = `<section class="area-view"><div class="area-heading"><div><p class="eyebrow">Central regional</p><h2>Atendimento</h2></div><span class="online-chip">IA disponível</span></div>
            <div class="service-grid">
                <article><span>WhatsApp</span><strong>(38) 99999-0100</strong><a href="https://wa.me/5538999990100" target="_blank" rel="noopener">Abrir conversa</a></article>
                <article><span>Telefone</span><strong>(38) 3224-2100</strong><a href="tel:+553832224100">Ligar agora</a></article>
                <article><span>E-mail</span><strong>atendimento@aguaviva.mg.gov.br</strong><a href="mailto:atendimento@aguaviva.mg.gov.br">Enviar e-mail</a></article>
            </div>
            <button class="primary-button open-ai-from-view" id="openAiFromView" type="button">Atender com a inteligência artificial</button></section>`;
        document.getElementById("openAiFromView").addEventListener("click", () => openAi());
    }
}

function renderBairro(city) {
    const matching = city === "Todos" ? occurrences : occurrences.filter((item) => item.city === city);
    document.getElementById("bairroResults").innerHTML = matching.length ? matching.map((item) => `
        <article class="neighborhood-card"><span class="status ${item.status}">${statusLabel(item.status)}</span><div><strong>${escapeHtml(item.type)}</strong><p>${escapeHtml(item.neighborhood)} • ${escapeHtml(item.address)}</p></div><span>${item.denunciations} denúncias</span></article>`).join("") : '<div class="empty-state">Nenhuma ocorrência registrada neste município.</div>';
}

function openAi() {
    document.getElementById("aiPanel").classList.add("open");
    const messages = document.getElementById("aiMessages");
    if (!document.getElementById("aiQuickActions")) {
        messages.insertAdjacentHTML("beforeend", `<div class="ai-quick-actions" id="aiQuickActions">
            <button type="button" data-question="Como registrar um problema?">Registrar problema</button>
            <button type="button" data-question="Como funciona a prioridade?">Ver prioridades</button>
            <button type="button" data-question="Quais são os contatos?">Canais de contato</button>
        </div>`);
        messages.querySelectorAll("[data-question]").forEach((button) => {
            button.addEventListener("click", () => {
                document.getElementById("aiInput").value = button.dataset.question;
                document.getElementById("aiForm").requestSubmit();
            });
        });
    }
    document.getElementById("aiInput").focus();
}

function aiReply(message) {
    const text = message.toLowerCase();
    if (text.includes("registr") || text.includes("abrir") || text.includes("nova ocorrência") || text.includes("problema")) {
        return "Para registrar: escolha o tipo do problema, município, bairro e referência da rua. Informe detalhes que ajudem a equipe a localizar o ponto e adicione seu contato se quiser receber retorno.";
    }
    if (text.includes("prioridade") || text.includes("denúncia") || text.includes("denuncia")) {
        const priorities = occurrences.filter((item) => item.denunciations >= 5).length;
        return `Hoje existem ${priorities} ocorrências com alta prioridade. Casos passam a esse nível com 5 ou mais confirmações de moradores.`;
    }
    if (text.includes("água") || text.includes("agua") || text.includes("falta")) {
        return "Para falta ou alteração de água, registre o bairro, a rua e o período em que o problema começou. Se houver risco à saúde, use o telefone ou WhatsApp de atendimento urgente.";
    }
    if (text.includes("status") || text.includes("acompanh")) {
        return "O status pode ser Aberta, Em análise ou Resolvida. Caso o problema volte, use ‘Problema continua’ ou ‘Ainda não resolvido’ para reabrir o caso.";
    }
    if (text.includes("contato") || text.includes("telefone") || text.includes("whatsapp") || text.includes("e-mail") || text.includes("email")) {
        return "Atendimento regional: telefone (38) 3224-2100, WhatsApp (38) 99999-0100 e e-mail atendimento@aguaviva.mg.gov.br.";
    }
    if (text.includes("quant") && (text.includes("aberta") || text.includes("caso"))) {
        const count = occurrences.filter((item) => item.status === "aberta").length;
        return `Existem ${count} ocorrências abertas no painel. Você pode filtrar por município para ver casos próximos a você.`;
    }
    if (text.includes("bom dia") || text.includes("boa tarde") || text.includes("oi") || text.includes("olá") || text.includes("ola") ) {
        return "Olá! Posso ajudar com registro de problemas, prioridade, status dos casos, notícias ou canais de atendimento. O que você precisa resolver?";
    }
    return "Posso ajudar com cadastro, status da ocorrência, prioridades, notícias ou atendimento regional. Informe o município e descreva brevemente o problema.";
}

render();
loadFromApi().catch(() => showToast("Modo offline: exibindo dados locais."));

list.addEventListener("change", async (event) => {
    const select = event.target.closest("[data-status-id]");
    if (!select) return;
    if (session?.role !== "admin") return;

    const id = Number(select.dataset.statusId);
    try {
        const response = await fetch(`${API_URL}/${id}/status`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: select.value })
        });
        if (!response.ok) throw new Error("Erro ao atualizar status.");
        const updated = await response.json();
        const index = occurrences.findIndex((item) => item.id === updated.id);
        occurrences[index] = updated;
        saveOccurrences();
        render();
        showToast(`Status alterado para ${statusLabel(updated.status)}.`);
    } catch (error) {
        showToast("Não foi possível alterar o status no servidor.");
    }
});

document.querySelectorAll(".nav-item[data-view]").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
});

const loginDialog = document.getElementById("loginDialog");
syncAccount();
accountMode = "login";
document.querySelectorAll(".register-only").forEach((field) => field.hidden = true);
document.querySelector(".login-submit").textContent = "Entrar";
document.querySelectorAll(".account-mode-button").forEach((item) => item.classList.toggle("active", item.dataset.mode === "login"));
if (!session) {
    loginDialog.showModal();
}
loginDialog.addEventListener("cancel", (event) => {
    if (!session) event.preventDefault();
});
document.getElementById("accountButton").addEventListener("click", () => {
    if (session) {
        session = null;
        sessionStorage.removeItem("aguaVivaSession");
        syncAccount();
        render();
        showToast("Você saiu da sua conta.");
        loginDialog.showModal();
        return;
    }
    loginDialog.showModal();
});
document.getElementById("closeLogin").addEventListener("click", () => {
    if (session) loginDialog.close();
});
document.querySelectorAll(".account-mode-button").forEach((button) => {
    button.addEventListener("click", () => {
        if (selectedRole === "admin") return;
        accountMode = button.dataset.mode;
        document.querySelectorAll(".account-mode-button").forEach((item) => item.classList.toggle("active", item === button));
        document.querySelectorAll(".register-only").forEach((field) => field.hidden = accountMode !== "register");
        document.querySelector(".login-submit").textContent = accountMode === "register" ? "Criar conta" : "Entrar";
        document.getElementById("registerName").required = accountMode === "register";
        document.getElementById("registerPasswordConfirm").required = accountMode === "register";
    });
});

function updateAccountModeForRole() {
    const modeContainer = document.querySelector(".account-mode");
    const registerFields = document.querySelectorAll(".register-only");

    if (selectedRole === "admin") {
        accountMode = "login";
        modeContainer.hidden = true;
        registerFields.forEach((field) => field.hidden = true);
        document.getElementById("registerName").required = false;
        document.getElementById("registerPasswordConfirm").required = false;
        document.querySelector(".login-submit").textContent = "Entrar";
        document.querySelectorAll(".account-mode-button").forEach((item) => item.classList.toggle("active", item.dataset.mode === "login"));
    } else {
        modeContainer.hidden = false;
    }
}

document.querySelectorAll(".login-type").forEach((button) => {
    button.addEventListener("click", () => {
        selectedRole = button.dataset.role;
        document.querySelectorAll(".login-type").forEach((item) => item.classList.toggle("active", item === button));
        updateAccountModeForRole();
        document.getElementById("loginEmail").value = "";
        document.getElementById("loginPassword").value = "";
    });
});
document.getElementById("loginForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const email = document.getElementById("loginEmail").value.trim().toLowerCase();
    const password = document.getElementById("loginPassword").value;
    try {
        if (accountMode === "register") {
            if (selectedRole === "admin") throw new Error("O administrador não pode criar uma conta.");
            const name = document.getElementById("registerName").value.trim();
            const confirmation = document.getElementById("registerPasswordConfirm").value;
            if (name.length < 3) throw new Error("Informe seu nome completo.");
            if (password !== confirmation) throw new Error("As duas senhas não conferem.");
            const accounts = JSON.parse(localStorage.getItem("aguaVivaAccounts") || "[]");
            if (accounts.some((account) => account.email === email)) throw new Error("Já existe uma conta com este e-mail.");
            const localAccount = { token: `local-morador-${Date.now()}`, role: "morador", name, email, password };
            accounts.push(localAccount);
            localStorage.setItem("aguaVivaAccounts", JSON.stringify(accounts));
            session = { token: localAccount.token, role: "morador", name, email };
        } else {
            if (selectedRole === "admin") {
                if (email !== "admin@aguaviva.com" || password !== "admin123") {
                    throw new Error("Acesso administrativo inválido.");
                }
                session = { token: "admin-fixed-agua-viva", role: "admin", name: "Administrador Regional", email };
            } else {
                if (email === "morador@aguaviva.com" && password === "morador123") {
                    session = { token: "demo-morador-agua-viva", role: "morador", name: "Morador", email };
                } else {
                    const accounts = JSON.parse(localStorage.getItem("aguaVivaAccounts") || "[]");
                    const account = accounts.find((item) => item.email === email && item.password === password);
                    if (!account) throw new Error("E-mail ou senha incorretos.");
                    session = { token: account.token, role: "morador", name: account.name, email: account.email };
                }
            }
        }
        sessionStorage.setItem("aguaVivaSession", JSON.stringify(session));
        syncAccount();
        loginDialog.close();
        render();
        showToast(accountMode === "register" ? "Conta criada com sucesso." : `Bem-vindo, ${session.name}.`);
    } catch (error) {
        showToast(error.message || "Não foi possível entrar.");
    }
});

document.getElementById("aiLauncher").addEventListener("click", openAi);
const heroReportButton = document.getElementById("heroReportButton");
if (heroReportButton) heroReportButton.addEventListener("click", () => dialog.showModal());
document.getElementById("closeAi").addEventListener("click", () => document.getElementById("aiPanel").classList.remove("open"));
document.getElementById("aiForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = document.getElementById("aiInput");
    const messages = document.getElementById("aiMessages");
    const question = input.value.trim();
    if (!question) return;
    messages.insertAdjacentHTML("beforeend", `<div class="ai-message user">${escapeHtml(question)}</div>`);
    input.value = "";
    window.setTimeout(() => {
        messages.insertAdjacentHTML("beforeend", `<div class="ai-message assistant">${escapeHtml(aiReply(question))}</div>`);
        messages.scrollTop = messages.scrollHeight;
    }, 280);
});
