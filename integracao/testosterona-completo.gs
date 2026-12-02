// ARQUIVO GERADO por integracao/montar-testosterona-completo.sh: não editar aqui.
// Fontes: testosterona-regras.js + integracao/testosterona.gs
/**
 * Minha testosterona · regras (fonte única)
 * -----------------------------------------
 * Usado por: testosterona.html (app) e integracao/testosterona.gs (Apps Script: planilha, Painel, e-mails).
 * O arquivo para colar no Apps Script (integracao/testosterona-completo.gs) é refeito por
 * integracao/montar-testosterona-completo.sh: mudou aqui, rode o script e avise para recolar.
 *
 * Nebido (undecilato de testosterona 1000 mg/4 mL IM): manutenção a cada 10–14 semanas; a 2ª pode ser 6 semanas após a 1ª.
 * Fase do ciclo em que caiu um exame:
 *   pico/platô alto · até 21 dias após a aplicação (Tmax ~1–2 semanas)
 *   vale            · últimos 14 dias antes da aplicação seguinte, ou ≥ 85% do intervalo, ou depois do prazo
 *   meio            · o resto
 * Alertas: hematócrito ≥ 54% (Endocrine Society 2018); PSA > referência (4) ou aumento > 1,4 ng/mL em ~12 meses.
 * Alvo do vale (padrão 350–650 ng/dL, ajustável): bula do Aveed (FDA).
 */
