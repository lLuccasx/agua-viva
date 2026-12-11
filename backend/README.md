# Água Viva - Backend

## Executar

Na pasta do projeto:

```powershell
cd backend
node server.js
```

Abra `http://127.0.0.1:3000`.

O banco SQLite será criado automaticamente em `backend/agua-viva.db`.

## API

- `GET /api/occurrences` - lista ocorrências
- `POST /api/occurrences` - cria ocorrência
- `POST /api/occurrences/:id/denounce` - reabre uma ocorrência resolvida
