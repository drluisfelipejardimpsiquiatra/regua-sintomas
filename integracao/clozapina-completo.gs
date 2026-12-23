// ARQUIVO GERADO por integracao/montar-clozapina-completo.sh: não editar aqui.
// Fontes: clozapina-regras.js + integracao/clozapina.gs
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

  /** Data do cadastro no app, tirada da Observação da aba Pacientes ("link de 01/12/2026 · …"). null se não houver. */
  function dataCadastro(obs) { var m = String(obs || "").match(/link de (\d{1,2})\/(\d{1,2})\/(\d{4})/i); return m ? m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2) : null; }

  /** Próximo hemograma. ultimo = { data, nivel }. Em vigilância: a cada 3 dias; em suspensão: diário até falar com o médico.
   *  Sem nenhum exame: com "cadastro" (AAAA-MM-DD), o atraso conta desde o cadastro no app, ou desde o início da clozapina se for depois (23/12/2026).
   *  O app do paciente não passa "cadastro": lá o primeiro exame aparece como "hoje", sem atraso. */
  function proximoHemograma(inicio, ultimo, hoje, cadastro) {
    hoje = hoje || iso(new Date());
    if (!ultimo) {
      var desde = inicio && inicio > hoje ? inicio : cadastro ? (inicio && inicio > cadastro ? inicio : cadastro) : hoje;
      return { data: desde, motivo: "Hemograma inicial", atrasoDias: Math.max(0, difDias(desde, hoje)) };
    }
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

  /** Corrige trocas comuns da leitura de foto (OCR): letras no meio de números, espaços dentro de milhares. */
  function normalizarOcr(t) {
    return t.split("\n").map(function (l) {
      return l
        .replace(/(\d)[oOQ](?=[\d.,\s/]|$)/g, "$10").replace(/(\d)[oOQ](?=[\d.,\s/]|$)/g, "$10")
        .replace(/(\d[.,])([oO0]{3})(?![A-Za-z])/g, function (m, p, z) { return p + "000"; })
        .replace(/(\d[.,])[oO](?=[\doO])/g, "$10").replace(/(\d[.,]\d)[oO](?=[\doO])/g, "$10").replace(/(\d[.,]\d\d)[oO](?![A-Za-z])/g, "$10")
        .replace(/(^|[\s(])[oO](?=[.,]?\d)/g, "$10")
        .replace(/(\s)[oO](?=\s+(\/|mm|[aà]\s|%))/g, "$10")
        .replace(/(\d)[lI|!](?=\d)/g, "$11").replace(/(^|[\s(])[lI|](?=[.,]?\d)/g, "$11")
        .replace(/(\d)[sS](?=\d)/g, "$15")
        .replace(/(\d)\s*([.,])\s*(\d{3})(?!\d)/g, "$1$2$3")
        .replace(/(\b\d{1,3})\s(\d{3})(?=\s*(\/|mm|mil|$|\s))/g, "$1.$2")
        .replace(/mm[3³*°]|mm\^3/gi, "mm³");
    }).join("\n");
  }

  /** Lê valores de um texto de laudo (PDF com texto). Heurística: o paciente sempre confirma. */
  function lerLaudo(texto, opc) {
    var t = String(texto || "").replace(/ /g, " ");
    if (opc && opc.ocr) t = normalizarOcr(t);
    var linhas = t.split(/\n+/);
    // números da linha: "3.550" e "236.000" são milhares; "4,32" e "1.16" são decimais
    var UNID_MIL = /10\s*[\^'*³3º°]|1[89][º°*']|\/\s*[uµ][lLt]|mil\/|x ?10|\/nL/i;
    function tokens(s) {
      var out = [], re = /(\d{1,3}(?:\.\d{3})+(?!\d)|\d+[.,]\d{1,2}(?!\d)|\d+)/g, m;
      while ((m = re.exec(s))) {
        var v = m[1], mil = /^\d{1,3}(\.\d{3})+$/.test(v);
        out.push({ n: mil ? Number(v.replace(/\./g, "")) : Number(v.replace(",", ".")), dec: !mil && /[.,]/.test(v) });
      }
      return out;
    }
    function numeros(s) { return tokens(s).map(function (x) { return x.n; }); }
    // valor absoluto plausível numa linha: o primeiro entre lo e hi; em 10³/µL, decimal vira milhar (4,32 → 4.320)
    function absoluto(linha, lo, hi) {
      var ts = tokens(linha.replace(/\d+(?:[.,]\d+)?\s*%/g, " ")), best = null, mil = UNID_MIL.test(linha);
      ts.forEach(function (x) {
        var v = x.n;
        if (mil && x.dec && v > 0 && v < 100) v = Math.round(v * 1000);
        else if (mil && !x.dec && v < 100) return; // em 10³/µL, inteiro pequeno não é contagem (ex.: "%" lido como "4")
        if (v >= lo && v <= hi && best == null) best = v;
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
    // nomes tolerantes a erros de leitura de foto ("Leucócito", "Segmentado", "Ba", "Eosinófio", "Plag")
    var RE = {
      leuco: /l[eo]u[cç]|gl[oó]bulos brancos|\bWBC\b/i,
      neutro: /[nm]eutr[oó0]fi[lt][oa]s?(?!.*(bast|seg))|\bANC\b/i,
      seg: /seg[mn]en|segm/i,
      bast: /bast|\bba\b(?!s)/i,
      eosino: /eos[il1]n|eos[oó]/i,
      plaq: /pla[qgu][ue]?|\bPLT\b/i
    };
    // porcentagem da linha (ex.: "61 %", "61,0%")
    function pct(re) {
      for (var i = 0; i < linhas.length; i++) if (re.test(linhas[i])) {
        var m = linhas[i].match(/(\d{1,2}(?:,\d)?)\s*%/);
        if (m) return Number(m[1].replace(",", "."));
      }
      return null;
    }
    var r = {};
    r.leuco = acha(RE.leuco, 500, 60000);
    // conferência do total de leucócitos pela fórmula: absoluto ÷ % de cada célula e soma dos absolutos
    var FORM = [RE.seg, RE.bast, RE.eosino, /bas[oó]f|\bbas[oó](?![a-z])/i, /inf[oó]c|linf/i, /mon[oó]/i];
    var abs = FORM.map(function (re) { return acha(re, 0, 40000); }), pcs = FORM.map(pct);
    var estim = [];
    abs.forEach(function (a, i) { if (a != null && pcs[i] != null && pcs[i] >= 10) estim.push(a / pcs[i] * 100); });
    if (estim.length >= 2) {
      estim.sort(function (a, b) { return a - b; });
      var est = estim[Math.floor(estim.length / 2)];
      var soma = abs.every(function (a) { return a != null; }) ? abs.reduce(function (x, y) { return x + y; }, 0) : null;
      if (r.leuco == null || Math.abs(r.leuco - est) > 0.025 * est) {
        // o total lido não bate com a fórmula: usa a soma (se coerente) ou a estimativa, e pede conferência
        if (soma != null && Math.abs(soma - est) <= 0.025 * est) r.leuco = soma;
        else if (r.leuco == null) r.leuco = Math.round(est / 10) * 10;
        r.confira = true;
      }
    }
    r.neutro = acha(RE.neutro, 0, 40000);
    var seg = acha(RE.seg, 0, 40000), bast = acha(RE.bast, 0, 10000);
    var pSeg = pct(RE.seg), pBast = pct(RE.bast), pNeutro = pct(RE.neutro), pEos = pct(RE.eosino);
    // sem o absoluto, calcula pela porcentagem × leucócitos
    if (r.leuco) {
      if (seg == null && pSeg != null) seg = Math.round(r.leuco * pSeg / 100);
      if (bast == null && pBast != null) bast = Math.round(r.leuco * pBast / 100);
      if (r.neutro == null && seg == null && pNeutro != null) r.neutro = Math.round(r.leuco * pNeutro / 100);
    }
    if (r.neutro == null && seg != null) r.neutro = seg + (bast || 0);
    r.eosino = acha(RE.eosino, 0, 20000);
    if (r.eosino == null && r.leuco && pEos != null) r.eosino = Math.round(r.leuco * pEos / 100);
    // checagem cruzada: absoluto deve bater com % × leucócitos (diferença > 15% → conferir com atenção)
    var pN = pNeutro != null ? pNeutro : (pSeg != null ? pSeg + (pBast || 0) : null);
    if (r.leuco && r.neutro != null && pN != null && Math.abs(r.neutro - r.leuco * pN / 100) > 0.15 * r.leuco * pN / 100) r.confira = true;
    // neutrófilos muito baixos em relação aos leucócitos, ou maiores que eles: conferir
    if (r.leuco && r.neutro != null && (r.neutro < 0.1 * r.leuco || r.neutro > r.leuco)) r.confira = true;
    var p = null;
    for (var i = 0; i < linhas.length && p == null; i++) if (RE.plaq.test(linhas[i])) {
      numeros(linhas[i].replace(/\d+(?:,\d+)?\s*%/g, " ")).forEach(function (n) { if (p != null) return; if (n >= 10000 && n <= 1500000) p = n; else if (n >= 10 && n <= 1500 && (UNID_MIL.test(linhas[i]) || /mil/i.test(linhas[i]))) p = n * 1000; });
    }
    r.plaq = p;
    var dm = t.match(/(?:colet|recebid|data d[ae] colet)[^\d]{0,30}(\d{2})\/(\d{2})\/(\d{2,4})/i) || t.match(/(\d{2})\/(\d{2})\/(20\d{2})/);
    if (dm) { var y = dm[3].length === 2 ? "20" + dm[3] : dm[3]; r.data = y + "-" + dm[2] + "-" + dm[1]; }
    return r;
  }

  return { LIMIAR: LIMIAR, NIVEL: NIVEL, EXAMES: EXAMES, SINTOMAS: SINTOMAS, exame: exame, sintoma: sintoma,
    classificar: classificar, fase: fase, dataCadastro: dataCadastro, proximoHemograma: proximoHemograma, agendaExames: agendaExames,
    gravidadeSintomas: gravidadeSintomas, lerLaudo: lerLaudo, normalizarOcr: normalizarOcr, iso: iso, somaDias: somaDias, difDias: difDias, brData: brData, mil: mil };
})();
if (typeof module !== "undefined" && module.exports) module.exports = CLOZ;

/**
 * Minha clozapina · recebimento (Apps Script, app da Web)
 * -------------------------------------------------------
 * Recebe os envios do app do paciente (clozapina.html):
 *   - devolve ao app o histórico de números do próprio código (tipo "historico"), para o gráfico;
 *   - guarda a foto/PDF do exame no Drive do médico (pasta "Clozapina · exames"), com o nome
 *     CZ_<código>_<data da coleta>_<tipo>_<hora>.jpg|pdf: sem nome nem CPF;
 *   - grava uma linha na planilha "Clozapina · registros" (aba Registros);
 *   - reclassifica o hemograma pelas regras (regras.gs = cópia de clozapina-regras.js), sem confiar no celular;
 *   - manda e-mail NA HORA ao médico quando há alarme (suspender, vigilância, queda importante, sintoma grave), 24 horas por dia.
 * Todo dia às 7h, lembretesDiarios() manda por e-mail a lista de hemogramas e exames atrasados ou para os próximos 3 dias.
 * A aba "Painel" (uma linha por paciente, urgentes no topo, minigráficos de leucócitos e neutrófilos) é refeita a cada envio e às 7h;
 * para refazer na hora, rode atualizarPainel no editor.
 *
 * A rotina do Claude (integracao/nuvem/clozapina.js) lê esta planilha, confere a leitura dos números
 * e anexa o relatório com gráfico e os laudos no V Saúde.
 * Instalação: integracao/COMO-INSTALAR-CLOZAPINA.md
 */

const PASTA_NOME = "Clozapina · exames";
const PLANILHA_NOME = "Clozapina · registros";
const MAX_B64 = 9 * 1024 * 1024; // ~6,5 MB de arquivo
const CAB_REG = ["Recebido em", "Código", "Tipo", "Data", "Dados (JSON)", "Classificação", "Arquivo (Drive)", "Status V Saúde", "Conferência"];
const CAB_PAC = ["Código", "ID V Saúde", "Nome", "Início da clozapina", "Ativo", "Observação"];

/** Rodar UMA vez: cria pasta, planilha e o gatilho diário das 7h. */
function instalar() {
  const pasta = pasta_(), ss = planilha_();
  ScriptApp.getProjectTriggers().forEach((t) => { if (t.getHandlerFunction() === "lembretesDiarios") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("lembretesDiarios").timeBased().everyDays(1).atHour(7).inTimezone("America/Sao_Paulo").create();
  Logger.log("Instalado. Pasta: " + pasta.getName() + " · Planilha: " + ss.getUrl() + " · Lembrete diário às 7h. Agora publique como app da Web.");
}

function doGet() { return json_({ ok: true, servico: "clozapina" }); }

function doPost(e) {
  try {
    const j = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const c = String(j.c || "").toUpperCase();
    if (!/^[A-Z0-9]{6,16}$/.test(c)) return json_({ ok: false, erro: "codigo" });
    if (j.tipo === "historico") return json_(historico_(c));
    if (["hemograma", "exame", "registro"].indexOf(j.tipo) < 0) return json_({ ok: false, erro: "tipo" });
    const d = String(j.data || "");
    if (!/^\d{4}-\d\d-\d\d$/.test(d)) return json_({ ok: false, erro: "data" });

    // arquivo
    let arqId = "";
    if (j.arquivo && j.arquivo.b64) {
      const b64 = String(j.arquivo.b64);
      if (b64.length > MAX_B64) return json_({ ok: false, erro: "tamanho" });
      const bytes = Utilities.base64Decode(b64);
      const jpg = bytes[0] === -1 && bytes[1] === -40, pdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
      if (!jpg && !pdf) return json_({ ok: false, erro: "formato" });
      const hora = Utilities.formatDate(new Date(), "America/Sao_Paulo", "HHmmss");
      const tipoArq = j.tipo === "hemograma" ? "hemograma" : String(j.exame || "exame").replace(/[^a-z]/g, "");
      const nome = "CZ_" + c + "_" + d + "_" + tipoArq + "_" + hora + (jpg ? ".jpg" : ".pdf");
      arqId = pasta_().createFile(Utilities.newBlob(bytes, jpg ? "image/jpeg" : "application/pdf", nome)).getId();
    }

    const ss = planilha_(), sh = ss.getSheetByName("Registros");
    const pac = paciente_(c);
    const inicio = (pac && pac.inicio) || (/^\d{4}-\d\d-\d\d$/.test(j.i || "") ? j.i : null);
    let dados = {}, classe = "", alarme = null;

    if (j.tipo === "hemograma") {
      const v = j.valores || {};
      const h = { leuco: num_(v.leuco), neutro: num_(v.neutro), eosino: num_(v.eosino), plaq: num_(v.plaq) };
      const ant = hemogramaAnterior_(sh, c, d);
      const cls = CLOZ.classificar(h, ant);
      // exame antigo (mais de 30 dias, ou mais de 14 com outro mais novo já enviado): histórico, sem alarme
      const hojeIso = Utilities.formatDate(new Date(), "America/Sao_Paulo", "yyyy-MM-dd"), idade = CLOZ.difDias(d, hojeIso);
      const antigo = idade > 30 || (idade > 14 && temMaisNovo_(sh, c, d));
      dados = { leuco: h.leuco, neutro: h.neutro, eosino: h.eosino, plaq: h.plaq, leitura: ["pdf", "foto"].indexOf(j.leitura) >= 0 ? j.leitura : "manual", inicio: inicio, antigo: antigo };
      classe = cls.nivel;
      if (cls.nivel !== "normal" && !antigo) alarme = { nivel: cls.nivel, titulo: cls.rotulo.toUpperCase(), linhas: cls.motivos };
    } else if (j.tipo === "exame") {
      const ex = CLOZ.exame(j.exame) ? j.exame : "outro";
      dados = { exame: ex, texto: String(j.texto || "").slice(0, 200) };
      classe = ex;
    } else {
      const sint = (Array.isArray(j.sintomas) ? j.sintomas : []).filter((s) => CLOZ.sintoma(s)).slice(0, 30);
      dados = { peso: num_(j.peso), cintura: num_(j.cintura), pa: String(j.pa || "").slice(0, 7), fc: num_(j.fc), temp: num_(j.temp),
        sintomas: sint, evac: j.evac || null, adesao: j.adesao || null, fumo: j.fumo || null, obs: String(j.obs || "").slice(0, 500), semana: num_(j.semana) };
      let grav = CLOZ.gravidadeSintomas(sint);
      if (dados.fc != null && dados.fc >= 120 && grav !== "ps") grav = "hoje";
      if (dados.temp != null && dados.temp >= 38) grav = "ps";
      if (sint.indexOf("palpi") >= 0 && dados.semana != null && dados.semana < 8) grav = "ps";
      classe = grav || "sem alarme";
      if (grav === "ps" || grav === "hoje")
        alarme = { nivel: grav, titulo: grav === "ps" ? "SINTOMA GRAVE" : "AVISAR HOJE",
          linhas: sint.map((s) => CLOZ.sintoma(s)).filter((s) => s.nivel !== "consulta").map((s) => s.nome)
            .concat(dados.fc >= 120 ? ["Frequência cardíaca " + dados.fc] : []).concat(dados.temp >= 38 ? ["Temperatura " + dados.temp] : [])
            .concat(dados.adesao === "2+" ? ["Ficou 2 dias ou mais sem tomar"] : []).concat(dados.obs ? ["Obs.: " + dados.obs] : []) };
    }

    sh.appendRow([new Date(), c, j.tipo, d, JSON.stringify(dados), classe, arqId, "", ""]);
    if (alarme) avisar_(c, pac, j, d, dados, alarme, arqId);
    try { atualizarPainel(); } catch (e) {} // o painel nunca impede o recebimento
    return json_({ ok: true, classificacao: classe });
  } catch (err) {
    return json_({ ok: false, erro: "falha" });
  }
}

/**
 * Histórico do próprio paciente, para o gráfico do app (sobrevive a troca de celular e limpeza do navegador).
 * Só para código ativo na aba Pacientes. Devolve datas e números: nunca nome, ID, observações, sintomas ou link de laudo.
 * Mesma data enviada mais de uma vez: vale o último envio.
 */
function historico_(c) {
  const pac = paciente_(c);
  if (!pac || !pac.ativo) return { ok: false, erro: "cadastro" };
  const hemo = {}, regs = {}, exames = {};
  planilha_().getSheetByName("Registros").getDataRange().getValues().slice(1).forEach((r) => {
    if (String(r[1]).trim().toUpperCase() !== c) return;
    let x; try { x = JSON.parse(r[4] || "{}"); } catch (e) { return; }
    const d = iso_(r[3]);
    if (r[2] === "hemograma") hemo[d] = { d: d, leuco: x.leuco, neutro: x.neutro, eosino: x.eosino, plaq: x.plaq, nivel: String(r[5]), conf: String(r[8] || "").charAt(0) === "⚠" };
    else if (r[2] === "exame") { const l = exames[x.exame] = exames[x.exame] || []; if (l.indexOf(d) < 0) l.push(d); }
    else if (r[2] === "registro" && x.peso) regs[d] = { d: d, kg: x.peso, cin: x.cintura };
  });
  const lista = (o) => Object.keys(o).sort().map((k) => o[k]);
  return { ok: true, inicio: pac.inicio, hemo: lista(hemo), exames: exames, regs: lista(regs) };
}

function avisar_(c, pac, j, d, dados, alarme, arqId) {
  const quem = pac && pac.nome ? pac.nome : (j.n || "paciente") + " (código " + c + ", ainda sem cadastro na aba Pacientes)";
  const assunto = (alarme.nivel === "suspender" || alarme.nivel === "ps" ? "🔴 " : "🟠 ") + "Clozapina · " + alarme.titulo + " · " + quem;
  const corpo = [
    "Paciente: " + quem + (pac && pac.idVs ? "\nV Saúde: https://app.vsaude.com.br/patient/" + pac.idVs : ""),
    "Envio: " + (j.tipo === "hemograma" ? "hemograma" : "registro de sintomas") + " · data " + CLOZ.brData(d),
    "",
    alarme.linhas.join("\n"),
    j.tipo === "hemograma" ? "\nLeucócitos " + CLOZ.mil(dados.leuco) + " · Neutrófilos " + CLOZ.mil(dados.neutro) + (dados.eosino != null ? " · Eosinófilos " + CLOZ.mil(dados.eosino) : "") + (dados.plaq != null ? " · Plaquetas " + CLOZ.mil(dados.plaq) : "") + "\nNúmeros " + ({ pdf: "lidos do PDF e confirmados pelo paciente", foto: "lidos da foto e confirmados pelo paciente" }[dados.leitura] || "digitados pelo paciente") + ": conferir no laudo." : "",
    arqId ? "Laudo: https://drive.google.com/file/d/" + arqId + "/view" : "Sem laudo anexado.",
    "",
    alarme.nivel === "suspender" ? "O app orientou o paciente a NÃO tomar a próxima dose e a falar com o consultório agora." : "",
    alarme.nivel === "ps" ? "O app orientou o paciente a procurar o pronto-socorro e avisar o consultório." : "",
    "Rascunho para o paciente/família: veja a skill secretaria-clinica. Nenhuma mensagem foi enviada ao paciente."
  ].filter((x) => x !== "").join("\n");
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), assunto, corpo);
}

/** Todo dia às 7h: hemogramas e exames atrasados ou para os próximos 3 dias. */
function lembretesDiarios() {
  try { atualizarPainel(); } catch (e) {}
  const ss = planilha_(), regs = ss.getSheetByName("Registros").getDataRange().getValues().slice(1);
  const hoje = Utilities.formatDate(new Date(), "America/Sao_Paulo", "yyyy-MM-dd");
  const atrasados = [], proximos = [], exames = [];
  pacientes_().filter((p) => p.ativo).forEach((p) => {
    const meus = regs.filter((r) => String(r[1]).toUpperCase() === p.codigo);
    const hemos = meus.filter((r) => r[2] === "hemograma").map((r) => ({ data: iso_(r[3]), nivel: String(r[5]) })).sort((a, b) => a.data < b.data ? -1 : 1);
    const prox = CLOZ.proximoHemograma(p.inicio, hemos[hemos.length - 1] || null, hoje, p.cadastro);
    const lin = p.nome + " · " + prox.motivo + " · último " + (hemos.length ? CLOZ.brData(hemos[hemos.length - 1].data) + " (" + hemos[hemos.length - 1].nivel + ")" : "nenhum");
    if (prox.atrasoDias > 0) atrasados.push("• " + lin + " · ATRASADO " + prox.atrasoDias + " dia(s)");
    else if (CLOZ.difDias(hoje, prox.data) <= 3) proximos.push("• " + lin + " · até " + CLOZ.brData(prox.data));
    const feitos = {};
    meus.filter((r) => r[2] === "exame").forEach((r) => { const x = JSON.parse(r[4] || "{}").exame; (feitos[x] = feitos[x] || []).push(iso_(r[3])); });
    CLOZ.agendaExames(p.inicio, feitos, hoje).filter((a) => a.atrasoDias > 0).forEach((a) => exames.push("• " + p.nome + " · " + a.nome + " (previsto " + CLOZ.brData(a.data) + ")"));
  });
  if (!atrasados.length && !proximos.length && !exames.length) return;
  const corpo = [
    atrasados.length ? "HEMOGRAMA ATRASADO\n" + atrasados.join("\n") : "",
    proximos.length ? "HEMOGRAMA NOS PRÓXIMOS 3 DIAS\n" + proximos.join("\n") : "",
    exames.length ? "OUTROS EXAMES DO PROTOCOLO PENDENTES\n" + exames.join("\n") : "",
    "Planilha: " + ss.getUrl()
  ].filter(Boolean).join("\n\n");
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "Clozapina · lembretes de " + CLOZ.brData(hoje) + (atrasados.length ? " · " + atrasados.length + " atrasado(s)" : ""), corpo);
}

/* ---------- Painel: a central dos pacientes em uso de clozapina ---------- */
const CAB_PAINEL = ["Situação", "Paciente", "Semana", "Ritmo do hemograma", "Último hemograma", "Leucócitos", "Neutrófilos",
  "Leucócitos (evolução)", "Neutrófilos (evolução)", "Próximo hemograma", "Sintomas (últimos 14 dias)", "Peso", "Outros exames pendentes", "Laudo", "V Saúde"];
function atualizarPainel() {
  const ss = planilha_(), hoje = Utilities.formatDate(new Date(), "America/Sao_Paulo", "yyyy-MM-dd");
  // separadores de fórmula conforme o idioma da planilha (pt-BR: ";" entre argumentos e "\" entre colunas de matriz)
  const ingles = /^(en|ja|zh|ko|th|he|hi)/i.test(String(ss.getSpreadsheetLocale() || "pt_BR"));
  const SEP = ingles ? "," : ";", COL = ingles ? "," : "\\";
  const regs = ss.getSheetByName("Registros").getDataRange().getValues().slice(1).map((r) => {
    let d = {}; try { d = JSON.parse(r[4] || "{}"); } catch (e) {}
    return { codigo: String(r[1]).toUpperCase(), tipo: r[2], data: iso_(r[3]), dados: d, classe: String(r[5] || ""), arq: String(r[6] || "") };
  });
  const linhas = pacientes_().filter((p) => p.ativo).map((p) => {
    const meus = regs.filter((r) => r.codigo === p.codigo);
    const hemos = meus.filter((r) => r.tipo === "hemograma").sort((a, b) => a.data < b.data ? -1 : 1);
    const u = hemos[hemos.length - 1] || null;
    const prox = CLOZ.proximoHemograma(p.inicio, u ? { data: u.data, nivel: u.classe } : null, hoje, p.cadastro);
    const sem = p.inicio ? Math.floor(CLOZ.difDias(p.inicio, hoje) / 7) + 1 : "";
    const fase = p.inicio ? CLOZ.fase(p.inicio, hoje).nome : "início não informado";
    // sintomas dos últimos 14 dias, do mais grave
    const sint = meus.filter((r) => r.tipo === "registro" && CLOZ.difDias(r.data, hoje) <= 14);
    const grav = sint.some((r) => r.classe === "ps") ? "ps" : sint.some((r) => r.classe === "hoje") ? "hoje" : sint.some((r) => r.classe === "consulta") ? "consulta" : "";
    const nomesSint = [];
    sint.forEach((r) => (r.dados.sintomas || []).forEach((id) => { const x = CLOZ.sintoma(id); if (x && nomesSint.indexOf(x.nome) < 0) nomesSint.push(x.nome); }));
    const pesos = meus.filter((r) => r.tipo === "registro" && r.dados.peso).sort((a, b) => a.data < b.data ? -1 : 1);
    let peso = "";
    if (pesos.length) {
      const a = pesos[0].dados.peso, z = pesos[pesos.length - 1].dados.peso;
      peso = String(z).replace(".", ",") + " kg" + (pesos.length > 1 ? " (" + (z - a >= 0 ? "+" : "") + (z - a).toFixed(1).replace(".", ",") + " desde " + CLOZ.brData(pesos[0].data).slice(0, 5) + ")" : "");
    }
    const feitos = {};
    meus.filter((r) => r.tipo === "exame").forEach((r) => (feitos[r.dados.exame] = feitos[r.dados.exame] || []).push(r.data));
    const pend = CLOZ.agendaExames(p.inicio, feitos, hoje).filter((a) => a.atrasoDias > 0).map((a) => ({ tropo: "Troponina/PCR", glic: "Glicemia/HbA1c", lip: "Lipídios", fig: "TGO/TGP", ecg: "ECG", nivel: "Nível sérico" })[a.id] || a.nome);
    // situação e prioridade (menor = mais urgente)
    let sit, prio;
    if (u && u.classe === "suspender" && !u.dados.antigo) { sit = "🔴 SUSPENDER"; prio = 0; }
    else if (grav === "ps") { sit = "🔴 SINTOMA GRAVE"; prio = 1; }
    else if (u && u.classe === "vigilancia" && !u.dados.antigo) { sit = "🟠 VIGILÂNCIA"; prio = 2; }
    else if (prox.atrasoDias > 0) { sit = (u ? "🟠 ATRASADO " : "🟠 SEM EXAME ") + prox.atrasoDias + "d"; prio = 3; }
    else if (grav === "hoje" || (u && u.classe === "atencao")) { sit = "🟡 ATENÇÃO"; prio = 4; }
    else if (!u) { sit = "⚪ SEM EXAME"; prio = 5; }
    else { sit = "🟢 EM DIA"; prio = 6; }
    const spark = (k, cor) => {
      const serie = hemos.slice(-12).map((h) => h.dados[k]).filter((v) => v != null);
      return serie.length > 1 ? "=SPARKLINE({" + serie.join(COL) + "}" + SEP + '{"charttype"' + COL + '"line";"ymin"' + COL + '0;"color"' + COL + '"' + cor + '";"linewidth"' + COL + "2})" : "";
    };
    const prazo = CLOZ.brData(prox.data) + (prox.atrasoDias > 0 ? " · atrasado" : CLOZ.difDias(hoje, prox.data) <= 3 ? " · em " + Math.max(0, CLOZ.difDias(hoje, prox.data)) + "d" : "");
    return { prio: prio, nome: p.nome, linha: [sit, p.nome, sem, u && u.classe === "vigilancia" ? "2× por semana (vigilância)" : fase.replace(/ \(.*\)/, ""),
      u ? CLOZ.brData(u.data) : "—", u ? u.dados.leuco : "", u ? u.dados.neutro : "", spark("leuco", "#83462D"), spark("neutro", "#656635"), prazo,
      (grav === "ps" ? "🔴 " : grav === "hoje" ? "🟠 " : "") + nomesSint.join("; "), peso, pend.join(", "),
      u && u.arq ? { link: "https://drive.google.com/file/d/" + u.arq + "/view", texto: "laudo" } : "",
      p.idVs ? { link: "https://app.vsaude.com.br/patient/" + p.idVs, texto: "abrir" } : ""] };
  }).sort((a, b) => a.prio - b.prio || (a.nome < b.nome ? -1 : 1));

  let sh = ss.getSheetByName("Painel");
  if (!sh) { sh = ss.insertSheet("Painel", 0); }
  sh.clear(); sh.clearConditionalFormatRules();
  sh.getRange(1, 1).setValue("Clozapina · painel dos pacientes — atualizado em " + Utilities.formatDate(new Date(), "America/Sao_Paulo", "dd/MM/yyyy HH:mm") + " (refaz a cada exame recebido e às 7h)")
    .setFontWeight("bold").setFontColor("#656635");
  sh.getRange(2, 1, 1, CAB_PAINEL.length).setValues([CAB_PAINEL]).setFontWeight("bold").setBackground("#656635").setFontColor("#F2F1F0").setWrap(true);
  if (linhas.length) {
    const rg = sh.getRange(3, 1, linhas.length, CAB_PAINEL.length);
    // fórmulas (minigráfico e links) vão por setFormula, que usa a sintaxe com vírgulas em qualquer idioma da planilha
    rg.setValues(linhas.map((l) => l.linha.map((v) => (typeof v === "string" && v.charAt(0) === "=") || (v && typeof v === "object") ? "" : v))).setVerticalAlignment("middle").setWrap(true);
    linhas.forEach((l, i) => l.linha.forEach((v, j) => {
      const cel = sh.getRange(3 + i, 1 + j);
      if (typeof v === "string" && v.charAt(0) === "=") cel.setFormula(v);
      else if (v && typeof v === "object") cel.setRichTextValue(SpreadsheetApp.newRichTextValue().setText(v.texto).setLinkUrl(v.link).build());
    }));
    sh.getRange(3, 6, linhas.length, 2).setNumberFormat("#,##0");
    linhas.forEach((l, i) => {
      const cor = l.prio <= 1 ? "#F7E4D9" : l.prio <= 3 ? "#FCEFD9" : l.prio === 4 ? "#FBF6DF" : l.prio === 5 ? "#F2F1F0" : "#E3ECE7";
      sh.getRange(3 + i, 1).setBackground(cor).setFontWeight("bold");
    });
  } else {
    sh.getRange(3, 1).setValue("Nenhum paciente ativo na aba Pacientes.");
  }
  sh.setFrozenRows(2); sh.setFrozenColumns(2); sh.setRowHeights(3, Math.max(1, linhas.length), 42);
  [150, 210, 70, 170, 120, 95, 95, 160, 160, 150, 260, 170, 200, 70, 70].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  ss.setActiveSheet(sh); ss.moveActiveSheet(1);
}

/* ---------- apoio ---------- */
function hemogramaAnterior_(sh, c, d) {
  const v = sh.getDataRange().getValues().slice(1).filter((r) => String(r[1]).toUpperCase() === c && r[2] === "hemograma" && iso_(r[3]) <= d)
    .sort((a, b) => iso_(a[3]) < iso_(b[3]) ? -1 : 1);
  if (!v.length) return null;
  const x = JSON.parse(v[v.length - 1][4] || "{}");
  return { neutro: x.neutro, leuco: x.leuco };
}
function temMaisNovo_(sh, c, d) {
  return sh.getDataRange().getValues().slice(1).some((r) => String(r[1]).toUpperCase() === c && r[2] === "hemograma" && iso_(r[3]) > d);
}
function pacientes_() {
  const sh = planilha_().getSheetByName("Pacientes");
  return sh.getDataRange().getValues().slice(1).filter((r) => r[0]).map((r) => ({
    codigo: String(r[0]).trim().toUpperCase(), idVs: String(r[1] || ""), nome: String(r[2] || ""), inicio: r[3] ? iso_(r[3]) : null,
    ativo: !/^n/i.test(String(r[4] || "sim")),
    // sem a data do link na Observação, conta desde o início da clozapina
    cadastro: CLOZ.dataCadastro(r[5]) || (r[3] ? iso_(r[3]) : null) }));
}
function paciente_(c) { return pacientes_().filter((p) => p.codigo === c)[0] || null; }
function iso_(v) { return v instanceof Date ? Utilities.formatDate(v, "America/Sao_Paulo", "yyyy-MM-dd") : String(v).slice(0, 10); }
function num_(v) { if (v == null || v === "") return null; const n = Number(String(v).replace(",", ".")); return isFinite(n) ? n : null; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function pasta_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty("PASTA_ID");
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const it = DriveApp.getFoldersByName(PASTA_NOME);
  const p = it.hasNext() ? it.next() : DriveApp.createFolder(PASTA_NOME);
  props.setProperty("PASTA_ID", p.getId());
  return p;
}
function planilha_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty("PLANILHA_ID");
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create(PLANILHA_NOME);
  const r = ss.getSheets()[0]; r.setName("Registros"); r.appendRow(CAB_REG); r.setFrozenRows(1); r.getRange(1, 1, 1, CAB_REG.length).setFontWeight("bold");
  const p = ss.insertSheet("Pacientes"); p.appendRow(CAB_PAC); p.setFrozenRows(1); p.getRange(1, 1, 1, CAB_PAC.length).setFontWeight("bold");
  DriveApp.getFileById(ss.getId()).moveTo(pasta_());
  props.setProperty("PLANILHA_ID", ss.getId());
  return ss;
}