var TESTO = (function () {
  var DIA = 86400000;
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ms(s) { return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); }
  function difDias(a, b) { return Math.round((ms(b) - ms(a)) / DIA); }
  function somaDias(s, n) { var d = new Date(ms(s) + n * DIA); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  function br(s) { return s ? s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4) : "—"; }
  function num(v, dec) {
    if (v == null || v === "") return "—";
    var s = Number(v).toFixed(dec), p = s.split("."), i = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return p[1] ? i + "," + p[1] : i;
  }

  // un = unidade de armazenamento; alt = unidades aceitas na digitação/leitura, com o fator para a unidade base
  var MK = {
    tt:   { n: "Testosterona total", c: "Testo total", un: "ng/dL", dec: 0, ref: [264, 916], alt: { "nmol/L": 28.84 }, lim: [5, 3500] },
    tl:   { n: "Testosterona livre", c: "Testo livre", un: "ng/dL", dec: 2, ref: [6.5, 25], alt: { "pg/mL": 0.1, "pmol/L": 0.02884, "nmol/L": 28.84 }, lim: [0.1, 200] },
    e2:   { n: "Estradiol", c: "Estradiol", un: "pg/mL", dec: 0, ref: [10, 40], alt: { "pmol/L": 1 / 3.671 }, lim: [1, 800] },
    shbg: { n: "SHBG", c: "SHBG", un: "nmol/L", dec: 1, ref: [18, 54], lim: [1, 300] },
    ht:   { n: "Hematócrito", c: "Hematócrito", un: "%", dec: 1, ref: [40, 50], max: 54, lim: [20, 75] },
    hb:   { n: "Hemoglobina", c: "Hemoglobina", un: "g/dL", dec: 1, ref: [13.5, 17.5], lim: [6, 25] },
    psa:  { n: "PSA total", c: "PSA", un: "ng/mL", dec: 2, ref: [0, 4], lim: [0, 200] },
    lh:   { n: "LH", c: "LH", un: "mUI/mL", dec: 1, ref: [1.7, 8.6], lim: [0, 200] },
    fsh:  { n: "FSH", c: "FSH", un: "mUI/mL", dec: 1, ref: [1.5, 12.4], lim: [0, 200] }
  };
  var ORDEM = ["tt", "tl", "e2", "shbg", "ht", "hb", "psa", "lh", "fsh"];
  var LADO = { GD: "glúteo direito", GE: "glúteo esquerdo", out: "outro local" };
  var REAC = { nada: "sem intercorrência", dor: "dor local", hemat: "hematoma", tosse: "tosse/falta de ar", alerg: "reação alérgica", tontura: "tontura/mal-estar" };

  function cfgPadrao(c) {
    c = c || {};
    var out = { intervalo: c.intervalo || 12, ataque: c.ataque !== false, alvo: c.alvo || [350, 650], prox: c.prox || "", ref: {} };
    ORDEM.forEach(function (k) { out.ref[k] = (c.ref && c.ref[k]) || MK[k].ref; });
    return out;
  }
  function ordenar(a) { return a.slice().sort(function (x, y) { return x.d < y.d ? -1 : x.d > y.d ? 1 : 0; }); }

  // intervalo previsto (dias) depois da aplicação de índice k, com n aplicações registradas
  function intervaloApos(k, n, cfg) { return (k === 0 && cfg.ataque && n === 1 ? 6 : cfg.intervalo) * 7; }
  function proxima(inj, cfg) {
    inj = ordenar(inj); if (!inj.length) return null;
    var u = inj[inj.length - 1];
    if (cfg.prox && cfg.prox > u.d) return { d: cfg.prox, marcada: true };
    return { d: somaDias(u.d, intervaloApos(inj.length - 1, inj.length, cfg)), marcada: false };
  }
  function fase(d, inj, cfg) {
    inj = ordenar(inj); var k = -1;
    inj.forEach(function (x, i) { if (x.d <= d) k = i; });
    if (k < 0) return { f: "basal", rot: inj.length ? "antes do Nebido" : "sem aplicação registrada" };
    var a = inj[k], dias = difDias(a.d, d);
    var seg = inj[k + 1] ? inj[k + 1].d : proxima(inj, cfg).d;
    var tot = Math.max(1, difDias(a.d, seg)), falta = difDias(d, seg);
    var f = dias <= 21 ? "pico" : (falta <= 14 || dias / tot >= 0.85) ? "vale" : "meio";
    return { f: f, rot: { pico: "pico/platô alto", meio: "meio do ciclo", vale: "vale" }[f], n: k + 1, dias: dias, tot: tot, falta: falta, inj: a, seg: seg, final: !inj[k + 1] };
  }
  // [nível, texto] com nível ok | at | mal; null quando não se aplica
  function status(k, v, ex, todos, inj, cfg) {
    if (v == null) return null;
    var r = cfg.ref[k];
    if (k === "ht") return v >= 54 ? ["mal", "≥ 54%"] : v >= 52 ? ["at", "52–54%"] : v > r[1] ? ["at", "acima da ref."] : v < r[0] ? ["at", "abaixo da ref."] : ["ok", "normal"];
    if (k === "psa") {
      var ant = ordenar((todos || []).filter(function (x) { return x.v && x.v.psa != null && ex && x.d < ex.d && difDias(x.d, ex.d) <= 400 && difDias(x.d, ex.d) >= 150; }))[0];
      if (v > r[1]) return ["mal", "acima de " + num(r[1], 1)];
      if (ant && v - ant.v.psa > 1.4) return ["mal", "subiu > 1,4 em 1 ano"];
      return ["ok", "normal"];
    }
    if (k === "tt" && ex) { var fz = fase(ex.d, inj, cfg); if (fz.f === "vale") return v < cfg.alvo[0] ? ["at", "vale baixo"] : v > cfg.alvo[1] ? ["at", "vale alto"] : ["ok", "vale no alvo"]; }
    if (k === "lh" || k === "fsh") return null; // suprimidos na reposição: esperado
    return v > r[1] ? ["at", "acima da ref."] : v < r[0] ? ["at", "abaixo da ref."] : ["ok", "na faixa"];
  }
  // alertas graves de um exame (para e-mail na hora e Painel)
  function alertasExame(ex, todos, inj, cfg) {
    var out = [];
    if (ex.v.ht != null && ex.v.ht >= 54) out.push("Hematócrito " + num(ex.v.ht, 1) + "% (≥ 54%): suspender/espaçar até normalizar; rever apneia do sono e tabagismo; considerar flebotomia.");
    if (ex.v.psa != null) { var s = status("psa", ex.v.psa, ex, todos, inj, cfg); if (s[0] === "mal") out.push("PSA " + num(ex.v.psa, 2) + " ng/mL: " + s[1] + ". Critério de avaliação urológica."); }
    return out;
  }
  function resumoExame(ex, inj, cfg) {
    var fz = fase(ex.d, inj, cfg);
    var v = ORDEM.filter(function (k) { return ex.v && ex.v[k] != null; }).map(function (k) { return MK[k].c + " " + num(ex.v[k], MK[k].dec) + (MK[k].un === "%" ? "%" : " " + MK[k].un); }).join(" · ");
    return (v || "sem valores") + (fz.n ? " (dia " + fz.dias + " do " + fz.n + "º ciclo, " + fz.rot + ")" : " (" + fz.rot + ")");
  }
  function resumoInj(a, inj) {
    inj = ordenar(inj); var i = inj.map(function (x) { return x.d; }).indexOf(a.d), ant = inj[i - 1];
    var reac = (a.reac || []).filter(function (r) { return r !== "nada"; }).map(function (r) { return REAC[r]; });
    return (i + 1) + "ª aplicação" + (a.lado ? " · " + LADO[a.lado] : "") + (ant ? " · " + num(difDias(ant.d, a.d) / 7, 1) + " sem após a anterior" : "") + (reac.length ? " · " + reac.join(", ") : "");
  }

  return { MK: MK, ORDEM: ORDEM, LADO: LADO, REAC: REAC, cfgPadrao: cfgPadrao, ordenar: ordenar, intervaloApos: intervaloApos, proxima: proxima,
    fase: fase, status: status, alertasExame: alertasExame, resumoExame: resumoExame, resumoInj: resumoInj,
    ms: ms, difDias: difDias, somaDias: somaDias, br: br, num: num };
})();
if (typeof module !== "undefined" && module.exports) module.exports = TESTO;

