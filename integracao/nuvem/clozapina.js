#!/usr/bin/env node
/**
 * Clozapina · relatório no V Saúde (rotina na nuvem)
 * --------------------------------------------------
 * Entrada: JSON com as abas da planilha "Clozapina · registros", lidas pelo conector do Google Sheets:
 *   { "registros": [[cabeçalho], [Recebido em, Código, Tipo, Data, Dados(JSON), Classificação, Arquivo, Status V Saúde, Conferência], ...],
 *     "pacientes": [[cabeçalho], [Código, ID V Saúde, Nome, Início, Ativo, Obs], ...] }
 * Para cada paciente com linha nova (Status V Saúde vazio):
 *   1. anexa no V Saúde (Arquivos) cada laudo novo, já baixado do Drive para --arquivos <pasta> como <idDoArquivo>.pdf|.jpg;
 *   2. gera e anexa "Clozapina – monitorização – dd-mm-aaaa.pdf": gráfico de neutrófilos e leucócitos, tabela de hemogramas,
 *      outros exames, peso, sintomas e o CALENDÁRIO dos próximos exames (o lembrete fica no prontuário);
 *   3. devolve o status de cada linha (para a coluna "Status V Saúde") e o resumo para o médico.
 * Linhas com Conferência começando por "⚠" (leitura do laudo diverge do digitado) não são anexadas até o médico decidir.
 *
 * Uso: node clozapina.js entrada.json saida.json [--arquivos dir] [--simular] [--hoje AAAA-MM-DD]
 * --simular: não envia nada; grava os PDFs ao lado de saida.json.
 */
const fs = require("fs"), path = require("path"), cp = require("child_process"), os = require("os");
const CLOZ = require(path.join(__dirname, "..", "..", "clozapina-regras.js"));

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const [ENTRADA, SAIDA] = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && ["--arquivos", "--hoje"].includes(args[i - 1])));
if (!ENTRADA || !SAIDA) { console.error("Uso: node clozapina.js entrada.json saida.json [--arquivos dir] [--simular] [--hoje AAAA-MM-DD]"); process.exit(1); }
const SIMULAR = args.includes("--simular"), DIR_ARQ = opt("--arquivos"), HOJE = opt("--hoje") || CLOZ.iso(new Date());
const BASE = "https://public-api.vsaude.com.br/api/services/app";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cloz-"));
const curl = (a) => cp.execFileSync("curl", ["-s", "--max-time", "90", ...a], { maxBuffer: 50 * 1024 * 1024 }).toString();
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const brArq = (s) => s.slice(8, 10) + "-" + s.slice(5, 7) + "-" + s.slice(0, 4);

const ent = JSON.parse(fs.readFileSync(ENTRADA, "utf8"));
const isoDe = (v) => { const s = String(v || ""); const m = s.match(/^(\d{4}-\d{2}-\d{2})/) || s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); return !m ? null : m[1].length === 10 ? m[1] : `${m[3]}-${m[2]}-${m[1]}`; };
const regs = (ent.registros || []).slice(1).map((r, i) => ({ linha: i + 2, recebido: r[0], codigo: String(r[1] || "").trim().toUpperCase(), tipo: r[2], data: isoDe(r[3]),
  dados: (() => { try { return JSON.parse(r[4] || "{}"); } catch (e) { return {}; } })(), classe: String(r[5] || ""), arquivo: String(r[6] || ""), status: String(r[7] || ""), conf: String(r[8] || "") }))
  .filter((r) => r.codigo && r.data);
const pacientes = (ent.pacientes || []).slice(1).filter((r) => r[0]).map((r) => ({ codigo: String(r[0]).trim().toUpperCase(), id: String(r[1] || "").trim(), nome: String(r[2] || ""), inicio: isoDe(r[3]), ativo: !/^n/i.test(String(r[4] || "sim")), cadastro: CLOZ.dataCadastro(r[5]) || isoDe(r[3]) }));
const saida = { status: {}, anexos: [], alertas: [], atrasados: [], semCadastro: [] };

function enviar(id, nome, arquivo, mime) {
  saida.anexos.push({ paciente: id, nome, simulado: SIMULAR });
  if (SIMULAR) { fs.copyFileSync(arquivo, path.join(path.dirname(path.resolve(SAIDA)), nome.replace(/[\/\\]/g, "-"))); return; }
  const q = `?parent=00000000-0000-0000-0000-000000000000&ownerPatient=${id}&fileName=${encodeURIComponent(nome)}`;
  const r = JSON.parse(curl(["-X", "POST", BASE + "/FilesService/Upload" + q, "-F", `file=@${arquivo};type=${mime}`]) || "{}");
  if (!r.success || !r.result || !r.result.uploadedFile) throw new Error("V Saúde não confirmou o anexo: " + JSON.stringify(r).slice(0, 150));
}

