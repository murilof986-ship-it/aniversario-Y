import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import app, { database } from "./app.js";

const port = Number(process.env.PORT ?? 3000);
const publicDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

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
app.get("/presentes", (_request, response) => {
  response.sendFile(path.join(publicDirectory, "presentes.html"));
});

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