/**
 * Minha testosterona · Google (Apps Script, app da Web) — uso pessoal
 * ------------------------------------------------------------------
 * Guarda no SEU Google tudo o que o app testosterona.html registra:
 *   - fotos/PDFs dos laudos na pasta privada "Testosterona · exames" (nome do arquivo sem dados pessoais);
 *   - aplicações, exames e "como estou" na planilha "Testosterona · registros" (aba Registros, uma linha por registro);
 *   - aba Painel: ciclo atual, próxima aplicação, janela do vale, últimos resultados com minigráficos, vales e aplicações;
 *   - e-mail NA HORA se um exame recente vier com hematócrito ≥ 54% ou PSA em alerta;
 *   - e-mail às 7h: janela do vale aberta (10 dias antes), vale ainda não colhido (3 dias antes),
 *     aplicação em 2 dias, aplicação hoje e aplicação atrasada (3, 7 e 14 dias).
 * O app também LÊ daqui (op "listar" e "foto"): troca de celular ou limpeza do navegador não perdem nada.
 * Por isso todo pedido exige a CHAVE secreta criada na instalação (só vai no link que este script manda por e-mail).
 *
 * Regras clínicas: testosterona-regras.js (as mesmas do app). Arquivo para colar: integracao/testosterona-completo.gs
 * Instalação: integracao/COMO-INSTALAR-TESTOSTERONA.md
 */

const T_PASTA = "Testosterona · exames";
const T_PLANILHA = "Testosterona · registros";
const T_APP = "https://drluisfelipejardimpsiquiatra.github.io/regua-sintomas/testosterona.html";
const T_MAX_B64 = 11 * 1024 * 1024; // ~8 MB de arquivo
const T_CAB = ["ID", "Tipo", "Data", "Resumo", "Dados (JSON)", "Laudo (id no Drive)", "Atualizado em"];
const T_TIPO = { inj: "Aplicação", ex: "Exame", sint: "Como estou" };

/** 1) Rodar UMA vez antes de publicar: cria pasta, planilha, chave secreta e o gatilho das 7h. */
function instalar() {
  const pasta = tPasta_(), ss = tPlanilha_(), props = PropertiesService.getScriptProperties();
  if (!props.getProperty("CHAVE")) props.setProperty("CHAVE", Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "").slice(0, 8));
  ScriptApp.getProjectTriggers().forEach((t) => { if (t.getHandlerFunction() === "lembretesDiarios") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("lembretesDiarios").timeBased().everyDays(1).atHour(7).inTimezone("America/Sao_Paulo").create();
  atualizarPainel();
  Logger.log("Instalado. Pasta: " + pasta.getName() + " · Planilha: " + ss.getUrl() + " · Lembretes às 7h. Agora publique como app da Web e rode enviarLink.");
}

/** 2) Depois de publicar como app da Web: manda para o seu e-mail o link que conecta o app a este Google. */
function enviarLink() {
  const url = ScriptApp.getService().getUrl();
  if (!url) throw new Error("Publique primeiro: Implantar → Nova implantação → App da Web.");
  const chave = PropertiesService.getScriptProperties().getProperty("CHAVE");
  if (!chave) throw new Error("Rode instalar primeiro.");
  const link = T_APP + "#u=" + encodeURIComponent(url) + "&k=" + chave;
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "Minha testosterona · link para conectar o app",
    "Abra este link no celular (no mesmo navegador/ícone em que usa o app). Ele conecta o app à sua planilha e manda o que já está no aparelho:\n\n" + link +
    "\n\nNão encaminhe: quem tiver este link lê e altera os seus registros. Se vazar, rode trocarChave e depois enviarLink de novo.\n\nPlanilha: " + tPlanilha_().getUrl());
  Logger.log("Link enviado para " + Session.getEffectiveUser().getEmail());
}