/* ---------- relatório ---------- */
function svgHemo(h) {
  if (!h.length) return "<p class='sub'>Sem hemogramas enviados pelo app.</p>";
  const W = 720, Hh = 260, pl = 50, pr = 14, pt = 12, pb = 28;
  const vals = h.flatMap((x) => [x.neutro, x.leuco].filter((v) => v != null));
  const hi = Math.max(6000, Math.ceil(Math.max(...vals) / 1000) * 1000);
  const t0 = Date.parse(h[0].data), span = Math.max(Date.parse(h[h.length - 1].data) - t0, 1);
  const x = (d) => h.length === 1 ? pl + (W - pl - pr) / 2 : pl + (Date.parse(d) - t0) / span * (W - pl - pr), y = (v) => pt + (1 - v / hi) * (Hh - pt - pb);
  let g = `<rect x="${pl}" y="${y(1500)}" width="${W - pl - pr}" height="${y(0) - y(1500)}" fill="#F7E6DA"/><rect x="${pl}" y="${y(2000)}" width="${W - pl - pr}" height="${y(1500) - y(2000)}" fill="#FBEFD9"/>`;
  g += `<line x1="${pl}" x2="${W - pr}" y1="${y(3500)}" y2="${y(3500)}" stroke="#88764F" stroke-dasharray="4 4"/><text x="${W - pr}" y="${y(3500) - 4}" text-anchor="end">leucócitos 3.500</text>`;
  for (let v = 0; v <= hi; v += hi > 10000 ? 2000 : 1000) g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="#E2DDCB" stroke-width=".6"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${v.toLocaleString("pt-BR")}</text>`;
  const serie = (k, cor, w) => { const p = h.filter((r) => r[k] != null); if (p.length > 1) g += `<path d="${p.map((r, i) => (i ? "L" : "M") + x(r.data).toFixed(1) + "," + y(r[k]).toFixed(1)).join("")}" fill="none" stroke="${cor}" stroke-width="${w}"/>`; return p; };
  serie("leuco", "#88764F", 1.8);
  serie("neutro", "#656635", 2.6).forEach((r) => g += `<circle cx="${x(r.data)}" cy="${y(r.neutro)}" r="3.6" fill="${r.nivel === "suspender" ? "#C3622D" : r.nivel === "vigilancia" ? "#E89925" : r.nivel === "atencao" ? "#E89925" : "#656635"}"/>`);
  const n = Math.min(h.length, 8);
  [...new Set(Array.from({ length: n }, (_, i) => h[Math.round(i * (h.length - 1) / Math.max(n - 1, 1))]))].forEach((r) => g += `<text x="${x(r.data)}" y="${Hh - 8}" text-anchor="middle">${r.data.slice(8, 10)}/${r.data.slice(5, 7)}/${r.data.slice(2, 4)}</text>`);
  return `<svg viewBox="0 0 ${W} ${Hh}" width="100%">${g}</svg><p class="leg"><b style="color:#656635">━</b> neutrófilos &nbsp; <b style="color:#88764F">━</b> leucócitos &nbsp; faixa âmbar: vigilância (1.500–2.000) · faixa rosada: suspender (&lt; 1.500)</p>`;
}
function svgPeso(p) {
  if (p.length < 2) return "";
  const W = 720, Hh = 150, pl = 40, pr = 14, pt = 10, pb = 24, vs = p.map((r) => r.peso);
  const lo = Math.floor(Math.min(...vs) - 1), hi = Math.ceil(Math.max(...vs) + 1), t0 = Date.parse(p[0].data), span = Math.max(Date.parse(p[p.length - 1].data) - t0, 1);
  const x = (d) => pl + (Date.parse(d) - t0) / span * (W - pl - pr), y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (Hh - pt - pb);
  let g = "";
  for (let v = lo; v <= hi; v += Math.max(1, Math.round((hi - lo) / 4))) g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="#E2DDCB" stroke-width=".6"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  g += `<path d="${p.map((r, i) => (i ? "L" : "M") + x(r.data).toFixed(1) + "," + y(r.peso).toFixed(1)).join("")}" fill="none" stroke="#656635" stroke-width="2.4"/>`;
  g += `<text x="${pl}" y="${Hh - 6}">${CLOZ.brData(p[0].data)}</text><text x="${W - pr}" y="${Hh - 6}" text-anchor="end">${CLOZ.brData(p[p.length - 1].data)}</text>`;
  return `<svg viewBox="0 0 ${W} ${Hh}" width="100%">${g}</svg>`;
}
function relatorio(pac, meus) {
  const h = meus.filter((r) => r.tipo === "hemograma").map((r) => ({ data: r.data, ...r.dados, nivel: r.classe, conf: r.conf })).sort((a, b) => a.data < b.data ? -1 : 1);
  const ex = meus.filter((r) => r.tipo === "exame").sort((a, b) => a.data < b.data ? -1 : 1);
  const rg = meus.filter((r) => r.tipo === "registro").sort((a, b) => a.data < b.data ? -1 : 1);
  const ult = h[h.length - 1];
  const prox = CLOZ.proximoHemograma(pac.inicio, ult ? { data: ult.data, nivel: ult.nivel } : null, HOJE, pac.cadastro);
  const feitos = {}; ex.forEach((r) => (feitos[r.dados.exame] = feitos[r.dados.exame] || []).push(r.data));
  const agenda = CLOZ.agendaExames(pac.inicio, feitos, HOJE);
  const sem = pac.inicio ? Math.floor(CLOZ.difDias(pac.inicio, HOJE) / 7) + 1 : null;
  const peso = rg.filter((r) => r.dados.peso).map((r) => ({ data: r.data, peso: r.dados.peso, cintura: r.dados.cintura }));
  const sint60 = rg.filter((r) => CLOZ.difDias(r.data, HOJE) <= 60).reverse();
  const nivelTxt = (n) => (CLOZ.NIVEL[n] || { rotulo: n }).rotulo;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
body{font:11.5px/1.45 "Figtree",system-ui,sans-serif;color:#2B2A22;margin:0}
h1{font:600 19px Georgia,serif;margin:0 0 2px;color:#656635}h2{font:600 14px Georgia,serif;margin:16px 0 6px;color:#656635;border-bottom:1.5px solid #E2DDCB;padding-bottom:3px}
.sub{color:#5E5A4C}.leg{color:#5E5A4C;font-size:10px;margin:2px 0 0}svg text{font:9.5px sans-serif;fill:#5E5A4C}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:3px 5px;border-bottom:1px solid #E2DDCB;text-align:left}th{font-size:10px;color:#5E5A4C}
.k{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:8px 0}.k div{background:#F0ECDD;border-radius:8px;padding:6px 8px}.k b{display:block;font-size:14px}
.n-suspender{color:#83462D;font-weight:800}.n-vigilancia,.n-atencao{color:#8A5A00;font-weight:800}.atr{color:#83462D;font-weight:800}
.box{background:#F7E6DA;border:1px solid #E9C9B4;color:#83462D;border-radius:8px;padding:6px 10px;margin:6px 0}
</style></head><body>
<h1>Clozapina · monitorização</h1>
<div class="sub">${esc(pac.nome)} · gerado em ${CLOZ.brData(HOJE)} a partir do app “Minha clozapina” · Dr. Luis Felipe Jardim</div>
<div class="k">
 <div>Início da clozapina<b>${pac.inicio ? CLOZ.brData(pac.inicio) : "não informado"}</b></div>
 <div>Semana de tratamento<b>${sem != null ? sem : "—"}</b></div>
 <div>Último hemograma<b class="n-${ult ? ult.nivel : ""}">${ult ? CLOZ.brData(ult.data) + " · " + nivelTxt(ult.nivel) : "—"}</b></div>
 <div>Próximo hemograma<b class="${prox.atrasoDias ? "atr" : ""}">${CLOZ.brData(prox.data)}${prox.atrasoDias ? " (atrasado " + prox.atrasoDias + "d)" : ""}</b></div>
</div>
<div class="sub">Ritmo: ${esc(prox.motivo)}. Limiares (bula brasileira): normal leucócitos ≥ 3.500 e neutrófilos ≥ 2.000; vigilância 3.000–3.500 / 1.500–2.000 (2×/semana); suspender &lt; 3.000 / &lt; 1.500, eosinófilos &gt; 3.000 ou plaquetas &lt; 50.000.</div>
<h2>Neutrófilos e leucócitos</h2>${svgHemo(h)}
${h.length ? `<table><tr><th>Coleta</th><th>Leucócitos</th><th>Neutrófilos</th><th>Eosinófilos</th><th>Plaquetas</th><th>Situação</th><th>Leitura</th></tr>${h.slice().reverse().map((r) => `<tr><td>${CLOZ.brData(r.data)}</td><td>${CLOZ.mil(r.leuco)}</td><td>${CLOZ.mil(r.neutro)}</td><td>${CLOZ.mil(r.eosino)}</td><td>${CLOZ.mil(r.plaq)}</td><td class="n-${r.nivel}">${nivelTxt(r.nivel)}</td><td>${{ pdf: "PDF", foto: "foto" }[r.leitura] || "digitado"}${r.antigo ? " · enviado depois" : ""}${r.conf ? " · " + esc(r.conf) : ""}</td></tr>`).join("")}</table>` : ""}
<h2>Calendário: próximos exames</h2>
<table><tr><th>Exame</th><th>Motivo</th><th>Previsto</th><th>Último</th></tr>
<tr><td><b>Hemograma completo</b></td><td>${esc(prox.motivo)}</td><td class="${prox.atrasoDias ? "atr" : ""}">${CLOZ.brData(prox.data)}${prox.atrasoDias ? " · atrasado" : ""}</td><td>${ult ? CLOZ.brData(ult.data) : "—"}</td></tr>
${agenda.map((a) => `<tr><td>${esc(a.nome)}</td><td>${esc(a.por)}</td><td class="${a.atrasoDias ? "atr" : ""}">${CLOZ.brData(a.data)}${a.atrasoDias ? " · pendente" : ""}</td><td>${a.ultimo ? CLOZ.brData(a.ultimo) : "—"}</td></tr>`).join("")}</table>
${!pac.inicio ? `<div class="box">Início da clozapina não informado: preencher na aba Pacientes para o calendário completo.</div>` : ""}
<h2>Outros exames enviados</h2>
${ex.length ? `<table><tr><th>Coleta</th><th>Exame</th><th>Resultado informado</th></tr>${ex.slice().reverse().map((r) => `<tr><td>${CLOZ.brData(r.data)}</td><td>${esc((CLOZ.exame(r.dados.exame) || {}).nome || r.dados.exame)}</td><td>${esc(r.dados.texto || "ver laudo anexo")}</td></tr>`).join("")}</table>` : "<p class='sub'>Nenhum.</p>"}
<h2>Peso e cintura</h2>${svgPeso(peso)}
${peso.length ? `<p>${peso.length > 1 ? `Variação desde ${CLOZ.brData(peso[0].data)}: <b>${(peso[peso.length - 1].peso - peso[0].peso > 0 ? "+" : "") + (peso[peso.length - 1].peso - peso[0].peso).toFixed(1).replace(".", ",")} kg</b> (${((peso[peso.length - 1].peso / peso[0].peso - 1) * 100).toFixed(1).replace(".", ",")}%). ` : ""}Último: ${String(peso[peso.length - 1].peso).replace(".", ",")} kg${peso[peso.length - 1].cintura ? ", cintura " + peso[peso.length - 1].cintura + " cm" : ""} em ${CLOZ.brData(peso[peso.length - 1].data)}.</p>` : "<p class='sub'>Sem registros de peso.</p>"}
<h2>Sintomas e registros (últimos 60 dias)</h2>
${sint60.length ? `<table><tr><th>Data</th><th>Sintomas</th><th>Evacuações/7d</th><th>Adesão</th><th>Fumo</th><th>PA · FC · T</th><th>Obs.</th></tr>${sint60.map((r) => { const d = r.dados; return `<tr><td>${CLOZ.brData(r.data)}</td><td class="${r.classe === "ps" ? "n-suspender" : r.classe === "hoje" ? "n-vigilancia" : ""}">${(d.sintomas || []).map((s) => esc((CLOZ.sintoma(s) || {}).nome || s)).join("; ") || "nenhum"}</td><td>${esc(d.evac || "—")}</td><td>${esc({ sim: "ok", "1": "esqueceu 1 dia", "2+": "≥ 2 dias sem tomar" }[d.adesao] || "—")}</td><td>${esc({ nao: "não fuma", igual: "igual", mudou: "MUDOU" }[d.fumo] || "—")}</td><td>${esc([d.pa, d.fc, d.temp].map((v) => v || "—").join(" · "))}</td><td>${esc(d.obs || "")}</td></tr>`; }).join("")}</table>` : "<p class='sub'>Sem registros.</p>"}
<p class="sub" style="margin-top:14px">Valores informados pelo paciente no app (lidos do PDF ou digitados) e conferidos com o laudo anexo pela rotina. Os laudos originais estão nos Arquivos deste prontuário.</p>
</body></html>`;
  return { html, prox, agenda, ult };
}

/* ---------- processamento ---------- */
const porCodigo = {}; regs.forEach((r) => (porCodigo[r.codigo] = porCodigo[r.codigo] || []).push(r));
for (const codigo of Object.keys(porCodigo)) {
  const meus = porCodigo[codigo], novos = meus.filter((r) => !r.status.startsWith("✅") && !r.status.startsWith("⛔"));
  const pac = pacientes.find((p) => p.codigo === codigo);
  if (!pac || !pac.id) { if (novos.length) saida.semCadastro.push(codigo); novos.forEach((r) => saida.status[r.linha] = "⚠ código sem paciente na aba Pacientes"); continue; }
  if (!novos.length) continue;
  const prontos = novos.filter((r) => !r.conf.startsWith("⚠"));
  novos.filter((r) => r.conf.startsWith("⚠")).forEach((r) => saida.status[r.linha] = "⚠ aguardando decisão do médico (leitura diverge)");
  if (!prontos.length) continue;
  try {
    for (const r of prontos) {
      if (!r.arquivo) continue;
      const ext = r.arquivo && DIR_ARQ ? [".pdf", ".jpg"].find((e) => fs.existsSync(path.join(DIR_ARQ, r.arquivo + e))) : null;
      if (!ext) { saida.status[r.linha] = "⚠ laudo não baixado do Drive (" + r.arquivo + ")"; continue; }
      const rotulo = r.tipo === "hemograma" ? "hemograma" : ((CLOZ.exame(r.dados.exame) || {}).nome || "exame").split(" ")[0].toLowerCase();
      enviar(pac.id, `Clozapina – ${rotulo} – ${brArq(r.data)}${ext}`, path.join(DIR_ARQ, r.arquivo + ext), ext === ".pdf" ? "application/pdf" : "image/jpeg");
    }
    const completos = prontos.filter((r) => !saida.status[r.linha]);
    if (!completos.length) continue; // nenhum envio novo completo: não repete o relatório
    const rel = relatorio(pac, meus);
    const h = path.join(tmp, codigo + ".html"), pdf = path.join(tmp, codigo + ".pdf");
    fs.writeFileSync(h, rel.html);
    cp.execFileSync(process.execPath, [path.join(__dirname, "pdf.js"), h, pdf]);
    enviar(pac.id, `Clozapina – monitorização – ${brArq(HOJE)}.pdf`, pdf, "application/pdf");
    completos.forEach((r) => { saida.status[r.linha] = `✅ anexado ${CLOZ.brData(HOJE)}${SIMULAR ? " (simulado)" : ""}`; });
    completos.filter((r) => ["suspender", "vigilancia", "atencao", "ps", "hoje"].includes(r.classe) && !r.dados.antigo)
      .forEach((r) => saida.alertas.push({ paciente: pac.nome, data: r.data, tipo: r.tipo, classe: r.classe, dados: r.dados }));
  } catch (e) {
    prontos.forEach((r) => saida.status[r.linha] = "⚠ " + String(e.message).slice(0, 120));
  }
}
// lembretes de todos os pacientes ativos (inclusive sem envio novo)
for (const pac of pacientes.filter((p) => p.ativo)) {
  const meus = porCodigo[pac.codigo] || [];
  const h = meus.filter((r) => r.tipo === "hemograma").sort((a, b) => a.data < b.data ? -1 : 1), u = h[h.length - 1];
  const prox = CLOZ.proximoHemograma(pac.inicio, u ? { data: u.data, nivel: u.classe } : null, HOJE, pac.cadastro);
  if (prox.atrasoDias > 0) saida.atrasados.push({ paciente: pac.nome, previsto: prox.data, atrasoDias: prox.atrasoDias, ritmo: prox.motivo, ultimo: u ? u.data : null });
}
fs.writeFileSync(SAIDA, JSON.stringify(saida, null, 2));
console.log(`registros: ${regs.length} · status novos: ${Object.keys(saida.status).length} · anexos: ${saida.anexos.length}${SIMULAR ? " (simulados)" : ""} · alertas: ${saida.alertas.length} · hemogramas atrasados: ${saida.atrasados.length}`);
