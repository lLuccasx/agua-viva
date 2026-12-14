const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const crypto = require("node:crypto");

const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z_]+)=(.*)$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].trim();
  }
}

const host = "127.0.0.1";
const port = Number(process.env.PORT) || 3000;
const frontendDirectory = path.resolve(__dirname, "..", "frontend");
const databasePath = path.join(__dirname, "agua-viva.db");
const database = new DatabaseSync(databasePath);
const supabaseUrl = (process.env.SUPABASE_URL || "").replace(/\/rest\/v1\/?.*$/, "").replace(/\/$/, "");
const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY || "";
const useSupabase = Boolean(supabaseUrl && supabaseKey);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith("scrypt:")) return false;
  const [, salt, expected] = stored.split(":");
  const actual = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}

async function supabaseRequest(endpoint, options = {}) {
  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
    ...(options.headers || {})
  };
  const response = await fetch(`${supabaseUrl}/rest/v1/${endpoint}`, { ...options, headers });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(payload?.message || payload?.error || `Erro Supabase (${response.status})`);
  return payload;
}

database.exec(`
  CREATE TABLE IF NOT EXISTS occurrences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    neighborhood TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL,
    description TEXT NOT NULL,
    resident_name TEXT NOT NULL,
    resident_phone TEXT,
    resident_email TEXT,
    status TEXT NOT NULL DEFAULT 'aberta',
    date TEXT NOT NULL,
    denunciations INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);
const existingColumns = database.prepare("PRAGMA table_info(occurrences)").all().map((column) => column.name);
if (!existingColumns.includes("resident_phone")) database.exec("ALTER TABLE occurrences ADD COLUMN resident_phone TEXT;");
if (!existingColumns.includes("resident_email")) database.exec("ALTER TABLE occurrences ADD COLUMN resident_email TEXT;");

const seedCount = database.prepare("SELECT COUNT(*) AS total FROM occurrences").get().total;
if (seedCount === 0) {
  const insert = database.prepare(`
    INSERT INTO occurrences
      (type, neighborhood, address, city, description, resident_name, status, date, denunciations)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insert.run("Vazamento de água", "Centro", "Rua João Pessoa", "Campina Grande", "Vazamento constante na calçada ocupa parte da via.", "Maria Silva", "analise", "Hoje, 08:30", 2);
  insert.run("Esgoto a céu aberto", "Jardim Paulistano", "Rua das Mangueiras", "Campina Grande", "Esgoto vem retornando para a rua após cada chuva.", "João Pereira", "aberta", "Ontem, 16:10", 5);
  insert.run("Falta de água", "Bodocongó", "Avenida Brasília", "Campina Grande", "O abastecimento está interrompido há mais de dois dias.", "Ana Souza", "resolvida", "09 dez, 11:45", 1);
}

function setHeaders(response) {
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function sendJson(response, statusCode, payload) {
  setHeaders(response);
  response.writeHead(statusCode);
  response.end(JSON.stringify(payload));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) reject(new Error("Corpo da requisição muito grande"));
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("JSON inválido"));
      }
    });
  });
}

function serialize(row) {
  return {
    id: row.id,
    type: row.type,
    neighborhood: row.neighborhood,
    address: row.address,
    city: row.city,
    description: row.description,
    residentName: row.resident_name,
    residentPhone: row.resident_phone || "",
    residentEmail: row.resident_email || "",
    status: row.status,
    date: row.date,
    denunciations: row.denunciations
  };
}

function serveStatic(request, response) {
  const pathname = request.url.split("?")[0];
  const urlPath = pathname === "" || pathname === "/" ? "/index.html" : pathname;
  const filePath = path.resolve(frontendDirectory, `.${decodeURIComponent(urlPath)}`);

  if (!filePath.startsWith(frontendDirectory)) {
    response.writeHead(403).end("Acesso negado");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500);
      response.end(error.code === "ENOENT" ? "Página não encontrada" : "Erro ao carregar página");
      return;
    }

    const extension = path.extname(filePath);
    const contentTypes = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".json": "application/json; charset=utf-8"
    };
    response.setHeader("Content-Type", contentTypes[extension] || "application/octet-stream");
    response.end(content);
  });
}