/** Se o link vazar: invalida a chave antiga (o app pedirá o link novo). */
function trocarChave() {
  PropertiesService.getScriptProperties().setProperty("CHAVE", Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "").slice(0, 8));
  Logger.log("Chave trocada. Rode enviarLink para receber o link novo.");
}

function doGet() { return tJson_({ ok: true, servico: "testosterona" }); }

function doPost(e) {
  try {
    const j = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const chave = PropertiesService.getScriptProperties().getProperty("CHAVE");
    if (!chave || String(j.k || "") !== chave) return tJson_({ ok: false, erro: "chave" });
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      if (j.op === "listar") return tJson_({ ok: true, regs: tLer_().map((r) => Object.assign({}, r.reg, { arq: r.arq })), cfg: tCfg_() });
      if (j.op === "foto") {
        const r = tLer_().filter((x) => x.reg.id === String(j.id))[0];
        if (!r || !r.arq) return tJson_({ ok: false, erro: "sem foto" });
        const blob = DriveApp.getFileById(r.arq).getBlob();
        return tJson_({ ok: true, mime: blob.getContentType(), b64: Utilities.base64Encode(blob.getBytes()) });
      }
      if (j.op === "cfg") { PropertiesService.getScriptProperties().setProperty("CFG", JSON.stringify(TESTO.cfgPadrao(j.cfg || {}))); tPainelSeguro_(); return tJson_({ ok: true }); }
      if (j.op === "apagar") { const ok = tApagar_(String(j.id || "")); tPainelSeguro_(); return tJson_({ ok: true, apagado: ok }); }
      if (j.op === "salvar") return tJson_(tSalvar_(j));
      return tJson_({ ok: false, erro: "op" });
    } finally { lock.releaseLock(); }
  } catch (err) {
    return tJson_({ ok: false, erro: "falha" });
  }
}

function tSalvar_(j) {
  const reg = j.reg || {};
  if (!/^[A-Za-z0-9]{1,40}$/.test(String(reg.id || ""))) return { ok: false, erro: "id" };
  if (!T_TIPO[reg.tipo]) return { ok: false, erro: "tipo" };
  if (!/^\d{4}-\d\d-\d\d$/.test(String(reg.d || ""))) return { ok: false, erro: "data" };
  const limpo = tLimpar_(reg);
  const sh = tPlanilha_().getSheetByName("Registros"), todos = tLer_();
  const antes = todos.filter((x) => x.reg.id === limpo.id)[0] || null;
  let arq = antes ? antes.arq : "";

  // laudo: novo arquivo substitui o anterior; semFoto remove
  if (j.arquivo && j.arquivo.b64) {
    const b64 = String(j.arquivo.b64);
    if (b64.length > T_MAX_B64) return { ok: false, erro: "tamanho" };
    const bytes = Utilities.base64Decode(b64);
    const jpg = bytes[0] === -1 && bytes[1] === -40, pdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
    if (!jpg && !pdf) return { ok: false, erro: "formato" };
    const nome = "TESTO_" + limpo.d + "_" + (limpo.lab ? limpo.lab.replace(/[^A-Za-z0-9]/g, "").slice(0, 20) + "_" : "") + Utilities.formatDate(new Date(), "America/Sao_Paulo", "HHmmss") + (jpg ? ".jpg" : ".pdf");
    const novo = tPasta_().createFile(Utilities.newBlob(bytes, jpg ? "image/jpeg" : "application/pdf", nome)).getId();
    if (arq) { try { DriveApp.getFileById(arq).setTrashed(true); } catch (e) {} }
    arq = novo;
  } else if (j.semFoto && arq) {
    try { DriveApp.getFileById(arq).setTrashed(true); } catch (e) {}
    arq = "";
  }

  const outros = todos.filter((x) => x.reg.id !== limpo.id).map((x) => x.reg).concat([limpo]);
  const inj = outros.filter((x) => x.tipo === "inj"), exs = outros.filter((x) => x.tipo === "ex"), cfg = tCfg_();
  const resumo = limpo.tipo === "ex" ? TESTO.resumoExame(limpo, inj, cfg) : limpo.tipo === "inj" ? TESTO.resumoInj(limpo, inj) : tResumoSint_(limpo);
  const linha = [limpo.id, T_TIPO[limpo.tipo], limpo.d, resumo, JSON.stringify(limpo), arq, new Date()];
  if (antes) sh.getRange(antes.linha, 1, 1, T_CAB.length).setValues([linha]);
  else sh.appendRow(linha);

  // e-mail na hora: só exame recente (até 30 dias, sem outro mais novo) e só se o alerta é novo
  if (limpo.tipo === "ex") {
    const hoje = Utilities.formatDate(new Date(), "America/Sao_Paulo", "yyyy-MM-dd");
    const recente = TESTO.difDias(limpo.d, hoje) <= 30 && !exs.some((x) => x.d > limpo.d);
    const al = TESTO.alertasExame(limpo, exs, inj, cfg);
    const alAntes = antes ? TESTO.alertasExame(antes.reg, exs, inj, cfg) : [];
    if (recente && al.length && al.join() !== alAntes.join()) {
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "🔴 Testosterona · " + (limpo.v.ht >= 54 ? "hematócrito ≥ 54%" : "PSA em alerta") + " · coleta " + TESTO.br(limpo.d),
        al.join("\n") + "\n\nExame: " + resumo + (limpo.lab ? "\nLaboratório: " + limpo.lab : "") + (arq ? "\nLaudo: https://drive.google.com/file/d/" + arq + "/view" : "") +
        "\n\nPainel: " + tPlanilha_().getUrl() + "\nApp: " + T_APP);
    }
  }
  tPainelSeguro_();
  return { ok: true, arq: arq };
}

