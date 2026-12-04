#!/usr/bin/env node
/**
 * Índice único de pacientes do vSaúde para a busca dos apps (BuscaVS, ../../busca-vsaude.js)
 * ------------------------------------------------------------------------------------------
 * Somente leitura no vSaúde. Roda na nuvem (a chave VSAUDE-API-KEY é injetada pelo proxy;
 * localmente, defina VSAUDE_API_KEY). Nenhum dado de paciente vai para o git ou para o log.
 *
 * Junta, nesta ordem:
 *   1. o índice anterior (documentos c00, c01… salvos pela ferramenta ArtifactData) — é a base,
 *      com o cadastro completo já montado (ninguém some do índice);
 *   2. a agenda do médico desde 07/2024 (ScheduleService/GetAll): nome, telefone e CPF mais
 *      recentes, data da última consulta atendida e da próxima marcada, e quem é novo;
 *   3. as buscas pedidas nos apps ("Pedir busca no vSaúde"): PatientService/Search por termo
 *      (e também só pelo 1º + último nome), até 20 cadastros por termo;
 *   4. PatientService/Get para quem entrou agora (nascimento, e-mail, peso), até --max-get por rodada.
 *
 * Uso:
 *   NODE_USE_ENV_PROXY=1 node indice-pacientes.mjs <pasta-saida> [--anterior <pasta ou arquivo>]... [--buscas buscas.json] [--max-get 150]
 *   buscas.json: {"termos": ["...", ...]}
 * Saída: <pasta-saida>/c00.json, c01.json… cada um {atualizadoEm (ms), parte, partes, total, p: [[id, nome, cpf, telefone,
 *   e-mail, nascimento, peso, última consulta, próxima consulta], ...]} (600 por documento) e <pasta-saida>.resumo.json (só contagens).
 */
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const BASE = "https://public-api.vsaude.com.br/api/services/app";
const MEDICO = "8ff03fa9-0ef3-4d11-a6dc-b1dd00878475";
const ATENDIDO = new Set([8, 81, 82, 90]);
const POR_DOC = 600;

const args = process.argv.slice(2);
const SAIDA = args[0];
if (!SAIDA || SAIDA.startsWith("--")) { console.error("Uso: node indice-pacientes.mjs <pasta-saida> [--anterior pasta]... [--buscas buscas.json] [--max-get 150]"); process.exit(1); }
const vals = (k) => args.flatMap((a, i) => (a === k && args[i + 1] ? [args[i + 1]] : []));
const MAX_GET = +(vals("--max-get")[0] || 150);

