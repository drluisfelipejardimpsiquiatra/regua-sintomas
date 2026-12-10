#!/usr/bin/env node
/**
 * Ficha de Pressão e Glicemia → Arquivos do paciente no V Saúde (rotina na nuvem, parte E)
 * -----------------------------------------------------------------------------------------
 * O painel (artefato "Pressão e Glicemia", paineis/pressao-glicemia.html) guarda um documento por paciente em
 * data/users/me/vitais/pacientes. Quando a equipe toca em "Anexar relatório em PDF nos Arquivos", a aferição ganha
 * pdfPedidoEm. Esta rotina gera "Pressão e glicemia – dd-mm-aaaa.pdf" (todas as aferições, gráficos, classificação e
 * alertas) e anexa no V Saúde (FilesService/Upload: só cria arquivo). O retorno vai para data/users/me/vitais/anexos/<pid>
 * ({<aid>: {em, arquivo}}), que o painel lê para mostrar "✓ PDF anexado". É a única coleção em que a rotina escreve.
 *
 * Uso: node vitais.js <pasta pacientes> <pasta anexos> saida.json [--simular] [--hoje AAAA-MM-DD]
 *   pastas = out_dir do ArtifactData "list" (um .json por documento; aceita {id, data} ou o documento puro).
 *   saida.json: { gravar: {<pid>: {<aid>: {em, arquivo}}}, anexos: [...], alertas: [...], semVinculo: [...], erros: [...] }
 * --simular: não envia nada; grava os PDFs ao lado de saida.json. Nada de paciente vai para o log.
 */
const fs = require("fs"), path = require("path"), cp = require("child_process"), os = require("os");
const R = require(fs.existsSync(path.join(__dirname, "..", "..", "vitais-regras.js")) ? path.join(__dirname, "..", "..", "vitais-regras.js") : path.join(__dirname, "vitais-regras.js"));
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const [PAC, ANX, SAIDA] = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--hoje");
if (!PAC || !ANX || !SAIDA) { console.error("Uso: node vitais.js <pasta pacientes> <pasta anexos> saida.json [--simular]"); process.exit(1); }
const SIMULAR = args.includes("--simular");
const HOJE = opt("--hoje") || new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const BASE = "https://public-api.vsaude.com.br/api/services/app";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vitais-"));
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dBR = (s) => s ? s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4) : "—";
const arq = (s) => s.slice(8, 10) + "-" + s.slice(5, 7) + "-" + s.slice(0, 4);
const br = (v, d = 1) => v == null ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });

const lerPasta = (d) => !fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? lerPasta(path.join(d, e.name)).map((x) => x) : e.name.endsWith(".json") ? [path.join(d, e.name)] : []);
const docs = (d) => lerPasta(d).map((f) => { try { const j = JSON.parse(fs.readFileSync(f, "utf8")); const data = j && j.data && typeof j.data === "object" && !j.afer ? j.data : j; return { id: (j && j.id) || path.basename(f, ".json"), data }; } catch (e) { return null; } }).filter(Boolean);
const ANEXOS = {}; docs(ANX).forEach((d) => { ANEXOS[d.id] = d.data || {}; });
const saida = { gravar: {}, anexos: [], alertas: [], semVinculo: [], erros: [] };

function enviar(id, nome, html) {
  const h = path.join(tmp, "doc.html"), pdf = path.join(tmp, Date.now() + Math.random().toString(36).slice(2) + ".pdf");
  fs.writeFileSync(h, html);
  cp.execFileSync(process.execPath, [path.join(__dirname, "pdf.js"), h, pdf]);
  if (SIMULAR) { fs.copyFileSync(pdf, path.join(path.dirname(path.resolve(SAIDA)), nome.replace(/[\/\\]/g, "-"))); return; }
  const q = `?parent=00000000-0000-0000-0000-000000000000&ownerPatient=${id}&fileName=${encodeURIComponent(nome)}`;
  const out = cp.execFileSync("curl", ["-s", "--max-time", "90", "-X", "POST", BASE + "/FilesService/Upload" + q, "-F", `file=@${pdf};type=application/pdf`], { maxBuffer: 20 * 1024 * 1024 }).toString();
  const r = JSON.parse(out || "{}");
  if (!r.success || !r.result || !r.result.uploadedFile) throw new Error("V Saúde não confirmou o anexo: " + JSON.stringify(r).slice(0, 150));
}