// só os campos conhecidos, com tamanho limitado (a planilha não guarda nada além disso)
function tLimpar_(r) {
  const s = (v, n) => String(v == null ? "" : v).slice(0, n);
  const o = { id: String(r.id), tipo: r.tipo, d: r.d };
  if (r.tipo === "inj") {
    o.lado = ["GD", "GE", "out"].indexOf(r.lado) >= 0 ? r.lado : ""; o.lote = s(r.lote, 40); o.onde = s(r.onde, 80); o.obs = s(r.obs, 600);
    o.reac = (Array.isArray(r.reac) ? r.reac : []).filter((x) => TESTO.REAC[x]).slice(0, 10);
  } else if (r.tipo === "ex") {
    o.lab = s(r.lab, 60); o.obs = s(r.obs, 600); o.v = {};
    TESTO.ORDEM.forEach((k) => { const n = r.v && r.v[k] != null ? Number(r.v[k]) : null; if (n != null && isFinite(n)) o.v[k] = n; });
  } else {
    ["libido", "energia", "humor", "sono", "ereção"].forEach((k) => { const n = r[k] != null ? Number(r[k]) : null; if (n != null && n >= 0 && n <= 10) o[k] = n; });
    o.obs = s(r.obs, 600);
  }
  return o;
}
function tResumoSint_(r) {
  const nomes = { libido: "libido", energia: "energia", humor: "humor", sono: "sono", "ereção": "ereção" };
  return Object.keys(nomes).filter((k) => r[k] != null).map((k) => nomes[k] + " " + r[k]).join(" · ") + (r.obs ? " · " + r.obs : "");
}
function tApagar_(id) {
  const r = tLer_().filter((x) => x.reg.id === id)[0]; if (!r) return false;
  if (r.arq) { try { DriveApp.getFileById(r.arq).setTrashed(true); } catch (e) {} }
  tPlanilha_().getSheetByName("Registros").deleteRow(r.linha);
  return true;
}