async function call(path, body, metodo = "POST") {
  const headers = { "Content-Type": "application/json" };
  if (process.env.VSAUDE_API_KEY) headers["VSAUDE-API-KEY"] = process.env.VSAUDE_API_KEY;
  for (let t = 1; ; t++) {
    const res = await fetch(`${BASE}/${path}`, { method: metodo, headers, body: metodo === "GET" ? undefined : JSON.stringify(body || {}) });
    const txt = await res.text(); let d; try { d = JSON.parse(txt); } catch { d = null; }
    if (res.ok && d && d.success !== false) return d.result ?? d;
    if (res.status === 401 || res.status === 403) throw new Error(`vSaúde recusou a chave (HTTP ${res.status}): conferir a chave no ambiente`);
    if (t >= 4) throw new Error(`${path.split("?")[0]}: HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, (res.status === 429 ? 8000 : 2500) * t));
  }
}
const items = (r) => (Array.isArray(r) ? r : r?.items ?? []);
const dig = (s) => String(s || "").replace(/\D/g, "");
const limpa = (s) => String(s || "").replace(/\s+/g, " ").trim();
const diaBR = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const agora = new Date(), hoje = diaBR(agora.toISOString());

/* ---------- 1. índice anterior ---------- */
// aceita: pasta com um JSON por documento ({p:[...]} ou {data:{p:[...]}}), ou arquivo com um documento por linha
function docsDe(caminho) {
  const out = [];
  const arquivos = statSync(caminho).isDirectory() ? readdirSync(caminho, { recursive: true }).map((f) => join(caminho, String(f))).filter((f) => statSync(f).isFile()) : [caminho];
  for (const f of arquivos) {
    const txt = readFileSync(f, "utf8");
    const tenta = (s) => { try { return JSON.parse(s); } catch { return null; } };
    const inteiro = tenta(txt);
    const lista = inteiro ? [inteiro] : txt.split("\n").map((l) => (l.includes("{") ? tenta(l.slice(l.indexOf("{"))) : null)).filter(Boolean);
    for (let d of lista) { while (d && !d.p && d.data) d = d.data; if (d && Array.isArray(d.p)) out.push(d); }
  }
  return out;
}
const idx = new Map(); // id → [id, nome, cpf, tel, email, nasc, peso, ultima, proxima]
let anteriores = 0;
for (const c of vals("--anterior")) {
  try { for (const d of docsDe(c)) for (const r of d.p) if (r && r[0] && r[1] && !idx.has(r[0])) { idx.set(r[0], [r[0], limpa(r[1]), dig(r[2]), dig(r[3]), r[4] || "", r[5] || "", r[6] ?? null, "", ""]); anteriores++; } }
  catch (e) { console.error(`aviso: não li o índice anterior em ${c} (${e.message})`); }
}

/* ---------- 2. agenda ---------- */
const jan = [];
for (let d = new Date("2024-07-01T12:00:00Z"); d < new Date(agora.getTime() + 200 * 864e5); d = new Date(d.getTime() + 182 * 864e5)) jan.push(d.toISOString().slice(0, 10));
const porAg = new Map();
for (const from of jan) for (const a of items(await call("ScheduleService/GetAll", { professionals: [MEDICO], from, range: 4 }))) porAg.set(a.id, a);
const novos = new Set();
let naAgenda = 0;
const visto = new Set();
for (const a of porAg.values()) {
  const pa = a.patient; if (!pa?.id || !pa.name) continue;
  let r = idx.get(pa.id);
  if (!r) { r = [pa.id, limpa(pa.name), dig(pa.personalIdentifier), dig(pa.phoneNumber), "", "", null, "", ""]; idx.set(pa.id, r); novos.add(pa.id); }
  if (!visto.has(pa.id)) { visto.add(pa.id); naAgenda++; r[1] = limpa(pa.name) || r[1]; if (dig(pa.personalIdentifier)) r[2] = dig(pa.personalIdentifier); if (dig(pa.phoneNumber)) r[3] = dig(pa.phoneNumber); }
  const dia = diaBR(a.date);
  if (dia <= hoje) { if (ATENDIDO.has(a.status) && dia > r[7]) r[7] = dia; }
  else if (!r[8] || dia < r[8]) r[8] = dia;
}

/* ---------- 3. buscas pedidas nos apps ---------- */
let termos = [];
for (const f of vals("--buscas")) { try { termos.push(...(JSON.parse(readFileSync(f, "utf8")).termos || [])); } catch {} }
termos = [...new Set(termos.map((t) => limpa(t).slice(0, 60)).filter((t) => t.length >= 3))].slice(0, 40);
let achadosBusca = 0;
for (const t of termos) {
  const d = dig(t), soNum = d.length >= 3 && d.length === t.replace(/[\s().\-\/]/g, "").length;
  const chaves = soNum ? (d.length === 11 ? [d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4"), d] : [d]) : [t];
  const w = t.split(" "); if (!soNum && w.length > 2) chaves.push(w[0] + " " + w[w.length - 1]);
  for (const k of chaves) {
    for (const x of items(await call(`PatientService/Search?keyword=${encodeURIComponent(k)}`, {}))) {
      if (!x.id || !x.name) continue;
      if (!idx.has(x.id)) { idx.set(x.id, [x.id, limpa(x.name), dig(x.personalIdentifier), dig(x.phoneNumber), "", "", null, "", ""]); novos.add(x.id); achadosBusca++; }
    }
  }
}

/* ---------- 4. detalhes de quem entrou agora ---------- */
let detalhados = 0;
for (const id of [...novos].slice(0, MAX_GET)) {
  try {
    const g = await call(`PatientService/Get?Id=${id}`, null, "GET"); const r = idx.get(id);
    if (g.birthday) r[5] = String(g.birthday).slice(0, 10);
    if (g.email) r[4] = String(g.email).trim();
    if (+g.weight > 0) r[6] = +g.weight;
    if (!r[2] && dig(g.personalIdentifier)) r[2] = dig(g.personalIdentifier);
    if (!r[3] && dig(g.phone)) r[3] = dig(g.phone);
    detalhados++;
  } catch (e) { if (/recusou a chave/.test(e.message)) throw e; }
}

/* ---------- saída ---------- */
const linhas = [...idx.values()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
if (!linhas.length) { console.error("índice vazio: nada gravado"); process.exit(2); }
rmSync(SAIDA, { recursive: true, force: true }); mkdirSync(SAIDA, { recursive: true });
const partes = Math.ceil(linhas.length / POR_DOC), em = agora.getTime();
for (let i = 0; i < partes; i++) {
  writeFileSync(join(SAIDA, `c${String(i).padStart(2, "0")}.json`), JSON.stringify({ atualizadoEm: em, parte: i, partes, total: linhas.length, p: linhas.slice(i * POR_DOC, (i + 1) * POR_DOC) }));
}
const resumo = { atualizadoEm: agora.toISOString(), total: linhas.length, documentos: partes, doIndiceAnterior: anteriores, naAgenda, novos: novos.size,
  buscasAtendidas: termos.length, achadosPelasBuscas: achadosBusca, detalhados, comProximaConsulta: linhas.filter((r) => r[8]).length, semCpf: linhas.filter((r) => !r[2]).length };
writeFileSync(SAIDA.replace(/\/+$/, "") + ".resumo.json", JSON.stringify(resumo, null, 1));
console.log(`índice: ${resumo.total} pacientes em ${partes} documentos · ${resumo.novos} novos · ${termos.length} busca(s) atendida(s) · ${detalhados} detalhados`);
