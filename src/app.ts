import "dotenv/config";
import { createHmac, timingSafeEqual } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient, type Row } from "@libsql/client";
import express, { NextFunction, Request, Response } from "express";

const app = express();
const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const adminPassword = process.env.ADMIN_PASSWORD;
const sessionLifetimeMs = 8 * 60 * 60 * 1000;
const tursoUrl = process.env.TURSO_DATABASE_URL;
const tursoAuthToken = process.env.TURSO_AUTH_TOKEN;
const usingTurso = Boolean(tursoUrl && tursoAuthToken);

if (!adminPassword) {
  throw new Error("ADMIN_PASSWORD não foi definida. Configure-a no arquivo .env.");
}

if (Boolean(tursoUrl) !== Boolean(tursoAuthToken)) {
  throw new Error("TURSO_DATABASE_URL e TURSO_AUTH_TOKEN devem ser configuradas juntas.");
}

if (process.env.VERCEL && !usingTurso) {
  throw new Error("Configure TURSO_DATABASE_URL e TURSO_AUTH_TOKEN nas variáveis da Vercel.");
}

export const database = createClient({
  url:
    tursoUrl ??
    pathToFileURL(path.resolve(currentDirectory, "..", "guests.sqlite")).href,
  ...(tursoAuthToken ? { authToken: tursoAuthToken } : {}),
});

const databaseReady = database.execute(`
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

type AsyncHandler = (
  request: Request,
  response: Response,
  next: NextFunction,
) => Promise<void>;

function asyncRoute(handler: AsyncHandler): express.RequestHandler {
  return (request, response, next) => {
    void handler(request, response, next).catch(next);
  };
}

function parseGuest(row: Row): Guest {
  return {
    id: Number(row.id),
    name: String(row.name),
    phone: String(row.phone),
    created_at: String(row.created_at),
  };
}

function createAdminToken(): string {
  const expiresAt = Date.now() + sessionLifetimeMs;
  const signature = createHmac("sha256", adminPassword!)
    .update(String(expiresAt))
    .digest("base64url");
  return `${expiresAt}.${signature}`;
}

function isValidAdminToken(token: string): boolean {
  const [expiresAtText, signature] = token.split(".");
  const expiresAt = Number(expiresAtText);
  if (
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= Date.now() ||
    expiresAt > Date.now() + sessionLifetimeMs + 1000 ||
    !signature
  ) {
    return false;
  }

  const expected = createHmac("sha256", adminPassword!)
    .update(expiresAtText)
    .digest();
  const supplied = Buffer.from(signature, "base64url");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

app.disable("x-powered-by");
app.use(express.json({ limit: "10kb" }));

app.post(
  "/api/guests",
  asyncRoute(async (request, response) => {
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

    await databaseReady;
    const result = await database.execute({
      sql: "INSERT INTO guests (name, phone) VALUES (?, ?)",
      args: [name, digits],
    });
    response.status(201).json({ id: Number(result.lastInsertRowid), name });
  }),
);

app.post("/api/admin/login", (request: Request, response: Response) => {
  const suppliedPassword =
    typeof request.body?.password === "string" ? request.body.password : "";
  const supplied = Buffer.from(suppliedPassword);
  const expected = Buffer.from(adminPassword!);
  const passwordMatches =
    supplied.length === expected.length && timingSafeEqual(supplied, expected);

  if (!passwordMatches) {
    response.status(401).json({ error: "Senha incorreta. Tente novamente." });
    return;
  }

  response.json({ token: createAdminToken() });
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

  if (!isValidAdminToken(token)) {
    response.status(401).json({ error: "Sua sessão expirou. Entre novamente." });
    return;
  }

  request.adminAuthenticated = true;
  next();
}

app.get(
  "/api/admin/guests",
  requireAdmin,
  asyncRoute(async (_request, response) => {
    await databaseReady;
    const result = await database.execute(
      "SELECT id, name, phone, created_at FROM guests ORDER BY created_at DESC, id DESC",
    );
    const guests = result.rows.map(parseGuest);
    response.json({ guests, total: guests.length });
  }),
);

app.delete(
  "/api/admin/guests/:id",
  requireAdmin,
  asyncRoute(async (request, response) => {
    const id = Number(request.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      response.status(400).json({ error: "Identificador de convidado inválido." });
      return;
    }

    await databaseReady;
    const result = await database.execute({
      sql: "DELETE FROM guests WHERE id = ?",
      args: [id],
    });
    if (result.rowsAffected === 0) {
      response.status(404).json({ error: "Convidado não encontrado." });
      return;
    }
    response.status(204).end();
  }),
);

app.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
  if (response.headersSent) {
    next(error);
    return;
  }
  console.error("Erro ao processar requisição da API:", error);
  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.parse.failed"
  ) {
    response.status(400).json({ error: "O corpo da solicitação não é um JSON válido." });
    return;
  }
  const status =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
      ? error.status
      : 500;
  if (status >= 400 && status < 500) {
    response.status(status).json({ error: "A solicitação não pôde ser processada." });
    return;
  }
  response.status(500).json({ error: "Não foi possível processar a solicitação." });
});

export default app;