/** Todo dia às 7h: refaz o Painel e manda os lembretes do dia (no máximo um e-mail). */
function lembretesDiarios() {
  tPainelSeguro_();
  const regs = tLer_().map((x) => x.reg), inj = regs.filter((x) => x.tipo === "inj"), exs = regs.filter((x) => x.tipo === "ex"), cfg = tCfg_();
  const p = TESTO.proxima(inj, cfg); if (!p) return;
  const hoje = Utilities.formatDate(new Date(), "America/Sao_Paulo", "yyyy-MM-dd"), falta = TESTO.difDias(hoje, p.d);
  const ultInj = TESTO.ordenar(inj).pop(), n = inj.length + 1;
  const lado = ultInj.lado === "GD" ? "glúteo esquerdo" : ultInj.lado === "GE" ? "glúteo direito" : "";
  const valeColhido = exs.some((e) => e.v && e.v.tt != null && e.d > ultInj.d && TESTO.difDias(e.d, p.d) <= 14);
  const ult = (k) => TESTO.ordenar(exs.filter((e) => e.v && e.v[k] != null)).pop();
  const primeiroAno = TESTO.difDias(TESTO.ordenar(inj)[0].d, hoje) < 365;
  const pedir = ["testosterona total", "hemograma"];
  const psa = ult("psa"); if (!psa || TESTO.difDias(psa.d, hoje) > 300) pedir.push("PSA");
  pedir.push("(opcional: estradiol, SHBG, albumina, lipídios)");
  const ht = ult("ht"), htVencido = !ht || TESTO.difDias(ht.d, hoje) > (primeiroAno ? 120 : 365);
  let assunto = "", corpo = "";
  if (falta === 10) {
    assunto = "🧪 Testosterona · janela do vale aberta";
    corpo = "Colher entre " + TESTO.br(hoje) + " e " + TESTO.br(TESTO.somaDias(p.d, -1)) + ", de manhã.\nPedir: " + pedir.join(", ") + "." + (htVencido ? "\nHematócrito vencido." : "");
  } else if (falta === 3 && !valeColhido) {
    assunto = "🧪 Testosterona · vale ainda não colhido";
    corpo = "A " + n + "ª aplicação está prevista para " + TESTO.br(p.d) + ". Ainda dá tempo de colher o vale: " + pedir.join(", ") + ".";
  } else if (falta === 2) {
    assunto = "💉 Nebido em 2 dias · " + TESTO.br(p.d);
    corpo = n + "ª aplicação" + (p.marcada ? " (data marcada)" : "") + (lado ? ". Lado da vez: " + lado : "") + ". Injeção IM profunda, muito lenta (≥ 2 min), ficar ~30 min em observação." + (valeColhido ? "" : "\nVale ainda não colhido.");
  } else if (falta === 0) {
    assunto = "💉 Nebido hoje";
    corpo = n + "ª aplicação" + (lado ? " · " + lado : "") + ". Depois, registre no app: " + T_APP;
  } else if ([-3, -7, -14].indexOf(falta) >= 0) {
    assunto = "⚠ Nebido atrasado " + (-falta) + " dias";
    corpo = "A " + n + "ª aplicação estava prevista para " + TESTO.br(p.d) + ". Se já aplicou, registre no app: " + T_APP + "\nO bulário recomenda não passar de 14 semanas entre as doses.";
  }
  if (!assunto) return;
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), assunto, corpo + "\n\nPainel: " + tPlanilha_().getUrl());
}

