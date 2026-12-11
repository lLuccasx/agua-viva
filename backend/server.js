const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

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
    status TEXT NOT NULL DEFAULT 'aberta',
    date TEXT NOT NULL,
    denunciations INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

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
  response.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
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
    status: row.status,
    date: row.date,
    denunciations: row.denunciations
  };
}

function serveStatic(request, response) {
  const urlPath = request.url === "/" ? "/index.html" : request.url.split("?")[0];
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
            status: "aberta",
            date: "Agora",
            denunciations: 0
          })
        });
        sendJson(response, 201, serialize(rows[0]));
      } else {
        const insert = database.prepare(`
          INSERT INTO occurrences
            (type, neighborhood, address, city, description, resident_name, status, date, denunciations)
          VALUES (?, ?, ?, ?, ?, ?, 'aberta', 'Agora', 0)
        `);
        const result = insert.run(
          body.type.trim(), body.neighborhood.trim(), body.address.trim(),
          body.city.trim(), body.description.trim(), body.residentName.trim()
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
                (type, neighborhood, address, city, description, resident_name, status, date, denunciations)
              VALUES (?, ?, ?, ?, ?, ?, 'aberta', 'Agora', 0)
            `);
            const result = insert.run(body.type.trim(), body.neighborhood.trim(), body.address.trim(), body.city.trim(), body.description.trim(), body.residentName.trim());
            const row = database.prepare("SELECT * FROM occurrences WHERE id = ?").get(result.lastInsertRowid);
            sendJson(response, 201, serialize(row));
            return;
          }
        }
      sendJson(response, 400, { error: error.message });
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
    const rows = await supabaseRequest("occurrences?select=id&limit=1");
    if (rows.length > 0) return;

    await supabaseRequest("occurrences", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify([
        { type: "Vazamento de água", neighborhood: "Centro", address: "Rua João Pessoa", city: "Campina Grande", description: "Vazamento constante na calçada ocupa parte da via.", resident_name: "Maria Silva", status: "analise", date: "Hoje, 08:30", denunciations: 2 },
        { type: "Esgoto a céu aberto", neighborhood: "Jardim Paulistano", address: "Rua das Mangueiras", city: "Campina Grande", description: "Esgoto vem retornando para a rua após cada chuva.", resident_name: "João Pereira", status: "aberta", date: "Ontem, 16:10", denunciations: 5 },
        { type: "Falta de água", neighborhood: "Bodocongó", address: "Avenida Brasília", city: "Campina Grande", description: "O abastecimento está interrompido há mais de dois dias.", resident_name: "Ana Souza", status: "resolvida", date: "09 dez, 11:45", denunciations: 1 }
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
