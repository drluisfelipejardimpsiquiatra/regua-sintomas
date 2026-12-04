#!/usr/bin/env node
/**
 * Respostas dos apps com link pessoal → prontuário do V Saúde (rotina na nuvem)
 * ------------------------------------------------------------------------------
 * Planilha "Regua de sintomas . registro (respostas)" (formulário único dos apps com código pessoal):
 *   A carimbo · B código · C respostas ("v1;e=...;...") · D Status V Saúde (escrito por esta rotina).
 *
 * O que vai para os Arquivos do paciente (o V Saúde não tem API de prontuário; o PDF anexado é o registro):
 *   - Meu peso (e=peso)       → "Meu peso – dd-mm-aaaa.pdf" a cada envio novo, com toda a evolução;
 *   - Mapa da pressão (e=pa)  → "Mapa da pressão (MRPA) – dd-mm-aaaa.pdf" quando o mapa fecha
 *                               (5 dias com manhã e noite, ou 8 dias desde o início, ou 2 dias sem envio);
 *                               enquanto isso o status fica "⏳" e os sinais de alarme saem já em `alertas`;
 *   - Régua de sintomas, ansiedade, pânico, TOC (sem e= ou e=ansiedade|panico|toc) → "<escala> – dd-mm-aaaa.pdf";
 *   - Diário do sono (e=sono) → "Diário do sono – dd-mm-aaaa.pdf" a cada 7 noites (ou 7 dias da 1ª pendente).
 *   - Avaliação pré-ECT (e=prect) → "Avaliação pré-ECT – sessão N – dd-mm-aaaa.pdf" a cada resposta (código ligado na Ficha de ECT);
 * Rumo Livre (e=dq*) fica com o painel próprio: esta rotina não mexe nessas linhas.
 *
 * Uso: node registros.js entrada.json saida.json [--simular] [--hoje AAAA-MM-DD] [--prefixo=TESTE – ]
 *   entrada.json: { "linhas": [[carimbo, código, respostas, status], ...] (linha 1 = cabeçalho),
 *                   "vinculos": [{ "codigo", "id" (V Saúde), "nome", "origem", "motivo"?, "med"? }, ...] }  (ver vinculos.js)
 *   saida.json  : { "status": { "<nº da linha>": "texto" }, "anexos": [...], "alertas": [...], "semVinculo": [...] }
 * --simular: não envia nada; grava os PDFs ao lado de saida.json.
 */
const fs = require("fs"), path = require("path"), cp = require("child_process"), os = require("os");
const ESC = (() => { const ctx = {}; require("vm").runInNewContext(fs.readFileSync(path.join(__dirname, "..", "..", "escalas.js"), "utf8") + ";this.E={ESCALAS,itemCfg,totalEsc};", ctx); return ctx.E; })();

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const [ENTRADA, SAIDA] = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--hoje");
if (!ENTRADA || !SAIDA) { console.error("Uso: node registros.js entrada.json saida.json [--simular] [--hoje AAAA-MM-DD]"); process.exit(1); }
const SIMULAR = args.includes("--simular");
const PREFIXO = (args.find((f) => f.startsWith("--prefixo=")) || "").slice(10);
const isoLocal = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
const HOJE = opt("--hoje") || isoLocal(new Date());
const BASE = "https://public-api.vsaude.com.br/api/services/app";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "regs-"));
const curl = (a) => cp.execFileSync("curl", ["-s", "--max-time", "90", ...a], { maxBuffer: 50 * 1024 * 1024 }).toString();
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const br = (n, d = 1) => n == null || isNaN(n) ? "—" : Number(n).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const dBR = (s) => s ? s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4) : "—";
const dCur = (s) => s ? s.slice(8, 10) + "/" + s.slice(5, 7) : "—";
const arq = (s) => s.slice(8, 10) + "-" + s.slice(5, 7) + "-" + s.slice(0, 4);
const difDias = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
const media = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const dec = (s) => { try { return s ? decodeURIComponent(s) : ""; } catch (e) { return s || ""; } };

/* ---------- entrada ---------- */
const ent = JSON.parse(fs.readFileSync(ENTRADA, "utf8"));
const carimbo = (v) => { const m = String(v || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/); return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null; };
const regs = (ent.linhas || []).slice(1).map((l, i) => {
  const txt = String((l || [])[2] || ""), kv = {};
  if (txt.startsWith("v1;")) txt.split(";").slice(1).forEach((x) => { const j = x.indexOf("="); if (j > 0) kv[x.slice(0, j)] = x.slice(j + 1); });
  return { linha: i + 2, recebido: carimbo((l || [])[0]), codigo: String((l || [])[1] || "").trim().toUpperCase(), kv, status: String((l || [])[3] || ""), txt };
}).filter((r) => r.codigo && r.txt.startsWith("v1;"));
const VINC = {}; (ent.vinculos || []).forEach((v) => { if (v && v.codigo && v.id) VINC[String(v.codigo).trim().toUpperCase()] = v; });
const tipoDe = (r) => { const e = r.kv.e; if (e === "peso" || e === "pa" || e === "sono") return e; if (e === "prect") return "prect"; if (!e || ["ansiedade", "panico", "toc"].includes(e)) return "escala"; return null; };
const saida = { status: {}, anexos: [], alertas: [], semVinculo: [] };
const feito = (r) => r.status.startsWith("✅") || r.status.startsWith("⛔");