/* ---------- Painel ---------- */
function tPainelSeguro_() { try { atualizarPainel(); } catch (e) { Logger.log("Painel: " + e); } }
function atualizarPainel() {
  const ss = tPlanilha_(), hoje = Utilities.formatDate(new Date(), "America/Sao_Paulo", "yyyy-MM-dd");
  const ingles = /^(en|ja|zh|ko|th|he|hi)/i.test(String(ss.getSpreadsheetLocale() || "pt_BR"));
  const SEP = ingles ? "," : ";", COL = ingles ? "," : "\\";
  const lidos = tLer_(), regs = lidos.map((x) => x.reg), arqDe = {};
  lidos.forEach((x) => { arqDe[x.reg.id] = x.arq; });
  const inj = TESTO.ordenar(regs.filter((x) => x.tipo === "inj")), exs = TESTO.ordenar(regs.filter((x) => x.tipo === "ex")), cfg = tCfg_();
  const st = (k, e) => TESTO.status(k, e.v[k], e, exs, inj, cfg);
  const rows = []; // [células], com {f: fórmula} | {link, texto} | valor; estilo opcional em .estilo
  const add = (cel, estilo) => rows.push({ cel: cel, estilo: estilo || "" });

  // situação geral
  const p = TESTO.proxima(inj, cfg), falta = p ? TESTO.difDias(hoje, p.d) : null;
  const ult = (k) => exs.filter((e) => e.v[k] != null).pop();
  const alerta = [], atencao = [];
  const uht = ult("ht"), upsa = ult("psa");
  if (uht && uht.v.ht >= 54) alerta.push("hematócrito " + TESTO.num(uht.v.ht, 1) + "%");
  if (upsa && st("psa", upsa)[0] === "mal") alerta.push("PSA " + TESTO.num(upsa.v.psa, 2));
  if (falta != null && falta < 0) atencao.push("aplicação atrasada " + (-falta) + "d");
  const vales = exs.filter((e) => e.v.tt != null && TESTO.fase(e.d, inj, cfg).f === "vale");
  const uv = vales[vales.length - 1]; if (uv && st("tt", uv)[0] !== "ok") atencao.push("último " + st("tt", uv)[1]);
  if (uht && uht.v.ht >= 52 && uht.v.ht < 54) atencao.push("hematócrito " + TESTO.num(uht.v.ht, 1) + "%");
  const primeiroAno = inj.length && TESTO.difDias(inj[0].d, hoje) < 365;
  if (!uht || TESTO.difDias(uht.d, hoje) > (primeiroAno ? 120 : 365)) atencao.push("hematócrito vencido");
  if (!upsa || TESTO.difDias(upsa.d, hoje) > 365) atencao.push("PSA vencido");
  const sit = alerta.length ? "🔴 " + alerta.join(" · ") : atencao.length ? "🟠 " + atencao.join(" · ") : "🟢 em dia";

  add(["Minha testosterona · painel — atualizado em " + Utilities.formatDate(new Date(), "America/Sao_Paulo", "dd/MM/yyyy HH:mm"), "", "", "", "", ""], "titulo");
  add(["Situação", sit, "", "", "", ""], alerta.length ? "verm" : atencao.length ? "amar" : "verde");
  add([""]);
  add(["CICLO ATUAL"], "secao");
  if (inj.length) {
    const u = inj[inj.length - 1], dias = TESTO.difDias(u.d, hoje), tot = TESTO.difDias(u.d, p.d);
    add(["Última aplicação", inj.length + "ª · " + TESTO.br(u.d) + (u.lado ? " · " + TESTO.LADO[u.lado] : "")]);
    add(["Dia do ciclo", "dia " + dias + " · semana " + (Math.floor(dias / 7) + 1) + (dias < tot ? " de " + Math.round(tot / 7) : " (previsto: " + Math.round(tot / 7) + ")")]);
    add(["Próxima aplicação", TESTO.br(p.d) + (p.marcada ? " (marcada)" : "") + " · " + (falta > 0 ? "em " + falta + " dias" : falta === 0 ? "hoje" : "atrasada " + (-falta) + " dias")]);
    add(["Janela do vale", TESTO.br(TESTO.somaDias(p.d, -10)) + " a " + TESTO.br(TESTO.somaDias(p.d, -1))]);
    add(["Lado da vez", u.lado === "GD" ? TESTO.LADO.GE : u.lado === "GE" ? TESTO.LADO.GD : "—"]);
    add(["Intervalo planejado", cfg.intervalo + " semanas · alvo do vale " + cfg.alvo[0] + "–" + cfg.alvo[1] + " ng/dL"]);
  } else add(["Nenhuma aplicação registrada."]);
  add([""]);
  add(["ÚLTIMOS RESULTADOS"], "secao");
  add(["Exame", "Último", "Coleta", "Situação", "Evolução", "Laudo"], "cab");
  TESTO.ORDEM.forEach((k) => {
    const serie = exs.filter((e) => e.v[k] != null); if (!serie.length) return;
    const e = serie[serie.length - 1], m = TESTO.MK[k], s = st(k, e), fz = TESTO.fase(e.d, inj, cfg);
    const vals = serie.slice(-16).map((x) => ingles ? String(x.v[k]) : String(x.v[k]).replace(".", ",")); // decimal da planilha pt-BR é vírgula
    const spark = vals.length > 1 ? { f: "=SPARKLINE({" + vals.join(COL) + "}" + SEP + '{"charttype"' + COL + '"line";"color"' + COL + '"#656635";"linewidth"' + COL + "2})" } : "";
    add([m.n, TESTO.num(e.v[k], m.dec) + " " + m.un, TESTO.br(e.d) + (k === "tt" && fz.n ? " · dia " + fz.dias + " (" + fz.rot + ")" : ""),
      s ? (s[0] === "mal" ? "🔴 " : s[0] === "at" ? "🟠 " : "🟢 ") + s[1] : "suprimido (esperado)", spark,
      arqDe[e.id] ? { link: "https://drive.google.com/file/d/" + arqDe[e.id] + "/view", texto: "laudo" } : ""], "spark");
  });
  add([""]);
  add(["VALES POR CICLO (testosterona total)"], "secao");
  add(["Ciclo", "Coleta", "Dia / intervalo", "ng/dL", "Situação", "Laudo"], "cab");
  if (!vales.length) add(["Nenhum exame colhido na janela do vale ainda."]);
  vales.slice().reverse().forEach((e) => {
    const fz = TESTO.fase(e.d, inj, cfg), s = st("tt", e);
    add([fz.n + "º", TESTO.br(e.d), fz.dias + " / " + fz.tot + " dias", TESTO.num(e.v.tt, 0), (s[0] === "ok" ? "🟢 " : "🟠 ") + s[1],
      arqDe[e.id] ? { link: "https://drive.google.com/file/d/" + arqDe[e.id] + "/view", texto: "laudo" } : ""]);
  });
  add([""]);
  add(["APLICAÇÕES"], "secao");
  add(["Nº", "Data", "Lado", "Intervalo", "Intercorrências", "Local / lote"], "cab");
  inj.slice().reverse().forEach((a) => {
    const i = inj.indexOf(a), ant = inj[i - 1];
    add([(i + 1) + "ª", TESTO.br(a.d), a.lado ? TESTO.LADO[a.lado] : "", ant ? TESTO.num(TESTO.difDias(ant.d, a.d) / 7, 1) + " sem" : "",
      (a.reac || []).filter((r) => r !== "nada").map((r) => TESTO.REAC[r]).join(", "), [a.onde, a.lote ? "lote " + a.lote : ""].filter(Boolean).join(" · ")]);
  });

  let sh = ss.getSheetByName("Painel");
  if (!sh) sh = ss.insertSheet("Painel", 0);
  sh.clear(); sh.clearConditionalFormatRules();
  const W = 6, mat = rows.map((r) => { const c = r.cel.slice(0, W); while (c.length < W) c.push(""); return c; });
  sh.getRange(1, 1, mat.length, W).setValues(mat.map((r) => r.map((v) => v && typeof v === "object" ? "" : v))).setVerticalAlignment("middle").setWrap(true);
  mat.forEach((r, i) => r.forEach((v, j) => {
    if (!v || typeof v !== "object") return;
    const cel = sh.getRange(1 + i, 1 + j);
    if (v.f) cel.setFormula(v.f); else cel.setRichTextValue(SpreadsheetApp.newRichTextValue().setText(v.texto).setLinkUrl(v.link).build());
  }));
  rows.forEach((r, i) => {
    const lin = sh.getRange(1 + i, 1, 1, W);
    if (r.estilo === "titulo") lin.setFontWeight("bold").setFontColor("#656635").setFontSize(12);
    else if (r.estilo === "secao") lin.setFontWeight("bold").setFontColor("#F2F1F0").setBackground("#656635");
    else if (r.estilo === "cab") lin.setFontWeight("bold").setFontColor("#5E5A4C").setBackground("#F0ECDD");
    else if (r.estilo === "verm") lin.setFontWeight("bold").setBackground("#F7E4D9");
    else if (r.estilo === "amar") lin.setFontWeight("bold").setBackground("#FCEFD9");
    else if (r.estilo === "verde") lin.setFontWeight("bold").setBackground("#E3ECE7");
    if (r.estilo === "spark") sh.setRowHeight(1 + i, 36);
    if (!r.estilo && r.cel.length === 2) sh.getRange(1 + i, 1).setFontColor("#5E5A4C");
  });
  [170, 200, 210, 170, 170, 120].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  ss.setActiveSheet(sh); ss.moveActiveSheet(1);
}

