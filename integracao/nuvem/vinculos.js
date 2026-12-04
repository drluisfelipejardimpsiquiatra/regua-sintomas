#!/usr/bin/env node
/**
 * Monta a lista "código do link → paciente do V Saúde" para registros.js, a partir dos painéis do médico.
 * A rotina baixa as coleções com a ferramenta ArtifactData (action "list", out_dir) e passa as pastas aqui:
 *   - Monitor de Peso (https://claude.ai/artifact/Q52YEmjLCTgEvgeamHoB6J): data/users/me/peso/pacientes   (campos tok, tokAlt, vsId, nome, motivo, med)
 *   - Régua de Sintomas (https://claude.ai/artifact/RTURZsSw67VjjJ2u2yzN7q): data/users/me/regua/pacientes (tok, vsId ou vsaudeId)
 *   - Ficha de ECT (https://claude.ai/artifact/RXskQkGopYQ85DMHc1csPk): data/users/me/ect/pacientes (cod do link pré-ECT, vsaudeId)
 * Também aceita linhas da aba "Links" da planilha da pré-consulta (código | ID | nome | app | data) com --links arquivo.json.
 *
 * Uso: node vinculos.js saida.json <pasta1> [<pasta2> ...] [--links links.json]
 * Saída: [{ codigo, id, nome, origem, motivo?, med? }]. Pacientes sem ID do V Saúde vão para "pendentes" no stderr.
 */
const fs = require("fs"), path = require("path");
const args = process.argv.slice(2), iL = args.indexOf("--links");
const linksArq = iL >= 0 ? args.splice(iL, 2)[1] : null;
const [SAIDA, ...pastas] = args;
if (!SAIDA || !pastas.length && !linksArq) { console.error("Uso: node vinculos.js saida.json <pasta> [...] [--links links.json]"); process.exit(1); }
const out = {}, pendentes = [];
const add = (codigo, id, nome, origem, extra) => {
  codigo = String(codigo || "").trim().toUpperCase(); if (!/^[A-Z0-9]{6,16}$/.test(codigo)) return;
  if (!id) { pendentes.push({ codigo, nome, origem }); return; }
  if (!out[codigo]) out[codigo] = Object.assign({ codigo, id: String(id), nome: nome || "", origem }, extra || {});
};
const arquivos = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? arquivos(path.join(d, e.name)) : e.name.endsWith(".json") ? [path.join(d, e.name)] : []);
for (const pasta of pastas) {
  const origem = /peso/.test(pasta) ? "Monitor de Peso" : /regua/.test(pasta) ? "Régua de Sintomas" : /ect/.test(pasta) ? "Ficha de ECT" : path.basename(pasta);
  for (const f of arquivos(pasta)) {
    let p; try { p = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { continue; }
    p = p.data && !p.tok ? p.data : p;
    const id = p.vsId || p.vsaudeId, extra = {};
    if (p.motivo) extra.motivo = p.motivo;
    if (p.med) extra.med = p.med;
    [p.tok, ...(p.tokAlt || []), p.cod].filter(Boolean).forEach((t) => add(t, id, p.nome, origem, extra));
  }
}
if (linksArq) {
  const L = JSON.parse(fs.readFileSync(linksArq, "utf8"));
  (Array.isArray(L) ? L : L.values || []).slice(1).forEach((r) => add(r[0], r[1], r[2], "aba Links"));
}
fs.writeFileSync(SAIDA, JSON.stringify(Object.values(out), null, 2));
console.log(`vínculos: ${Object.keys(out).length}`);
if (pendentes.length) console.error("sem ID do V Saúde (vincular no painel): " + pendentes.map((p) => `${p.codigo} (${p.origem})`).join(", "));
