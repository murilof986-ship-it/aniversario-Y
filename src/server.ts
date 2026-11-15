import "dotenv/config";
import { randomBytes, timingSafeEqual } from "node:crypto";
import path from "node:path";
import Database from "better-sqlite3";
import express, { NextFunction, Request, Response } from "express";

const app = express();
const port = Number(process.env.PORT ?? 3000);
const adminPassword = process.env.ADMIN_PASSWORD;
const publicDirectory = path.join(__dirname, "..", "public");
const database = new Database(path.join(__dirname, "..", "guests.sqlite"));
const activeTokens = new Map<string, number>();
const sessionLifetimeMs = 8 * 60 * 60 * 1000;

if (!adminPassword) {
  throw new Error("ADMIN_PASSWORD não foi definida. Configure-a no arquivo .env.");
}

database.pragma("journal_mode = WAL");
database.exec(`
  CREATE TABLE IF NOT EXISTS guests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`);

interface Guest {
  id: number;
  name: string;
  phone: string;
  created_at: string;
}

interface AuthenticatedRequest extends Request {
  adminAuthenticated?: boolean;
}

app.disable("x-powered-by");
app.use(express.json({ limit: "10kb" }));
app.use(express.static(publicDirectory));

app.get("/", (_request, response) => {
  response.sendFile(path.join(publicDirectory, "index.html"));
});

app.get("/admin", (_request, response) => {
  response.sendFile(path.join(publicDirectory, "admin.html"));
});

app.get("/confirmar", (_request, response) => {
  response.sendFile(path.join(publicDirectory, "rsvp.html"));
});

app.get("/opcoes", (_request, response) => {
  response.sendFile(path.join(publicDirectory, "opcoes.html"));
});

app.post("/api/guests", (request: Request, response: Response) => {
  const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
  const phone = typeof request.body?.phone === "string" ? request.body.phone : "";
  const digits = phone.replace(/\D/g, "");

  if (name.length < 3 || name.length > 120) {
    response.status(400).json({ error: "Informe seu nome completo (mínimo de 3 caracteres)." });
    return;
  }

  if (digits.length < 10 || digits.length > 11) {
    response.status(400).json({ error: "Informe um telefone válido com DDD." });
    return;
  }

  const result = database
    .prepare("INSERT INTO guests (name, phone) VALUES (?, ?)")
    .run(name, digits);

  response.status(201).json({ id: Number(result.lastInsertRowid), name });
});

app.post("/api/admin/login", (request: Request, response: Response) => {
  const suppliedPassword =
    typeof request.body?.password === "string" ? request.body.password : "";
  const supplied = Buffer.from(suppliedPassword);
  const expected = Buffer.from(adminPassword);
  const passwordMatches =
    supplied.length === expected.length && timingSafeEqual(supplied, expected);

  if (!passwordMatches) {
    response.status(401).json({ error: "Senha incorreta. Tente novamente." });
    return;
  }

  const token = randomBytes(32).toString("base64url");
  activeTokens.set(token, Date.now() + sessionLifetimeMs);
  response.json({ token });
});

function requireAdmin(
  request: AuthenticatedRequest,
  response: Response,
  next: NextFunction,
): void {
  const authorization = request.header("authorization") ?? "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";
  const expiresAt = activeTokens.get(token);

  if (!expiresAt || expiresAt <= Date.now()) {
    activeTokens.delete(token);
    response.status(401).json({ error: "Sua sessão expirou. Entre novamente." });
    return;
  }

  request.adminAuthenticated = true;
  next();
}

app.get(
  "/api/admin/guests",
  requireAdmin,
  (_request: AuthenticatedRequest, response: Response) => {
    const guests = database
      .prepare("SELECT id, name, phone, created_at FROM guests ORDER BY created_at DESC, id DESC")
      .all() as Guest[];
    response.json({ guests, total: guests.length });
  },
);

app.delete(
  "/api/admin/guests/:id",
  requireAdmin,
  (request: AuthenticatedRequest, response: Response) => {
    const id = Number(request.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      response.status(400).json({ error: "Identificador de convidado inválido." });
      return;
    }

    const result = database.prepare("DELETE FROM guests WHERE id = ?").run(id);
    if (result.changes === 0) {
      response.status(404).json({ error: "Convidado não encontrado." });
      return;
    }
    response.status(204).end();
  },
);

const server = app.listen(port, () => {
  console.log(`XV da Yasmin disponível em http://localhost:${port}`);
});

function shutdown(): void {
  server.close(() => {
    database.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