/* ---------- apoio ---------- */
function tLer_() {
  const sh = tPlanilha_().getSheetByName("Registros"), v = sh.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < v.length; i++) {
    if (!v[i][0]) continue;
    let reg = null; try { reg = JSON.parse(v[i][4] || "{}"); } catch (e) { continue; }
    if (!reg || !reg.id) continue;
    out.push({ linha: i + 1, reg: reg, arq: String(v[i][5] || "") });
  }
  return out;
}
function tCfg_() { let c = {}; try { c = JSON.parse(PropertiesService.getScriptProperties().getProperty("CFG") || "{}"); } catch (e) {} return TESTO.cfgPadrao(c); }
function tJson_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function tPasta_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty("PASTA_ID");
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const it = DriveApp.getFoldersByName(T_PASTA);
  const p = it.hasNext() ? it.next() : DriveApp.createFolder(T_PASTA);
  props.setProperty("PASTA_ID", p.getId());
  return p;
}
function tPlanilha_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty("PLANILHA_ID");
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create(T_PLANILHA);
  const r = ss.getSheets()[0]; r.setName("Registros"); r.appendRow(T_CAB); r.setFrozenRows(1); r.getRange(1, 1, 1, T_CAB.length).setFontWeight("bold");
  [110, 100, 95, 420, 200, 80, 140].forEach((w, i) => r.setColumnWidth(i + 1, w));
  DriveApp.getFileById(ss.getId()).moveTo(tPasta_());
  props.setProperty("PLANILHA_ID", ss.getId());
  return ss;
}