const server = http.createServer(async (request, response) => {
  if (request.method === "OPTIONS") {
    setHeaders(response);
    response.writeHead(204);
    response.end();
    return;
  }

  const url = new URL(request.url, `http://${request.headers.host || `${host}:${port}`}`);

  if (url.pathname === "/api/occurrences" && request.method === "GET") {
    try {
      if (useSupabase) {
        const rows = await supabaseRequest("occurrences?select=*&order=id.desc");
        sendJson(response, 200, rows.map((row) => serialize(row)));
      } else {
        const rows = database.prepare("SELECT * FROM occurrences ORDER BY id DESC").all();
        sendJson(response, 200, rows.map(serialize));
      }
    } catch (error) {
      const rows = database.prepare("SELECT * FROM occurrences ORDER BY id DESC").all();
      sendJson(response, 200, rows.map(serialize));
    }
    return;
  }

  if (url.pathname === "/api/register" && request.method === "POST") {
    let body;
    try {
      body = await readJson(request);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const role = body.role === "admin" ? "admin" : "morador";

      if (name.length < 3 || !email.includes("@") || password.length < 6) {
        sendJson(response, 400, { error: "Informe nome, e-mail e uma senha com pelo menos 6 caracteres." });
        return;
      }
      if (role === "admin") {
        sendJson(response, 403, { error: "O administrador não pode criar uma conta." });
        return;
      }

      if (useSupabase) {
        const existing = await supabaseRequest(`accounts?select=id&email=eq.${encodeURIComponent(email)}&limit=1`);
        if (existing.length) {
          sendJson(response, 409, { error: "Já existe uma conta com este e-mail." });
          return;
        }
        const rows = await supabaseRequest("accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json", Prefer: "return=representation" },
          body: JSON.stringify({ name, email, password_hash: hashPassword(password), role })
        });
        sendJson(response, 201, { token: `agua-viva-${role}-${rows[0].id}`, role, name, email });
      } else {
        database.exec(`CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
        const existing = database.prepare("SELECT id FROM accounts WHERE email = ?").get(email);
        if (existing) { sendJson(response, 409, { error: "Já existe uma conta com este e-mail." }); return; }
        const result = database.prepare("INSERT INTO accounts (name, email, password_hash, role) VALUES (?, ?, ?, ?)").run(name, email, hashPassword(password), role);
        sendJson(response, 201, { token: `agua-viva-${role}-${result.lastInsertRowid}`, role, name, email });
      }
    } catch (error) {
      if (useSupabase) {
        if (body) {
          const name = String(body.name || "").trim();
          const email = String(body.email || "").trim().toLowerCase();
          const password = String(body.password || "");
          const role = body.role === "admin" ? "admin" : "morador";
          if (name.length >= 3 && email.includes("@") && password.length >= 6 && role !== "admin") {
            database.exec(`CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
            const existing = database.prepare("SELECT id FROM accounts WHERE email = ?").get(email);
            if (existing) { sendJson(response, 409, { error: "Já existe uma conta com este e-mail." }); return; }
            const result = database.prepare("INSERT INTO accounts (name, email, password_hash, role) VALUES (?, ?, ?, ?)").run(name, email, hashPassword(password), role);
            sendJson(response, 201, { token: `agua-viva-${role}-${result.lastInsertRowid}`, role, name, email });
            return;
          }
        }
      }
      sendJson(response, 400, { error: error.message });
    }
    return;
  }

  if (url.pathname === "/api/login" && request.method === "POST") {
    let body;
    try {
      body = await readJson(request);
      const role = body.role === "admin" ? "admin" : "morador";
      const accounts = {
        morador: { email: "morador@aguaviva.com", password: "morador123", name: "Morador" },
        admin: { email: "admin@aguaviva.com", password: "admin123", name: "Administrador Regional" }
      };
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");

      if (role === "admin") {
        if (email !== accounts.admin.email || password !== accounts.admin.password) {
          sendJson(response, 401, { error: "Acesso administrativo inválido." });
          return;
        }
        sendJson(response, 200, { token: "admin-fixed-agua-viva", role: "admin", name: accounts.admin.name, email: accounts.admin.email });
        return;
      }

      if (useSupabase) {
        const rows = await supabaseRequest(`accounts?select=id,name,email,role,password_hash&email=eq.${encodeURIComponent(email)}&role=eq.${role}&limit=1`);
        if (rows.length && verifyPassword(password, rows[0].password_hash)) {
          sendJson(response, 200, { token: `agua-viva-${role}-${rows[0].id}`, role, name: rows[0].name, email: rows[0].email });
          return;
        }
      } else {
        database.exec(`CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
        const row = database.prepare("SELECT id, name, email, role, password_hash FROM accounts WHERE email = ? AND role = ?").get(email, role);
        if (row && verifyPassword(password, row.password_hash)) {
          sendJson(response, 200, { token: `agua-viva-${role}-${row.id}`, role, name: row.name, email: row.email });
          return;
        }
      }

      const account = accounts[role];
      if (email !== account.email || password !== account.password) {
        sendJson(response, 401, { error: "E-mail ou senha incorretos." });
        return;
      }
      sendJson(response, 200, { token: `demo-${role}-agua-viva`, role, name: account.name, email: account.email });
    } catch (error) {
      if (body) {
        const demoAccounts = {
          morador: { email: "morador@aguaviva.com", password: "morador123", name: "Morador" },
          admin: { email: "admin@aguaviva.com", password: "admin123", name: "Administrador Regional" }
        };
        const demoRole = body.role === "admin" ? "admin" : "morador";
        const demo = demoAccounts[demoRole];
        const demoEmail = String(body.email || "").trim().toLowerCase();
        const demoPassword = String(body.password || "");
        if (demoEmail === demo.email && demoPassword === demo.password) {
          sendJson(response, 200, { token: `demo-${demoRole}-agua-viva`, role: demoRole, name: demo.name, email: demo.email });
          return;
        }
        database.exec(`CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
        const email = String(body.email || "").trim().toLowerCase();
        const role = body.role === "admin" ? "admin" : "morador";
        const row = database.prepare("SELECT id, name, email, role, password_hash FROM accounts WHERE email = ? AND role = ?").get(email, role);
        if (row && verifyPassword(String(body.password || ""), row.password_hash)) {
          sendJson(response, 200, { token: `agua-viva-${role}-${row.id}`, role, name: row.name, email: row.email });
          return;
        }
      }
      sendJson(response, 400, { error: error.message });
    }
    return;
  }

  if (url.pathname === "/api/occurrences" && request.method === "POST") {
    let body;
    try {
      body = await readJson(request);
      const required = ["type", "neighborhood", "address", "city", "description", "residentName"];
      if (required.some((field) => !String(body[field] || "").trim())) {
        sendJson(response, 400, { error: "Preencha todos os campos obrigatórios." });
        return;
      }

      if (useSupabase) {
        const rows = await supabaseRequest("occurrences", {
          method: "POST",
          headers: { "Content-Type": "application/json", Prefer: "return=representation" },
          body: JSON.stringify({
            type: body.type.trim(),
            neighborhood: body.neighborhood.trim(),
            address: body.address.trim(),
            city: body.city.trim(),
            description: body.description.trim(),
            resident_name: body.residentName.trim(),
            resident_phone: body.residentPhone?.trim() || null,
            resident_email: body.residentEmail?.trim() || null,
            status: "aberta",
            date: "Agora",
            denunciations: 0
          })
        });
        sendJson(response, 201, serialize(rows[0]));
      } else {
        const insert = database.prepare(`
          INSERT INTO occurrences
            (type, neighborhood, address, city, description, resident_name, resident_phone, resident_email, status, date, denunciations)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aberta', 'Agora', 0)
        `);
        const result = insert.run(
          body.type.trim(), body.neighborhood.trim(), body.address.trim(),
          body.city.trim(), body.description.trim(), body.residentName.trim(),
          body.residentPhone?.trim() || null, body.residentEmail?.trim() || null
        );
        const row = database.prepare("SELECT * FROM occurrences WHERE id = ?").get(result.lastInsertRowid);
        sendJson(response, 201, serialize(row));
      }
    } catch (error) {
      if (useSupabase && body) {
          const required = ["type", "neighborhood", "address", "city", "description", "residentName"];
          if (!required.some((field) => !String(body[field] || "").trim())) {
            const insert = database.prepare(`
              INSERT INTO occurrences
                (type, neighborhood, address, city, description, resident_name, resident_phone, resident_email, status, date, denunciations)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aberta', 'Agora', 0)
            `);
            const result = insert.run(body.type.trim(), body.neighborhood.trim(), body.address.trim(), body.city.trim(), body.description.trim(), body.residentName.trim(), body.residentPhone?.trim() || null, body.residentEmail?.trim() || null);
            const row = database.prepare("SELECT * FROM occurrences WHERE id = ?").get(result.lastInsertRowid);
            sendJson(response, 201, serialize(row));
            return;
          }
        }
      sendJson(response, 400, { error: error.message });
    }
    return;
  }

  const statusMatch = url.pathname.match(/^\/api\/occurrences\/([0-9]+)\/status$/);
  if (statusMatch && request.method === "PATCH") {
    const id = Number(statusMatch[1]);
    try {
      const body = await readJson(request);
      if (!["aberta", "analise", "resolvida"].includes(body.status)) {
        sendJson(response, 400, { error: "Status inválido." });
        return;
      }
      if (useSupabase) {
        const rows = await supabaseRequest(`occurrences?id=eq.${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Prefer: "return=representation" },
          body: JSON.stringify({ status: body.status, date: body.status === "resolvida" ? "Resolvida pela equipe" : body.status === "analise" ? "Em atendimento técnico" : "Reaberta pela equipe" })
        });
        if (!rows.length) { sendJson(response, 404, { error: "Ocorrência não encontrada." }); return; }
        sendJson(response, 200, serialize(rows[0]));
      } else {
        const row = database.prepare("SELECT * FROM occurrences WHERE id = ?").get(id);
        if (!row) { sendJson(response, 404, { error: "Ocorrência não encontrada." }); return; }
        database.prepare("UPDATE occurrences SET status = ?, date = ? WHERE id = ?").run(body.status, body.status === "resolvida" ? "Resolvida pela equipe" : body.status === "analise" ? "Em atendimento técnico" : "Reaberta pela equipe", id);
        sendJson(response, 200, serialize(database.prepare("SELECT * FROM occurrences WHERE id = ?").get(id)));
      }
    } catch (error) {
      sendJson(response, 502, { error: error.message });
    }
    return;
  }

  const denunciationMatch = url.pathname.match(/^\/api\/occurrences\/([0-9]+)\/denounce$/);
  if (denunciationMatch && request.method === "POST") {
    const id = Number(denunciationMatch[1]);

    if (useSupabase) {
      try {
        const rows = await supabaseRequest(`occurrences?select=*&id=eq.${id}`);
        if (!rows.length) {
          sendJson(response, 404, { error: "Ocorrência não encontrada." });
          return;
        }
        const updatedRows = await supabaseRequest(`occurrences?id=eq.${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Prefer: "return=representation" },
          body: JSON.stringify({
            status: "aberta",
            date: "Reaberta agora",
            denunciations: rows[0].denunciations + 1
          })
        });
        sendJson(response, 200, serialize(updatedRows[0]));
      } catch (error) {
        const row = database.prepare("SELECT * FROM occurrences WHERE id = ?").get(id);
        if (!row) {
          sendJson(response, 404, { error: "Ocorrência não encontrada." });
          return;
        }
        database.prepare(`UPDATE occurrences SET status = 'aberta', date = 'Reaberta agora', denunciations = denunciations + 1 WHERE id = ?`).run(id);
        const updated = database.prepare("SELECT * FROM occurrences WHERE id = ?").get(id);
        sendJson(response, 200, serialize(updated));
      }
      return;
    }

    const row = database.prepare("SELECT * FROM occurrences WHERE id = ?").get(id);
    if (!row) {
      sendJson(response, 404, { error: "Ocorrência não encontrada." });
      return;
    }

    database.prepare(`
      UPDATE occurrences
      SET status = 'aberta', date = 'Reaberta agora', denunciations = denunciations + 1
      WHERE id = ?
    `).run(id);
    const updated = database.prepare("SELECT * FROM occurrences WHERE id = ?").get(id);
    sendJson(response, 200, serialize(updated));
    return;
  }

  if (request.method === "GET" && !url.pathname.startsWith("/api/")) {
    serveStatic(request, response);
    return;
  }

  sendJson(response, 404, { error: "Rota não encontrada." });
});