function enviar(id, nome, html) {
  nome = PREFIXO + nome;
  const h = path.join(tmp, "doc.html"), pdf = path.join(tmp, Date.now() + Math.random().toString(36).slice(2) + ".pdf");
  fs.writeFileSync(h, html);
  cp.execFileSync(process.execPath, [path.join(__dirname, "pdf.js"), h, pdf]);
  saida.anexos.push({ paciente: id, nome, simulado: SIMULAR });
  if (SIMULAR) { fs.copyFileSync(pdf, path.join(path.dirname(path.resolve(SAIDA)), nome.replace(/[\/\\]/g, "-"))); return; }
  const q = `?parent=00000000-0000-0000-0000-000000000000&ownerPatient=${id}&fileName=${encodeURIComponent(nome)}`;
  const r = JSON.parse(curl(["-X", "POST", BASE + "/FilesService/Upload" + q, "-F", `file=@${pdf};type=application/pdf`]) || "{}");
  if (!r.success || !r.result || !r.result.uploadedFile) throw new Error("V Saúde não confirmou o anexo: " + JSON.stringify(r).slice(0, 150));
}

/* ---------- moldura do PDF ---------- */
const CSS = `body{font:11.5px/1.45 "Figtree",system-ui,sans-serif;color:#2B2A22;margin:0}
h1{font:600 19px Georgia,serif;margin:0 0 2px;color:#656635}h2{font:600 14px Georgia,serif;margin:16px 0 6px;color:#656635;border-bottom:1.5px solid #E2DDCB;padding-bottom:3px}
.sub{color:#5E5A4C}.leg{color:#5E5A4C;font-size:10px;margin:2px 0 0}svg text{font:9.5px sans-serif;fill:#5E5A4C}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:3px 5px;border-bottom:1px solid #E2DDCB;text-align:left;vertical-align:top}th{font-size:10px;color:#5E5A4C}
.k{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:8px 0}.k div{background:#F0ECDD;border-radius:8px;padding:6px 8px}.k b{display:block;font-size:14px}
.box{background:#F7E6DA;border:1px solid #E9C9B4;color:#83462D;border-radius:8px;padding:6px 10px;margin:6px 0}.obs{color:#5E5A4C;font-style:italic}
.alto{color:#83462D;font-weight:800}.ok{color:#38584B;font-weight:700}`;
const doc = (titulo, v, corpo, rodape) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<h1>${esc(titulo)}</h1><div class="sub">${esc(v.nome || "")} · gerado em ${dBR(HOJE)} a partir do app do paciente · Dr. Luis Felipe Jardim</div>
${corpo}<p class="sub" style="margin-top:14px">${rodape}</p></body></html>`;
function linhaSvg(pts, { W = 720, H = 170, ref = [], series, porSessao = false }) {
  // pts: [{d, ...}] ordenados; series: [{k, cor, larg}]
  const vals = pts.flatMap((p) => series.map((s) => p[s.k]).filter((v) => v != null)).concat(ref.map((r) => r.v));
  if (pts.length < 2 || !vals.length) return "";
  const pl = 40, pr = 14, pt = 10, pb = 24, lo = Math.floor(Math.min(...vals) - 2), hi = Math.ceil(Math.max(...vals) + 2);
  const t0 = Date.parse(pts[0].d), span = Math.max(Date.parse(pts[pts.length - 1].d) - t0, 1);
  const x = (p, i) => porSessao || pts.every((q) => q.d === pts[0].d) ? pl + i / (pts.length - 1) * (W - pl - pr) : pl + (Date.parse(p.d) - t0) / span * (W - pl - pr), y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const passo = Math.max(1, Math.round((hi - lo) / 5));
  let g = "";
  for (let v = lo; v <= hi; v += passo) g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="#E2DDCB" stroke-width=".6"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  ref.forEach((r) => g += `<line x1="${pl}" x2="${W - pr}" y1="${y(r.v)}" y2="${y(r.v)}" stroke="#C3622D" stroke-dasharray="4 4"/><text x="${W - pr}" y="${y(r.v) - 3}" text-anchor="end" style="fill:#83462D">${esc(r.rot)}</text>`);
  series.forEach((s) => { const q = pts.map((p, i) => [p, i]).filter(([p]) => p[s.k] != null);
    if (q.length > 1) g += `<path d="${q.map(([p, i], j) => (j ? "L" : "M") + x(p, i).toFixed(1) + "," + y(p[s.k]).toFixed(1)).join("")}" fill="none" stroke="${s.cor}" stroke-width="${s.larg || 2.2}"/>`;
    q.forEach(([p, i]) => g += `<circle cx="${x(p, i)}" cy="${y(p[s.k])}" r="2.6" fill="${s.cor}"/>`); });
  g += `<text x="${pl}" y="${H - 6}">${dCur(pts[0].d)}</text><text x="${W - pr}" y="${H - 6}" text-anchor="end">${dCur(pts[pts.length - 1].d)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${g}</svg>`;
}

/* ================= MEU PESO ================= */
const EF = { nenhum: "nenhum", nau: "enjoo", vom: "vômito", con: "intestino preso", dia: "diarreia", azi: "azia/refluxo", dab: "dor na barriga", cans: "cansaço/fraqueza", ton: "tontura", cab: "queda de cabelo", hum: "tristeza/ansiedade", out: "outro" };
const AD = { s: "em dia", p: "esqueceu dose", n: "não usou", x: "sem medicação" };
const AP = { 1: "bem menor", 2: "um pouco menor", 3: "igual", 4: "MAIOR" };
const AF = { 0: "nenhum dia", 1: "1–2 dias", 2: "3–4 dias", 3: "5+ dias" };
const SONO = { 1: "bom", 2: "regular", 3: "ruim" };
const AL = { 1: "organizada", 2: "mais ou menos", 3: "desorganizada" };
const COMP = { 0: "nenhum", 1: "1–2 episódios", 2: "3+ episódios" };
const PES = { nada: "nada em especial", doce: "doces", beb: "refrigerante/suco", alc: "álcool", fora: "lanches/delivery", noite: "beliscar à noite", emo: "comer emocional", rem: "acha que um remédio aumentou a fome" };
const FX = { 1: "pouco", 2: "moderado", 3: "muito" };
const MOTIVO = { obes: "tratamento da obesidade", pos: "após suspender a caneta", psi: "ganho de peso por psicofármaco", out: "outro acompanhamento" };
const n = (v, a, b) => { const x = Number(v); return v != null && v !== "" && isFinite(x) && x >= a && x <= b ? x : null; };
function lerPeso(r) {
  const k = r.kv, d = /^\d{4}-\d\d-\d\d$/.test(k.d || "") ? k.d : r.recebido, kg = n(k.kg, 30, 350);
  if (!d || kg == null) return null;
  return { linha: r.linha, d, kg, cin: n(k.cin, 40, 250), alt: n(k.alt, 120, 230), gc: n(k.gc, 3, 75), mm: n(k.mm, 10, 120), gv: n(k.gv, 1, 60), ag: n(k.ag, 20, 80), tmb: n(k.tmb, 600, 5000),
    trat: k.trat || (k.ad === "x" ? "sem" : k.ad || k.ef ? "med" : null), ad: k.ad, ap: k.ap, af: k.af, sono: k.sono, al: k.al, comp: k.comp,
    pes: (k.pes || "").split(",").filter((x) => PES[x]), ef: (k.ef || "").split(",").filter((x) => EF[x]), fx: k.fx, obs: dec(k.obs).slice(0, 400), ts: +k.ts || 0 };
}
function relPeso(v, todos) {
  // um registro por data (o mais recente vale)
  const porD = {}; todos.forEach((r) => { if (!porD[r.d] || r.ts >= porD[r.d].ts) porD[r.d] = r; });
  const rr = Object.values(porD).sort((a, b) => a.d < b.d ? -1 : 1), ini = rr[0], ult = rr[rr.length - 1];
  const dif = ult.kg - ini.kg, pct = dif / ini.kg * 100, alt = [...rr].reverse().find((r) => r.alt)?.alt;
  const jan = rr.filter((r) => difDias(r.d, ult.d) <= 42); let ritmo = null;
  if (jan.length >= 2) { const xs = jan.map((r) => difDias(jan[0].d, r.d) / 7), ys = jan.map((r) => r.kg), mx = media(xs), my = media(ys), den = xs.reduce((s, x) => s + (x - mx) ** 2, 0); if (den > 0) ritmo = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / den; }
  const trat = ult.trat || v.trat;
  const sinais = [];
  if (rr.length > 1 && pct >= 7) sinais.push(`<b>Ganho de ${br(pct)}% desde ${dBR(ini.d)}</b> (≥ 7%: clinicamente significativo; rever psicofármacos de maior risco metabólico, metformina, abordagem nutricional).`);
  else if (rr.length > 1 && pct >= 5) sinais.push(`Ganho de ${br(pct)}% desde ${dBR(ini.d)}.`);
  if (ritmo != null && ritmo / ult.kg * 100 < -1.5 && jan.length >= 3) sinais.push(`Perda rápida: ${br(ritmo, 2)} kg/semana nas últimas semanas (conferir proteína, hidratação e massa magra).`);
  const ultComp = rr.slice(-4).filter((r) => r.comp === "2"); if (ultComp.length) sinais.push(`Episódios de comer sem controle 3+ vezes na semana em ${ultComp.map((r) => dCur(r.d)).join(", ")}: investigar compulsão alimentar.`);
  const rem = rr.slice(-4).filter((r) => r.pes.includes("rem")); if (rem.length) sinais.push(`Paciente acha que um remédio aumentou a fome (${rem.map((r) => dCur(r.d)).join(", ")}).`);
  rr.slice(-4).filter((r) => r.ef.includes("dab") || (r.ef.includes("vom") && r.fx === "3") || r.fx === "3").forEach((r) => sinais.push(`Efeito importante em ${dCur(r.d)}: ${r.ef.filter((x) => x !== "nenhum").map((x) => EF[x]).join(", ")}${r.fx ? " (" + FX[r.fx] + ")" : ""}.`));
  const habito = (r) => [r.af != null && "atividade " + AF[r.af], r.sono && "sono " + SONO[r.sono], r.al && "alimentação " + AL[r.al], r.comp != null && r.comp !== undefined && "compulsão: " + COMP[r.comp], r.pes.length && r.pes.map((x) => PES[x]).join(", ")].filter(Boolean).join(" · ");
  const med = (r) => r.trat === "sem" ? "sem medicação" : [r.ad && AD[r.ad], r.ef.length && "efeitos: " + r.ef.map((x) => EF[x]).join(", ") + (r.fx ? " (" + FX[r.fx] + ")" : "")].filter(Boolean).join(" · ");
  const bio = rr.filter((r) => r.gc != null || r.mm != null || r.gv != null);
  const corpo = `<div class="k">
 <div>Peso atual<b>${br(ult.kg)} kg</b>${dBR(ult.d)}</div>
 <div>Variação<b class="${dif > 0 ? "alto" : "ok"}">${rr.length > 1 ? (dif > 0 ? "+" : "") + br(dif) + " kg (" + (pct > 0 ? "+" : "") + br(pct) + "%)" : "—"}</b>desde ${dBR(ini.d)} (${br(ini.kg)} kg)</div>
 <div>Ritmo (até 6 sem.)<b>${ritmo != null ? (ritmo > 0 ? "+" : "") + br(ritmo, 2) + " kg/sem" : "—"}</b>${jan.length} registro(s)</div>
 <div>IMC · cintura<b>${alt ? br(ult.kg / Math.pow(alt / 100, 2)) : "—"} · ${ult.cin ? br(ult.cin, 0) + " cm" : "—"}</b>${alt ? "altura " + alt + " cm" : "altura não informada"}</div>
</div>
<div class="sub">Acompanhamento: ${trat === "sem" ? "<b>sem medicação emagrecedora</b>" : trat === "med" ? "<b>com medicação para o peso</b>" : "não informado"}${v.motivo ? " · motivo: " + esc(MOTIVO[v.motivo] || v.motivo) : ""}${v.med ? " · " + esc(v.med) : ""}.</div>
${sinais.length ? `<div class="box">${sinais.join("<br>")}</div>` : ""}
<h2>Evolução do peso</h2>${linhaSvg(rr, { series: [{ k: "kg", cor: "#656635", larg: 2.6 }], ref: rr.length > 1 ? [{ v: ini.kg * 1.07, rot: "+7%" }] : [] })}
<h2>Registros</h2><table><tr><th>Data</th><th>Peso</th><th>Δ</th><th>Cintura</th><th>Fome</th><th>Medicação / efeitos</th><th>Hábitos</th></tr>
${rr.slice().reverse().map((r) => { const i = rr.indexOf(r), dd = i ? r.kg - rr[i - 1].kg : null;
    return `<tr><td>${dBR(r.d)}</td><td><b>${br(r.kg)}</b></td><td class="${dd > 0 ? "alto" : ""}">${dd == null ? "—" : (dd > 0 ? "+" : "") + br(dd)}</td><td>${r.cin ? br(r.cin, 0) : "—"}</td><td>${r.ap ? AP[r.ap] : "—"}</td><td>${esc(med(r)) || "—"}</td><td>${esc(habito(r)) || "—"}</td></tr>${r.obs ? `<tr><td></td><td colspan="6" class="obs">“${esc(r.obs)}”</td></tr>` : ""}`; }).join("")}</table>
${bio.length ? `<h2>Bioimpedância</h2><table><tr><th>Data</th><th>Gordura %</th><th>Massa muscular kg</th><th>Gordura visceral</th><th>Água %</th><th>Metab. basal</th></tr>${bio.slice().reverse().map((r) => `<tr><td>${dBR(r.d)}</td><td>${br(r.gc)}</td><td>${br(r.mm)}</td><td>${br(r.gv, 0)}</td><td>${br(r.ag)}</td><td>${br(r.tmb, 0)}</td></tr>`).join("")}</table>` : ""}`;
  return { html: doc("Meu peso · acompanhamento", v, corpo, "Peso, medidas e respostas informados pelo paciente no app “Meu peso”. Um registro por data (o envio mais recente vale)."), sinais };
}

/* ================= MAPA DA PRESSÃO (MRPA) ================= */
const SINT = { nenhum: "nada", cab: "dor de cabeça", ton: "tontura", pal: "palpitação", vis: "vista embaçada", pei: "dor/aperto no peito", ar: "falta de ar", neu: "fraqueza/formigamento unilateral ou fala enrolada" };
function lerPA(r) {
  const k = r.kv, d = /^\d{4}-\d\d-\d\d$/.test(k.d || "") ? k.d : null, per = k.per === "m" || k.per === "n" ? k.per : null;
  const l = (k.l || "").split(",").map((x) => x.split("/").map(Number)).filter((x) => x[0] >= 60 && x[0] <= 260 && x[1] >= 30 && x[1] <= 160 && x[0] > x[1]).map(([s, di, f]) => [s, di, f >= 30 && f <= 220 ? f : null]);
  if (!d || !per || !l.length) return null;
  return { linha: r.linha, mapa: /^\d{4}-\d\d-\d\d$/.test(k.mapa || "") ? k.mapa : d, d, per, l, sint: (k.sint || "").split(",").filter((x) => SINT[x]), rem: k.rem, tomou: k.tomou, braco: k.braco, dc: +k.diascompletos || 0, ts: +k.ts || 0 };
}
const alarmePA = (s) => { const out = [];
  if (s.l.some((x) => x[0] >= 180 || x[1] >= 110)) out.push(`PA ≥ 180/110 (${s.l.map((x) => x[0] + "/" + x[1]).join(", ")})`);
  if (s.l.some((x) => x[0] < 90)) out.push("PAS < 90");
  if (s.l.some((x) => x[2] != null && (x[2] > 120 || x[2] < 45))) out.push("pulso > 120 ou < 45");
  const g = s.sint.filter((x) => ["pei", "ar", "neu"].includes(x)); if (g.length) out.push("sintomas: " + g.map((x) => SINT[x]).join(", "));
  return out; };
function resumoMapa(ses) {
  const dias = [...new Set(ses.map((s) => s.d))].sort(), usa = dias.length > 1 ? ses.filter((s) => s.d !== dias[0]) : ses;
  const m = (f, p) => { const v = usa.filter((s) => !p || s.per === p).flatMap((s) => s.l.map(f)); return v.length ? Math.round(media(v)) : null; };
  const completos = dias.filter((d) => ses.some((s) => s.d === d && s.per === "m") && ses.some((s) => s.d === d && s.per === "n")).length;
  return { dias, exclui1: dias.length > 1, n: usa.reduce((a, s) => a + s.l.length, 0), ps: m((x) => x[0]), pd: m((x) => x[1]), ms: m((x) => x[0], "m"), md: m((x) => x[1], "m"), ns: m((x) => x[0], "n"), nd: m((x) => x[1], "n"),
    fc: m((x) => x[2]) ?? null, completos };
}
function relPA(v, ses) {
  ses = ses.slice().sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.per < b.per ? -1 : 1);
  const r = resumoMapa(ses), ult = ses[ses.length - 1], fcs = ses.flatMap((s) => s.l.map((x) => x[2])).filter(Boolean);
  const anormal = r.ps != null && (r.ps >= 130 || r.pd >= 80);
  const alarmes = ses.map((s) => [s, alarmePA(s)]).filter(([, a]) => a.length);
  const pts = ses.map((s) => ({ d: s.d, s: Math.round(media(s.l.map((x) => x[0]))), di: Math.round(media(s.l.map((x) => x[1]))) }));
  const corpo = `<div class="k">
 <div>Média${r.exclui1 ? " (sem o 1º dia)" : ""}<b class="${anormal ? "alto" : "ok"}">${r.ps ?? "—"}/${r.pd ?? "—"} mmHg</b>${r.n} medidas</div>
 <div>Manhã<b>${r.ms ?? "—"}/${r.md ?? "—"}</b>antes do desjejum e dos remédios</div>
 <div>Noite<b>${r.ns ?? "—"}/${r.nd ?? "—"}</b>antes do jantar</div>
 <div>Pulso médio<b>${fcs.length ? Math.round(media(fcs)) + " bpm" : "—"}</b>${r.completos} de 5 dias completos</div>
</div>
<div class="sub">Mapa de ${dBR(r.dias[0])} a ${dBR(r.dias[r.dias.length - 1])} · braço ${ult.braco === "d" ? "direito" : ult.braco === "e" ? "esquerdo" : "não informado"} · ${ult.rem === "1" ? "<b>usa anti-hipertensivo</b>" : ult.rem === "0" ? "não usa anti-hipertensivo" : "uso de anti-hipertensivo não informado"}.
Protocolo: 3 medidas de manhã e 3 à noite, 1 min de intervalo, por 5 dias (até 7); o 1º dia é excluído da média. Referência da Diretriz Brasileira de Hipertensão (2020) para MRPA: média ≥ 130/80 mmHg é anormal.
${r.completos < 5 ? `<br><b>Mapa incompleto</b> (${r.completos} dia(s) com manhã e noite): interpretar com cautela.` : ""}</div>
${alarmes.length ? `<div class="box">${alarmes.map(([s, a]) => `${dBR(s.d)} ${s.per === "m" ? "manhã" : "noite"}: ${esc(a.join("; "))}`).join("<br>")}</div>` : ""}
<h2>Médias por sessão</h2>${linhaSvg(pts, { series: [{ k: "s", cor: "#83462D" }, { k: "di", cor: "#656635" }], porSessao: true, ref: [{ v: 130, rot: "130" }, { v: 80, rot: "80" }] })}
<p class="leg"><b style="color:#83462D">━</b> sistólica &nbsp; <b style="color:#656635">━</b> diastólica &nbsp; tracejado: 130 e 80 mmHg</p>
<h2>Todas as medidas</h2><table><tr><th>Data</th><th>Período</th><th>Medidas (PAS/PAD · pulso)</th><th>Média</th><th>Remédio antes</th><th>Sintomas</th></tr>
${ses.map((s, i) => `<tr${r.exclui1 && s.d === r.dias[0] ? ' style="color:#5E5A4C"' : ""}><td>${dBR(s.d)}${r.exclui1 && s.d === r.dias[0] ? " (1º dia)" : ""}</td><td>${s.per === "m" ? "manhã" : "noite"}</td><td>${s.l.map((x) => `${x[0]}/${x[1]}${x[2] ? " · " + x[2] : ""}`).join("; ")}</td><td><b>${pts[i].s}/${pts[i].di}</b></td><td>${s.tomou === "1" ? "sim" : s.tomou === "0" ? "não" : "—"}</td><td>${esc(s.sint.filter((x) => x !== "nenhum").map((x) => SINT[x]).join(", ")) || "—"}</td></tr>`).join("")}</table>`;
  return { html: doc("Mapa da pressão arterial (MRPA)", v, corpo, "Medidas feitas pelo paciente em casa com o próprio aparelho e informadas no app “Meu peso · pressão”."), r };
}

/* ================= ESCALAS (Régua de sintomas e afins) ================= */
function lerEscala(r) {
  const e = r.kv.e && ESC.ESCALAS[r.kv.e] ? r.kv.e : "regua", E = ESC.ESCALAS[e], v = {};
  for (const it of E.itens) { const c = ESC.itemCfg(it), x = Number(r.kv[it[0]]); if (r.kv[it[0]] == null || !isFinite(x)) return null; if (c.opcoes ? !(x >= 0 && x < c.opcoes.length) : !(x >= c.min && x <= c.max)) return null; v[it[0]] = x; }
  return { linha: r.linha, e, d: r.recebido, ts: +r.kv.ts || 0, v, tot: ESC.totalEsc(e, v), obs: dec(r.kv.obs).slice(0, 600) };
}
const fmtV = (it, x) => { const c = ESC.itemCfg(it); if (x == null) return "—"; if (c.opcoes) return c.opcoes[x] ?? x; return c.fmt ? c.fmt(x) : String(x); };
function relEscala(v, e, rr) {
  const E = ESC.ESCALAS[e], ult = rr.slice(-8), last = rr[rr.length - 1], pri = rr[0];
  const risco = e === "regua" && last.v.pm > 0;
  let corpo;
  if (E.max != null) {
    const delta = rr.length > 1 && pri.tot ? Math.round((last.tot - pri.tot) / pri.tot * 100) : null;
    corpo = `<div class="k"><div>Último total<b>${last.tot} / ${E.max}</b>${dBR(last.d)}</div><div>Primeiro registro<b>${pri.tot}</b>${dBR(pri.d)}</div><div>Variação<b>${delta == null ? "—" : (delta > 0 ? "+" : "") + delta + "%"}</b>${rr.length} registro(s)</div><div>Período avaliado<b style="font-size:12px">${esc(E.periodo)}</b></div></div>
${risco ? `<div class="box"><b>Pensamentos de morte = ${last.v.pm}/10.</b> Avaliar risco de suicídio.</div>` : ""}
<h2>Evolução do total</h2>${linhaSvg(rr.map((r) => ({ d: r.d, t: r.tot })), { series: [{ k: "t", cor: "#656635", larg: 2.6 }] })}`;
  } else {
    const m = (k) => media(ult.map((r) => +r.v[k] || 0));
    corpo = `<div class="k"><div>Horas dormidas (média)<b>${br(m("horas"))} h</b>últimas ${ult.length} noites</div><div>Qualidade (0–10)<b>${br(m("qual"))}</b>0 péssima · 10 ótima</div><div>Latência<b>${Math.round(m("lat"))} min</b>média</div><div>Despertares<b>${br(m("desp"))}</b>por noite</div></div>`;
  }
  corpo += `<h2>Itens (últimos ${ult.length} registros)</h2><table><tr><th>Item</th>${ult.map((r) => `<th>${dCur(r.d)}</th>`).join("")}</tr>
${E.itens.map((it) => `<tr><td>${esc(it[1])}</td>${ult.map((r) => `<td${it[3] && it[3].risco && r.v[it[0]] > 0 ? ' class="alto"' : ""}>${esc(fmtV(it, r.v[it[0]]))}</td>`).join("")}</tr>`).join("")}
${E.max != null ? `<tr><td><b>Total</b></td>${ult.map((r) => `<td><b>${r.tot}</b></td>`).join("")}</tr>` : ""}</table>
${rr.filter((r) => r.obs).slice(-6).map((r) => `<p class="obs">${dBR(r.d)}: “${esc(r.obs)}”</p>`).join("")}`;
  return doc(E.nome, v, corpo, "Escala leiga de arrastar o dedo, respondida pelo paciente em casa; inspirada em instrumentos clínicos, sem validação própria. Use tendências, não valores isolados.");
}

/* ================= AVALIAÇÃO PRÉ-ECT (formulário do HNSF, página ect.html) ================= */
const PRECT_Q = [["mm","Mudança de remédio ou de dose"],["md","Foi a algum médico"],["ho","Esteve em hospital"],["dp","Dor no peito",2],["dr","Dificuldade para respirar",2],
  ["dc","Dores de cabeça"],["cv","Convulsão ou desmaio",2],["qd","Queda",1],["op","Outro problema de saúde"],["ex","Fez exame médico"],["me","Problema de memória"],
  ["su","Pensamentos de se machucar ou de não querer viver",2],["ap","Perda de apetite"],["so","Dificuldade para dormir"],["co","Mudança de comportamento",1],["gr","Está ou pode estar grávida",2]];
const PHQ_C = ["Pouco interesse ou prazer","Para baixo, sem esperança","Sono","Cansaço, pouca energia","Apetite","Sentir-se fracassado(a)","Concentração","Lentidão ou agitação","Pensar em morte ou em se ferir"];
function lerPrect(r) {
  const k = r.kv, sim = (k.sim || "").split(",").filter(Boolean), nao = (k.nao || "").split(",").filter(Boolean);
  if (!sim.length && !nao.length) return null;
  const phq = String(k.phq || "").split("").map((c) => (/[0-3]/.test(c) ? +c : null));
  const tot = phq.length === 9 && phq.every((x) => x != null) ? phq.reduce((a, b) => a + b, 0) : null;
  return { d: /^\d{4}-\d\d-\d\d$/.test(k.d || "") ? k.d : r.recebido, s: (k.s || "").replace(/\D/g, ""), qr: k.qr, sim, nao, jj: k.jj, phq, tot,
    ur: k.ur, ul: k.ul, cmp: k.cmp, con: k.con, fam: dec(k.fam), ex: dec(k.ex), rm: dec(k.rm), al: dec(k.al), cx: dec(k.cx), tc: dec(k.tc) };
}
function sinaisPrect(x) {
  const o = PRECT_Q.filter(([q, , g]) => g === 2 && x.sim.includes(q)).map(([, t]) => t);
  if (x.phq[8] > 0) o.push(`PHQ-9 item 9 = ${x.phq[8]}`);
  if (x.jj === "s") o.push("jejum incompleto");
  return o;
}
function relPrect(v, x) {
  const sinais = sinaisPrect(x);
  const CMP = { me: "melhor", ig: "igual", pi: "pior" };
  const linhaQ = ([q, t, g]) => { const s = x.sim.includes(q), n = x.nao.includes(q); return `<tr><td>${esc(t)}</td><td class="${s ? (g ? "alto" : "") : "ok"}">${s ? "Sim" : n ? "Não" : "—"}</td></tr>`; };
  const corpo = `<div class="k"><div>Sessão<b>${esc(x.s || "—")}</b></div><div>Data<b>${dBR(x.d)}</b></div><div>Respondido por<b>${x.qr === "f" ? "familiar" : x.qr === "p" ? "paciente" : "—"}</b></div><div>PHQ-9<b>${x.tot != null ? x.tot + "/27" : "incompleto"}</b></div></div>
${x.qr === "f" && x.fam ? `<p class="sub">Familiar/cuidador: ${esc(x.fam)}</p>` : ""}
${sinais.length ? `<div class="box"><b>Atenção antes da sessão:</b> ${esc(sinais.join(" · "))}</div>` : ""}
<h2>Jejum e remédios de hoje</h2><table><tr><td>Comeu ou bebeu fora do combinado</td><td class="${x.jj === "s" ? "alto" : "ok"}">${x.jj === "s" ? "Sim" : x.jj === "n" ? "Não" : "—"}</td></tr>
<tr><td>Última refeição</td><td>${esc(x.ur || "—")}</td></tr><tr><td>Último líquido</td><td>${esc(x.ul || "—")}</td></tr><tr><td>Remédios tomados hoje de manhã</td><td>${esc(x.rm || "—")}</td></tr><tr><td>Alergia nova</td><td>${esc(x.al || "—")}</td></tr></table>
<h2>Desde a última sessão</h2><table>${PRECT_Q.map(linhaQ).join("")}</table>${x.ex ? `<p class="obs">“${esc(x.ex)}”</p>` : ""}
<h2>PHQ-9</h2><table>${PHQ_C.map((t, i) => `<tr><td>${i + 1}. ${esc(t)}</td><td class="${i === 8 && x.phq[i] > 0 ? "alto" : ""}">${x.phq[i] == null ? "—" : x.phq[i]}</td></tr>`).join("")}</table>
<h2>Como se sente e pedidos à equipe</h2><table><tr><td>Em relação à última sessão</td><td>${esc(CMP[x.cmp] || "—")}</td></tr>${x.cx ? `<tr><td>O que mudou</td><td>${esc(x.cx)}</td></tr>` : ""}
<tr><td>Quer conversar com o psiquiatra ou a enfermagem antes</td><td class="${x.con === "s" ? "alto" : ""}">${x.con === "s" ? "Sim" : x.con === "n" ? "Não" : "—"}</td></tr>${x.tc ? `<tr><td>Sobre</td><td>${esc(x.tc)}</td></tr>` : ""}</table>`;
  return { html: doc("Avaliação pré-ECT", v, corpo, "Respostas enviadas pelo link pessoal de avaliação pré-ECT (formulário do HNSF), no dia da sessão. Os sinais de atenção seguem as perguntas do formulário."), sinais };
}

/* ================= processamento ================= */
const porCod = {}; regs.forEach((r) => { const t = tipoDe(r); if (t) (porCod[r.codigo] = porCod[r.codigo] || []).push(Object.assign(r, { tipo: t })); });
for (const codigo of Object.keys(porCod)) {
  const meus = porCod[codigo], novos = meus.filter((r) => !feito(r));
  if (!novos.length) continue;
  const v = VINC[codigo];
  if (!v) { saida.semVinculo.push({ codigo, tipos: [...new Set(novos.map((r) => r.tipo))], linhas: novos.length }); novos.forEach((r) => saida.status[r.linha] = "⚠ código sem paciente do V Saúde vinculado"); continue; }
  const marca = (rs, txt) => rs.forEach((r) => saida.status[r.linha] = txt);
  const ok = `✅ anexado ${dCur(HOJE)}${SIMULAR ? " (simulado)" : ""}`;
  const tenta = (rs, fn) => { try { fn(); } catch (e) { marca(rs, "⚠ " + String(e.message).slice(0, 120) + " · tenta de novo na próxima rodada"); } };

  // --- peso
  const pn = novos.filter((r) => r.tipo === "peso");
  if (pn.length) {
    const todos = meus.filter((r) => r.tipo === "peso").map(lerPeso).filter(Boolean);
    const invalid = pn.filter((r) => !lerPeso(r)); marca(invalid, "⛔ registro inválido (peso ou data)");
    if (todos.length && pn.length > invalid.length) tenta(pn, () => {
      const rel = relPeso(v, todos);
      enviar(v.id, `Meu peso – ${arq(HOJE)}.pdf`, rel.html);
      marca(pn.filter((r) => !invalid.includes(r)), ok);
      if (rel.sinais.length) saida.alertas.push({ paciente: v.nome, app: "Meu peso", sinais: rel.sinais.map((s) => s.replace(/<[^>]+>/g, "")) });
    });
  }

  // --- pressão: por mapa
  const pas = meus.filter((r) => r.tipo === "pa").map((r) => ({ r, s: lerPA(r) }));
  pas.filter((x) => !x.s && !feito(x.r)).forEach((x) => marca([x.r], "⛔ medidas inválidas"));
  const mapas = {}; pas.filter((x) => x.s).forEach((x) => (mapas[x.s.mapa] = mapas[x.s.mapa] || []).push(x));
  for (const id of Object.keys(mapas)) {
    const xs = mapas[id], pend = xs.filter((x) => !feito(x.r)); if (!pend.length) continue;
    // sinais de alarme saem já (uma vez por linha: só as que ainda não tinham status)
    pend.filter((x) => !x.r.status).forEach((x) => { const a = alarmePA(x.s); if (a.length) saida.alertas.push({ paciente: v.nome, app: "Mapa da pressão", urgente: true, data: x.s.d, periodo: x.s.per === "m" ? "manhã" : "noite", sinais: a }); });
    const ses = {}; xs.forEach((x) => { const k = x.s.d + x.s.per; if (!ses[k] || x.s.ts >= ses[k].ts) ses[k] = x.s; });
    const lista = Object.values(ses), res = resumoMapa(lista), ultD = lista.map((s) => s.d).sort().pop();
    const fecha = res.completos >= 5 || difDias(id, HOJE) >= 8 || difDias(ultD, HOJE) >= 2;
    if (!fecha) { marca(pend.map((x) => x.r), `⏳ mapa em andamento (${res.completos}/5 dias) · entra no PDF ao fechar`); continue; }
    tenta(pend.map((x) => x.r), () => {
      const rel = relPA(v, lista);
      enviar(v.id, `Mapa da pressão (MRPA) – ${arq(HOJE)}.pdf`, rel.html);
      marca(pend.map((x) => x.r), ok);
      saida.alertas.push({ paciente: v.nome, app: "Mapa da pressão", resumo: `média ${rel.r.ps}/${rel.r.pd} (manhã ${rel.r.ms}/${rel.r.md}, noite ${rel.r.ns}/${rel.r.nd}), ${rel.r.completos}/5 dias${rel.r.ps >= 130 || rel.r.pd >= 80 ? " · ACIMA de 130/80" : ""}` });
    });
  }

  // --- avaliação pré-ECT: um PDF por resposta
  for (const r of novos.filter((r) => r.tipo === "prect")) {
    const x = lerPrect(r); if (!x) { marca([r], "⛔ resposta incompleta"); continue; }
    if (!r.status) { const si = sinaisPrect(x); if (si.length) saida.alertas.push({ paciente: v.nome, app: "Avaliação pré-ECT", urgente: true, data: x.d, sinais: si }); }
    tenta([r], () => { enviar(v.id, `Avaliação pré-ECT${x.s ? " – sessão " + x.s : ""} – ${arq(x.d)}.pdf`, relPrect(v, x).html); marca([r], ok); });
  }

  // --- escalas
  for (const e of Object.keys(ESC.ESCALAS)) {
    const todas = meus.filter((r) => (r.tipo === "escala" || r.tipo === "sono") && (r.kv.e || "regua") === e);
    const pend = todas.filter((r) => !feito(r)); if (!pend.length) continue;
    const rr = todas.map(lerEscala).filter(Boolean).sort((a, b) => a.ts - b.ts || (a.d < b.d ? -1 : 1));
    marca(pend.filter((r) => !lerEscala(r)), "⛔ resposta incompleta");
    const validos = pend.filter((r) => lerEscala(r)); if (!validos.length || !rr.length) continue;
    if (e === "sono") {
      const prim = validos.map((r) => r.recebido).sort()[0];
      if (validos.length < 7 && difDias(prim, HOJE) < 7) { marca(validos, `⏳ diário do sono: ${validos.length}/7 noites · entra no PDF da semana`); continue; }
    }
    validos.filter((r) => !r.status && e === "regua" && lerEscala(r).v.pm > 0).forEach((r) => saida.alertas.push({ paciente: v.nome, app: "Régua de sintomas", urgente: true, sinais: [`pensamentos de morte ${lerEscala(r).v.pm}/10`] }));
    tenta(validos, () => { enviar(v.id, `${ESC.ESCALAS[e].nome} – ${arq(HOJE)}.pdf`, relEscala(v, e, rr)); marca(validos, ok); });
  }
}
fs.writeFileSync(SAIDA, JSON.stringify(saida, null, 2));
console.log(`linhas: ${regs.length} · status novos: ${Object.keys(saida.status).length} · anexos: ${saida.anexos.length}${SIMULAR ? " (simulados)" : ""} · alertas: ${saida.alertas.length} · códigos sem vínculo: ${saida.semVinculo.length}`);
