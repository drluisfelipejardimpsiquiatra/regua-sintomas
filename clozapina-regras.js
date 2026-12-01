/**
 * Clozapina · regras de monitorização (fonte única)
 * -------------------------------------------------
 * Usado por: clozapina.html (app do paciente), integracao/clozapina.gs (Apps Script: alarme imediato)
 * e integracao/nuvem/clozapina.js (rotina: PDF no V Saúde e lembretes).
 * No Apps Script, cole este arquivo como um segundo arquivo do projeto ("regras.gs").
 *
 * Limiares: bula brasileira (Leponex/ANVISA), escolhidos pelo médico em 01/12/2026.
 *   Leucócitos ≥ 3.500/mm³ e neutrófilos ≥ 2.000/mm³ ............ normal
 *   Leucócitos 3.000–3.499 ou neutrófilos 1.500–1.999 ............. vigilância: hemograma 2 vezes por semana
 *   Leucócitos < 3.000 ou neutrófilos < 1.500 ..................... suspender: não tomar, contato imediato, hemograma diário
 *   Eosinófilos > 3.000/mm³ ou plaquetas < 50.000/mm³ .............. suspender (bula)
 *   Queda de neutrófilos ≥ 1.500/mm³ em relação ao anterior, ainda na faixa normal: atenção (repetir antes)
 *
 * Calendário do hemograma (protocolo do consultório, mais rigoroso que a bula):
 *   semanal nas primeiras 26 semanas · quinzenal da semana 26 à 39 · mensal depois, por todo o tratamento.
 * Mudanças de regra: alterar só aqui e anotar a data no comentário.
 */