async function seedSupabase() {
  if (!useSupabase) return;

  try {
    const rows = await supabaseRequest("occurrences?select=id");
    if (rows.length >= 9) return;

    await supabaseRequest("occurrences", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify([
        { type: "Água imprópria para consumo", neighborhood: "Bairro Santa Luzia", address: "Praça da Fonte", city: "Salinas", description: "A água está com forte alteração de cor e odor desde o último abastecimento.", resident_name: "Carlos Mendes", resident_phone: "(38) 99321-8850", resident_email: "carlos.mendes@email.com", status: "analise", date: "Hoje, 10:05", denunciations: 7 },
        { type: "Bueiro entupido", neighborhood: "Nova Pirapora", address: "Rua São João, próximo ao mercado", city: "Pirapora", description: "A boca de lobo está acumulando lixo e a rua já começa a alagar durante a chuva.", resident_name: "Beatriz Lima", resident_phone: "(38) 98456-2012", resident_email: "beatriz.lima@email.com", status: "aberta", date: "11 dez, 16:20", denunciations: 4 },
        { type: "Rede de esgoto rompida", neighborhood: "Povoado Várzea", address: "Estrada Vicente Nunes", city: "Francisco Sá", description: "Uma rede exposta está contaminando o terreno próximo às casas da comunidade.", resident_name: "Lucas Gomes", resident_phone: "(38) 99118-7821", resident_email: "lucas.gomes@email.com", status: "aberta", date: "10 dez, 09:12", denunciations: 6 },
        { type: "Falta de coleta de esgoto", neighborhood: "Distrito Industrial", address: "Rua dos Tanques", city: "Espinosa", description: "Moradores não recebem coleta regular e o sistema improvisado causa mau cheiro.", resident_name: "Fernanda Rocha", resident_phone: "(38) 98502-4401", resident_email: "fernanda.rocha@email.com", status: "analise", date: "09 dez, 14:35", denunciations: 3 },
        { type: "Poço ou nascente contaminada", neighborhood: "Zona Rural", address: "Comunidade São Benedito", city: "São Francisco", description: "A água da nascente usada pela comunidade apresenta espuma e alteração de cor.", resident_name: "Antônio Reis", resident_phone: "(38) 99872-6658", resident_email: "antonio.reis@email.com", status: "aberta", date: "08 dez, 11:50", denunciations: 9 },
        { type: "Manutenção de caixa d'água", neighborhood: "Vila Nova", address: "Rua das Palmeiras", city: "Bocaiuva", description: "A caixa comunitária está sem limpeza há meses e o serviço de abastecimento está irregular.", resident_name: "Patrícia Alves", resident_phone: "(38) 98844-7723", resident_email: "patricia.alves@email.com", status: "resolvida", date: "07 dez, 15:10", denunciations: 2 }
      ])
    });
  } catch (error) {
    console.log(`Não foi possível adicionar dados iniciais ao Supabase: ${error.message}`);
  }
}

server.listen(port, host, async () => {
  console.log(`Água Viva rodando em http://${host}:${port}`);
  console.log(useSupabase ? `Banco: Supabase (${supabaseUrl})` : `Banco SQLite em ${databasePath}`);
  await seedSupabase();
});