const CSS = `body{font:11.5px/1.45 "Figtree",system-ui,sans-serif;color:#2B2A22;margin:0}
h1{font:600 19px Georgia,serif;margin:0 0 2px;color:#656635}h2{font:600 14px Georgia,serif;margin:16px 0 6px;color:#656635;border-bottom:1.5px solid #E2DDCB;padding-bottom:3px}
.sub{color:#5E5A4C}.leg{color:#5E5A4C;font-size:10px;margin:2px 0 0}svg text{font:9.5px sans-serif;fill:#5E5A4C}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:3px 5px;border-bottom:1px solid #E2DDCB;text-align:left;vertical-align:top}th{font-size:10px;color:#5E5A4C}
.k{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0}.k div{background:#F0ECDD;border-radius:8px;padding:6px 8px}.k b{display:block;font-size:15px}
.box{background:#F7E6DA;border:1px solid #E9C9B4;color:#83462D;border-radius:8px;padding:6px 10px;margin:6px 0}.alto{color:#83462D;font-weight:800}.novo td{background:#FCEFD9}`;
function svg(pts, refs) {
  // pts: [{t, v: [..valores]}], cores por índice
  const cores = ["#83462D", "#656635", "#38584B"], W = 720, H = 170, pl = 36, pr = 12, pt = 10, pb = 22;
  const vals = pts.flatMap((p) => p.v.filter((x) => x != null)).concat(refs); if (pts.length < 2) return "";
  const lo = Math.min(...vals) - 5, hi = Math.max(...vals) + 5, t0 = pts[0].t, sp = Math.max(pts[pts.length - 1].t - t0, 1);
  const X = (t) => pl + (t - t0) / sp * (W - pl - pr), Y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  let g = refs.map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#C3622D" stroke-dasharray="4 4"/><text x="${pl - 5}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join("");
  pts[0].v.forEach((_, k) => { const q = pts.filter((p) => p.v[k] != null);
    if (q.length > 1) g += `<path d="${q.map((p, i) => (i ? "L" : "M") + X(p.t).toFixed(1) + "," + Y(p.v[k]).toFixed(1)).join("")}" fill="none" stroke="${cores[k]}" stroke-width="2.2"/>`;
    q.forEach((p) => g += `<circle cx="${X(p.t)}" cy="${Y(p.v[k])}" r="2.6" fill="${cores[k]}"/>`); });
  g += `<text x="${pl}" y="${H - 6}">${new Date(t0).toLocaleDateString("pt-BR")}</text><text x="${W - pr}" y="${H - 6}" text-anchor="end">${new Date(pts[pts.length - 1].t).toLocaleDateString("pt-BR")}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${g}</svg>`;
}
// CPF no cabeçalho do relatório: o do cadastro no painel; se faltar, o do paciente vinculado no V Saúde (só leitura).
function cpfDe(p) {
  const fmt = (x) => { const d = String(x || "").replace(/\D/g, ""); return d.length === 11 ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4") : ""; };
  if (fmt(p.cpf)) return fmt(p.cpf);
  try { const r = JSON.parse(cp.execFileSync("curl", ["-s", "--max-time", "30", BASE + "/PatientService/Get?Id=" + encodeURIComponent(p.vsaudeId)]).toString() || "{}"); return fmt(r.result && r.result.personalIdentifier); }
  catch (e) { return ""; }
}
function relatorio(p, novos) {
  const l = Object.entries(p.afer || {}).map(([aid, a]) => Object.assign({ aid }, a)).sort((x, y) => (x.data + x.hora < y.data + y.hora ? -1 : 1));
  const ts = (a) => Date.parse(a.data + "T" + (a.hora || "12:00") + ":00");
  const u = l.filter((a) => novos.includes(a.aid)).pop() || l[l.length - 1];
  const m = R.mediaPA(u.pa), c = m && R.classePA(m.s, m.d), g = R.n(u.glic), cg = R.classeGlic(g, u.glicCtx), imc = R.imc(u.peso, p.altura);
  const al = l.filter((a) => novos.includes(a.aid)).flatMap((a) => R.alarmes(a, p).map((x) => `${dBR(a.data)}: ${x.texto}`));
  const pa = l.map((a) => [a, R.mediaPA(a.pa)]).filter((x) => x[1]), gl = l.filter((a) => R.n(a.glic) != null);
  const corpo = `<div class="k">
<div>Pressão arterial (${dBR(u.data)})<b class="${c && c.nivel >= 3 ? "alto" : ""}">${m ? `${m.s}/${m.d} mmHg` : "—"}</b>${c ? esc(c.rotulo) : ""}${m && m.fc != null ? ` · FC ${m.fc}` : ""}</div>
<div>Glicemia capilar<b class="${cg && cg.tom === "crit" ? "alto" : ""}">${g != null ? g + " mg/dL" : "—"}</b>${g != null ? esc((u.glicCtx ? R.CTX[u.glicCtx] + " · " : "") + cg.rotulo) : ""}</div>
<div>Peso e cintura<b>${u.peso ? br(R.n(u.peso)) + " kg" : "—"}</b>${imc ? "IMC " + br(imc) : ""}${u.cintura ? ` · cintura ${br(R.n(u.cintura), 0)} cm` : ""}</div></div>
<div class="sub">${(p.motivo || []).length ? "Motivo do acompanhamento: " + esc(p.motivo.map((x) => R.MOTIVO[x]).join("; ")) + ". " : ""}${p.antiHAS === "sim" ? "Usa anti-hipertensivo. " : ""}${p.hipoglic === "insulina" ? "Usa insulina. " : p.hipoglic === "oral" ? "Usa hipoglicemiante oral. " : ""}${p.meds ? "Medicações relevantes: " + esc(p.meds) + "." : ""}</div>
${al.length ? `<div class="box">${al.map(esc).join("<br>")}</div>` : ""}
${pa.length > 1 ? `<h2>Pressão arterial (média de cada aferição)</h2>${svg(pa.map(([a, x]) => ({ t: ts(a), v: [x.s, x.d] })), [140, 90])}<p class="leg"><b style="color:#83462D">━</b> sistólica · <b style="color:#656635">━</b> diastólica · tracejado 140/90 mmHg</p>` : ""}
${gl.length > 1 ? `<h2>Glicemia capilar</h2>${svg(gl.map((a) => ({ t: ts(a), v: [null, null, R.n(a.glic)] })), [70, 100, 126])}<p class="leg">tracejado: 70, 100 e 126 mg/dL</p>` : ""}
<h2>Todas as aferições</h2><table><tr><th>Data</th><th>Medidas de PA (FC)</th><th>Média</th><th>Classificação</th><th>Glicemia</th><th>Peso · cintura</th><th>Sintomas e observações</th></tr>
${l.slice().reverse().map((a) => { const mm = R.mediaPA(a.pa), cc = mm && R.classePA(mm.s, mm.d), gg = R.n(a.glic), cgg = R.classeGlic(gg, a.glicCtx);
  return `<tr class="${novos.includes(a.aid) ? "novo" : ""}"><td>${dBR(a.data)}<br>${esc(a.hora || "")}</td><td>${(a.pa || []).map((x) => `${x.s}/${x.d}${x.fc != null ? ` (${x.fc})` : ""}`).join("<br>") || "—"}</td><td><b>${mm ? mm.s + "/" + mm.d : "—"}</b></td><td class="${cc && cc.nivel >= 3 ? "alto" : ""}">${cc ? esc(cc.rotulo) : "—"}</td>
  <td class="${cgg && cgg.tom === "crit" ? "alto" : ""}">${gg != null ? `<b>${gg}</b> ${esc(a.glicCtx ? R.CTX[a.glicCtx] : "")}<br>${esc(cgg.rotulo)}` : "—"}</td><td>${a.peso ? br(R.n(a.peso)) + " kg" : "—"}${a.cintura ? " · " + br(R.n(a.cintura), 0) + " cm" : ""}</td>
  <td>${esc([(a.sint || []).map((k) => R.SINT[k]).join(", "), a.obs].filter(Boolean).join(" · ")) || "—"}${a.quem ? `<br><span class="sub">aferido por ${esc(a.quem)}</span>` : ""}</td></tr>`; }).join("")}</table>`;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<h1>Pressão arterial e glicemia capilar</h1><div class="sub">${esc(p.nome || "")}${p._cpf ? ` · CPF ${p._cpf}` : ""} · gerado em ${dBR(HOJE)} a partir da Ficha de Pressão e Glicemia · Dr. Luis Felipe Jardim</div>
${corpo}<p class="sub" style="margin-top:14px">Aferições feitas no consultório. Classificação da PA: Diretriz Brasileira de Hipertensão Arterial (2025), pela média das medidas (das duas últimas, quando há três). Glicemia: Diretriz da Sociedade Brasileira de Diabetes; glicemia capilar não é diagnóstica. Em destaque: aferições incluídas neste envio.</p></body></html>`;
  return { html, al };
}

for (const { id: pid, data: p } of docs(PAC)) {
  if (!p || !p.afer) continue;
  const feitos = ANEXOS[pid] || {};
  const novos = Object.keys(p.afer).filter((aid) => p.afer[aid] && p.afer[aid].pdfPedidoEm && !feitos[aid]);
  if (!novos.length) continue;
  if (!p.vsaudeId) { saida.semVinculo.push({ pid, aferições: novos.length }); continue; }
  try {
    const ult = novos.map((a) => p.afer[a].data).sort().pop() || HOJE;
    let nome = `Pressão e glicemia – ${arq(ult)}.pdf`;
    if (Object.values(feitos).some((x) => x && x.arquivo === nome)) nome = nome.replace(".pdf", ` (${Object.keys(feitos).length + 1}).pdf`);
    p._cpf = cpfDe(p);
    const r = relatorio(p, novos);
    enviar(p.vsaudeId, nome, r.html);
    const em = new Date().toISOString();
    saida.gravar[pid] = Object.fromEntries(novos.map((a) => [a, { em, arquivo: nome }]));
    saida.anexos.push({ pid, arquivo: nome, afericoes: novos.length, simulado: SIMULAR });
    if (r.al.length) saida.alertas.push({ paciente: p.nome, app: "Pressão e glicemia", sinais: r.al });
  } catch (e) { saida.erros.push({ pid, erro: String(e.message).slice(0, 160) }); }
}
fs.writeFileSync(SAIDA, JSON.stringify(saida, null, 2));
console.log(`anexos: ${saida.anexos.length}${SIMULAR ? " (simulados)" : ""} · sem vínculo: ${saida.semVinculo.length} · erros: ${saida.erros.length} · alertas: ${saida.alertas.length}`);
