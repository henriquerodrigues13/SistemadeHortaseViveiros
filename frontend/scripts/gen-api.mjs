// Gera os tipos da API a partir do /openapi.json do backend em execução.
// Uso: npm run gen:api   (lê VITE_API_URL do ambiente ou do arquivo .env)
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function lerVariavelDoEnv(nome) {
  const caminho = resolve(raiz, ".env");
  if (!existsSync(caminho)) return undefined;
  for (const linha of readFileSync(caminho, "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && m[1] === nome) return m[2];
  }
  return undefined;
}

const base = (process.env.VITE_API_URL ?? lerVariavelDoEnv("VITE_API_URL") ?? "http://localhost:8000").replace(/\/+$/, "");
const saida = "src/services/api/generated/schema.d.ts";
const url = `${base}/openapi.json`;

console.log(`Gerando tipos a partir de ${url}`);
const cli = resolve(raiz, "node_modules/openapi-typescript/bin/cli.js");
const resultado = spawnSync(process.execPath, [cli, url, "-o", saida], {
  cwd: raiz,
  stdio: "inherit",
});

if (resultado.status !== 0) {
  console.error("Falha ao gerar os tipos. A API está rodando e o VITE_API_URL está correto?");
  process.exit(resultado.status ?? 1);
}
console.log(`Tipos gerados em ${saida}`);
