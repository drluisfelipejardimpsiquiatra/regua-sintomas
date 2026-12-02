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