var CLOZ = (function () {
  var DIA = 86400000;

  var LIMIAR = { leucoNormal: 3500, leucoSuspender: 3000, neutroNormal: 2000, neutroSuspender: 1500, eosinoMax: 3000, plaqMin: 50000, quedaNeutro: 1500 };

  var NIVEL = {
    normal:    { ordem: 0, rotulo: "Normal" },
    atencao:   { ordem: 1, rotulo: "Atenção" },
    vigilancia:{ ordem: 2, rotulo: "Vigilância" },
    suspender: { ordem: 3, rotulo: "Suspender" }
  };

  function iso(d) { var x = new Date(d); return x.getFullYear() + "-" + ("0" + (x.getMonth() + 1)).slice(-2) + "-" + ("0" + x.getDate()).slice(-2); }
  function dataLocal(s) { var m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function somaDias(s, n) { var d = dataLocal(s); d.setDate(d.getDate() + n); return iso(d); }
  function difDias(a, b) { return Math.round((dataLocal(b) - dataLocal(a)) / DIA); }
  function brData(s) { return s ? s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4) : "—"; }
  function mil(n) { return n == null || isNaN(n) ? "—" : Math.round(n).toLocaleString("pt-BR"); }

  /** Classifica um hemograma. h = { leuco, neutro, eosino, plaq } em células/mm³; anterior = hemograma anterior (opcional). */
  function classificar(h, anterior) {
    var motivos = [], nivel = "normal";
    function sobe(n, m) { if (NIVEL[n].ordem > NIVEL[nivel].ordem) nivel = n; motivos.push(m); }
    var L = LIMIAR;
    if (h.leuco != null) {
      if (h.leuco < L.leucoSuspender) sobe("suspender", "Leucócitos " + mil(h.leuco) + " (abaixo de 3.000)");
      else if (h.leuco < L.leucoNormal) sobe("vigilancia", "Leucócitos " + mil(h.leuco) + " (entre 3.000 e 3.500)");
    }
    if (h.neutro != null) {
      if (h.neutro < L.neutroSuspender) sobe("suspender", "Neutrófilos " + mil(h.neutro) + " (abaixo de 1.500)");
      else if (h.neutro < L.neutroNormal) sobe("vigilancia", "Neutrófilos " + mil(h.neutro) + " (entre 1.500 e 2.000)");
    }
    if (h.eosino != null && h.eosino > L.eosinoMax) sobe("suspender", "Eosinófilos " + mil(h.eosino) + " (acima de 3.000)");
    if (h.plaq != null && h.plaq < L.plaqMin) sobe("suspender", "Plaquetas " + mil(h.plaq) + " (abaixo de 50.000)");
    if (anterior && anterior.neutro != null && h.neutro != null && anterior.neutro - h.neutro >= L.quedaNeutro && nivel === "normal")
      sobe("atencao", "Queda de neutrófilos de " + mil(anterior.neutro) + " para " + mil(h.neutro));
    if (h.neutro == null && h.leuco == null) motivos.push("Sem valores de leucócitos e neutrófilos");
    return { nivel: nivel, rotulo: NIVEL[nivel].rotulo, motivos: motivos };
  }

  /** Fase e intervalo do hemograma numa data, a partir do início da clozapina. */
  function fase(inicio, data) {
    if (!inicio) return { nome: "Mensal (início da clozapina não informado)", dias: 30, semana: null };
    var sem = Math.floor(difDias(inicio, data) / 7);
    if (sem < 26) return { nome: "Semanal (semana " + (sem + 1) + " de 26)", dias: 7, semana: sem };
    if (sem < 39) return { nome: "Quinzenal (até a semana 39)", dias: 14, semana: sem };
    return { nome: "Mensal (manutenção)", dias: 30, semana: sem };
  }

  /** Próximo hemograma. ultimo = { data, nivel }. Em vigilância: a cada 3 dias; em suspensão: diário até falar com o médico. */
  function proximoHemograma(inicio, ultimo, hoje) {
    hoje = hoje || iso(new Date());
    if (!ultimo) return { data: inicio && inicio > hoje ? inicio : hoje, motivo: "Hemograma inicial", atrasoDias: 0 };
    var f = fase(inicio, ultimo.data), dias = f.dias, motivo = f.nome;
    if (ultimo.nivel === "vigilancia") { dias = 3; motivo = "Vigilância: 2 vezes por semana"; }
    if (ultimo.nivel === "suspender") { dias = 1; motivo = "Suspensão: diário, conforme orientação do médico"; }
    if (ultimo.nivel === "atencao") { dias = Math.min(dias, 7); motivo = "Repetir em até 7 dias (queda importante)"; }
    var d = somaDias(ultimo.data, dias), atraso = difDias(d, hoje);
    return { data: d, motivo: motivo, atrasoDias: atraso > 0 ? atraso : 0 };
  }

  /**
   * Outros exames do protocolo. Cada item: semanas após o início em que é esperado, e repetição depois disso.
   * "Sob demanda" aparece no guia e no relatório, sem cobrança de atraso.
   */
  var EXAMES = [
    { id: "tropo", nome: "Troponina e PCR (proteína C reativa)", por: "Miocardite: risco maior nas primeiras 4 a 8 semanas", semanas: [0, 1, 2, 3, 4], depois: null },
    { id: "glic",  nome: "Glicemia de jejum e hemoglobina glicada", por: "Diabetes", semanas: [0, 12, 26], depois: 26 },
    { id: "lip",   nome: "Colesterol total, HDL, LDL e triglicerídeos", por: "Gordura no sangue", semanas: [0, 12], depois: 52 },
    { id: "fig",   nome: "TGO, TGP e gama-GT", por: "Fígado", semanas: [0, 12], depois: 52 },
    { id: "ecg",   nome: "Eletrocardiograma", por: "Coração", semanas: [0, 4], depois: 52 },
    { id: "nivel", nome: "Dosagem de clozapina e norclozapina no sangue", por: "Ajuste de dose", semanas: [6], depois: 52,
      obs: "Colher pela manhã, cerca de 12 horas depois da dose da noite, antes da dose da manhã. Repetir se parar ou começar a fumar, em infecção com febre, ao iniciar outro remédio ou se aparecerem efeitos fortes." },
    { id: "outro", nome: "Outro exame", por: "", semanas: [], depois: null }
  ];
  function exame(id) { for (var i = 0; i < EXAMES.length; i++) if (EXAMES[i].id === id) return EXAMES[i]; return null; }

  /** Agenda dos outros exames: para cada exame, a próxima data esperada e se está atrasado. feitos = { id: [datas ISO] }. */
  function agendaExames(inicio, feitos, hoje) {
    hoje = hoje || iso(new Date());
    var out = [];
    if (!inicio) return out;
    EXAMES.forEach(function (e) {
      if (!e.semanas.length && !e.depois) return;
      var datas = (feitos[e.id] || []).slice().sort();
      var marcos = e.semanas.map(function (s) { return somaDias(inicio, s * 7); });
      if (e.depois) { var ult = marcos.length ? marcos[marcos.length - 1] : inicio; for (var k = 1; k <= 40; k++) marcos.push(somaDias(ult, e.depois * 7 * k)); }
      // um marco é cumprido por um exame feito até 7 dias antes ou depois dele (até 3 dias nos semanais)
      // vale só o marco mais recente já vencido (sem cobrar o passado distante) ou o próximo futuro
      var tol = e.id === "tropo" ? 3 : 14, pend = null;
      function cumprido(m, i) { return datas.some(function (d) { return Math.abs(difDias(m, d)) <= tol || (i === 0 && d <= m) || d > m; }); }
      var passados = marcos.filter(function (m) { return m <= hoje; }), futuros = marcos.filter(function (m) { return m > hoje; });
      if (passados.length && !cumprido(passados[passados.length - 1], passados.length - 1)) pend = passados[passados.length - 1];
      else for (var i = 0; i < futuros.length && !pend; i++) if (!datas.some(function (d) { return Math.abs(difDias(futuros[i], d)) <= tol; })) pend = futuros[i];
      if (!pend) return;
      if (!e.depois && difDias(marcos[marcos.length - 1], hoje) > 28) return; // série curta já encerrada
      var atraso = difDias(pend, hoje) - tol;
      out.push({ id: e.id, nome: e.nome, por: e.por, data: pend, atrasoDias: atraso > 0 ? atraso : 0, ultimo: datas.length ? datas[datas.length - 1] : null });
    });
    return out.sort(function (a, b) { return a.data < b.data ? -1 : 1; });
  }

  /**
   * Sintomas e sinais. nivel: "ps" (pronto-socorro agora), "hoje" (contato no mesmo dia), "consulta" (anotar e conversar).
   * semanas: só vale como urgente até essa semana de tratamento (miocardite).
   */
  var SINTOMAS = [
    { id: "febre", nome: "Febre (38 °C ou mais)", nivel: "ps", alerta: "Febre em quem usa clozapina pede hemograma no mesmo dia." },
    { id: "garganta", nome: "Dor de garganta ou feridas na boca", nivel: "ps", alerta: "Pode ser sinal de queda das defesas: hemograma no mesmo dia." },
    { id: "infec", nome: "Gripe forte, ardência para urinar ou outra infecção", nivel: "hoje", alerta: "Infecção pode baixar as defesas e também aumentar o nível de clozapina no sangue." },
    { id: "peito", nome: "Dor no peito ou falta de ar", nivel: "ps", alerta: "Precisa de avaliação no pronto-socorro hoje (coração)." },
    { id: "palpi", nome: "Coração disparado mesmo em repouso", nivel: "hoje", alerta: "Coração acelerado em repouso precisa ser avaliado, principalmente nos primeiros 2 meses." },
    { id: "barriga", nome: "Dor ou inchaço forte na barriga, ou vômitos", nivel: "ps", alerta: "Pode ser intestino parado: pronto-socorro hoje." },
    { id: "semevac", nome: "3 dias ou mais sem evacuar", nivel: "hoje", alerta: "Intestino preso com clozapina pode ser grave. Avise hoje." },
    { id: "convul", nome: "Convulsão, desmaio ou abalos fortes no corpo", nivel: "ps", alerta: "Pronto-socorro agora." },
    { id: "sono", nome: "Sonolência muito forte, confusão, fala enrolada", nivel: "hoje", alerta: "Pode ser dose ou nível alto no sangue." },
    { id: "fumo", nome: "Parei de fumar ou mudei muito o quanto fumo", nivel: "hoje", alerta: "Parar de fumar pode dobrar o nível de clozapina em poucos dias. Avise antes de mudar, se puder." },
    { id: "pele", nome: "Pele ou olhos amarelados, urina escura", nivel: "hoje", alerta: "Pode ser o fígado: avise hoje." },
    { id: "constip", nome: "Intestino mais preso que o normal", nivel: "consulta" },
    { id: "saliva", nome: "Muita saliva (principalmente à noite)", nivel: "consulta" },
    { id: "tontura", nome: "Tontura ao levantar", nivel: "consulta" },
    { id: "xixi", nome: "Perder xixi à noite", nivel: "consulta" },
    { id: "azia", nome: "Azia, refluxo ou enjoo", nivel: "consulta" },
    { id: "fome", nome: "Muita fome, ganho de peso", nivel: "consulta" },
    { id: "sede", nome: "Muita sede e urinar muito", nivel: "hoje", alerta: "Pode ser açúcar alto no sangue." },
    { id: "calor", nome: "Febre leve nas primeiras semanas, sem outro sintoma", nivel: "hoje", alerta: "Comum no início, mas precisa de hemograma e, às vezes, troponina." }
  ];
  function sintoma(id) { for (var i = 0; i < SINTOMAS.length; i++) if (SINTOMAS[i].id === id) return SINTOMAS[i]; return null; }

  /** Gravidade de uma lista de sintomas: "ps" > "hoje" > "consulta" > null. */
  function gravidadeSintomas(ids) {
    var ordem = { ps: 3, hoje: 2, consulta: 1 }, max = null;
    (ids || []).forEach(function (id) { var s = sintoma(id); if (s && (!max || ordem[s.nivel] > ordem[max])) max = s.nivel; });
    return max;
  }

  /** Lê valores de um texto de laudo (PDF com texto). Heurística: o paciente sempre confirma. */
  function lerLaudo(texto) {
    var t = String(texto || "").replace(/ /g, " ");
    var linhas = t.split(/\n+/);
    function numeros(s) {
      var out = [], re = /(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)/g, m;
      while ((m = re.exec(s))) { var v = m[1]; out.push(v.indexOf(".") > 0 && /\.\d{3}$/.test(v) ? Number(v.replace(/\./g, "")) : Number(v.replace(",", "."))); }
      return out;
    }
    // valor absoluto plausível numa linha: maior número entre lo e hi; aceita 10³/µL (ex.: 6,5 → 6.500)
    function absoluto(linha, lo, hi) {
      var ns = numeros(linha.replace(/\d+(?:,\d+)?\s*%/g, " ")), best = null;
      ns.forEach(function (n) {
        var v = n;
        if (v > 0 && v < 100 && /10\^?3|10³|mil\/|x ?10|\/nL/i.test(linha)) v = v * 1000;
        if (v >= lo && v <= hi && (best == null)) best = v;
      });
      return best;
    }
    function acha(re, lo, hi) {
      for (var i = 0; i < linhas.length; i++) if (re.test(linhas[i])) {
        var v = absoluto(linhas[i], lo, hi);
        if (v == null && linhas[i + 1]) v = absoluto(linhas[i + 1], lo, hi);
        if (v != null) return v;
      }
      return null;
    }
    var r = {};
    r.leuco = acha(/leuc[oó]cito|gl[oó]bulos brancos|\bWBC\b/i, 500, 60000);
    r.neutro = acha(/neutr[oó]filos(?!.*(bast|seg))|\bANC\b|neutr[oó]filos totais/i, 0, 40000);
    var seg = acha(/segmentad/i, 0, 40000), bast = acha(/bast[oõ]/i, 0, 10000);
    if (r.neutro == null && seg != null) r.neutro = seg + (bast || 0);
    r.eosino = acha(/eosin[oó]filo/i, 0, 20000);
    var p = null;
    for (var i = 0; i < linhas.length && p == null; i++) if (/plaqueta|\bPLT\b/i.test(linhas[i])) {
      numeros(linhas[i].replace(/\d+(?:,\d+)?\s*%/g, " ")).forEach(function (n) { if (p != null) return; if (n >= 10000 && n <= 1500000) p = n; else if (n >= 10 && n <= 1500 && /10\^?3|10³|mil/i.test(linhas[i])) p = n * 1000; });
    }
    r.plaq = p;
    var dm = t.match(/(?:colet|recebid|data d[ae] colet)[^\d]{0,30}(\d{2})\/(\d{2})\/(\d{2,4})/i) || t.match(/(\d{2})\/(\d{2})\/(20\d{2})/);
    if (dm) { var y = dm[3].length === 2 ? "20" + dm[3] : dm[3]; r.data = y + "-" + dm[2] + "-" + dm[1]; }
    return r;
  }

  return { LIMIAR: LIMIAR, NIVEL: NIVEL, EXAMES: EXAMES, SINTOMAS: SINTOMAS, exame: exame, sintoma: sintoma,
    classificar: classificar, fase: fase, proximoHemograma: proximoHemograma, agendaExames: agendaExames,
    gravidadeSintomas: gravidadeSintomas, lerLaudo: lerLaudo, iso: iso, somaDias: somaDias, difDias: difDias, brData: brData, mil: mil };
})();
if (typeof module !== "undefined" && module.exports) module.exports = CLOZ;
