/**
 * Pressão arterial e glicemia capilar · regras (fonte única)
 * -----------------------------------------------------------
 * Usado por: paineis/pressao-glicemia.html (Ficha de Pressão e Glicemia, painel da equipe; colado entre os
 * marcadores "VitaisRegras início/fim" pelo paineis/montar.js) e integracao/nuvem/vitais.js (rotina: PDF no V Saúde).
 *
 * Referências:
 *  - PA de consultório: Diretriz Brasileira de Hipertensão Arterial (SBC/SBH/SBN, 2025): normal < 120/80;
 *    pré-hipertensão 120–139 e/ou 80–89; HA estágio 1 140–159/90–99; estágio 2 160–179/100–109; estágio 3 ≥ 180/≥ 110.
 *    A classe é a da pressão mais alta (sistólica ou diastólica). Técnica: 5 min sentado, 2 medidas com 1–2 min de
 *    intervalo; 3ª medida se diferirem > 10 mmHg; valor = média das 2 últimas (ESH/ISH).
 *  - Glicemia: Diretriz da Sociedade Brasileira de Diabetes / ADA. Jejum (≥ 8 h): < 100 normal; 100–125 alterada;
 *    ≥ 126 sugere diabetes. 2 h após refeição: < 140; 140–199 intolerância; ≥ 200 sugere diabetes. Casual ≥ 200 com
 *    sintomas clássicos sugere diabetes. Hipoglicemia: < 70 nível 1; < 54 nível 2. Glicemia capilar não faz
 *    diagnóstico: confirmar com glicemia plasmática de jejum e/ou HbA1c.
 *  - Monitorização metabólica de antipsicóticos (consenso ADA/APA, 2004): PA e glicemia de jejum no início, com
 *    12 semanas e depois anualmente.
 * O app NÃO prescreve: classifica, alerta e redige a evolução; a conduta é do médico.
 */
const VitaisRegras = (() => {
  const SINT = {
    cef: "dor de cabeça forte", ton: "tontura", pei: "dor ou aperto no peito", ar: "falta de ar",
    neu: "fraqueza ou formigamento de um lado, fala enrolada ou confusão", vis: "visão turva", pal: "palpitação",
    hipo: "suor frio, tremor ou fome súbita", poli: "muita sede ou urinar muito", vom: "náusea ou vômito"
  };
  const CTX = { jejum: "em jejum", pos: "2 h após refeição", casual: "casual (sem jejum)" };
  const MOTIVO = {
    psi: "monitorização metabólica de psicofármaco", has: "hipertensão em acompanhamento", dm: "diabetes ou pré-diabetes",
    proc: "antes de procedimento (ECT ou escetamina)", out: "outro motivo"
  };
  const UNID = { torres: "Torres · Vida Multiclínica", sombrio: "Sombrio · CardioVitta", pg: "Praia Grande · Clínica de Especialidades" };
  const n = (v) => { if (v === "" || v == null) return null; const x = Number(String(v).replace(",", ".")); return isFinite(x) ? x : null; };

  // medidas válidas: [{s, d, fc}] → {s, d, fc, n, usadas, pedeTerceira}
  function mediaPA(lista) {
    const v = (lista || []).map((m) => ({ s: n(m && m.s), d: n(m && m.d), fc: n(m && m.fc) }))
      .filter((m) => m.s >= 50 && m.s <= 300 && m.d >= 30 && m.d <= 200 && m.s > m.d);
    if (!v.length) return null;
    const usa = v.length >= 3 ? v.slice(-2) : v;
    const med = (k) => { const x = usa.map((m) => m[k]).filter((y) => y != null); return x.length ? Math.round(x.reduce((a, b) => a + b, 0) / x.length) : null; };
    const pedeTerceira = v.length === 2 && (Math.abs(v[0].s - v[1].s) > 10 || Math.abs(v[0].d - v[1].d) > 10);
    return { s: med("s"), d: med("d"), fc: med("fc"), n: v.length, usadas: usa.length, pedeTerceira };
  }
  // nível 0 normal … 5 estágio 3
  function classePA(s, d) {
    if (s == null || d == null) return null;
    const nv = (s >= 180 || d >= 110) ? 5 : (s >= 160 || d >= 100) ? 4 : (s >= 140 || d >= 90) ? 3 : (s >= 120 || d >= 80) ? 2 : 1;
    const rot = ["", "normal", "pré-hipertensão", "hipertensão estágio 1", "hipertensão estágio 2", "hipertensão estágio 3"][nv];
    return { nivel: nv, rotulo: rot, tom: nv >= 4 ? "crit" : nv === 3 ? "warn" : nv === 2 ? "atencao" : "ok", hipo: s < 90 || d < 60 };
  }
  function classeGlic(v, ctx) {
    v = n(v); if (v == null) return null;
    if (v < 54) return { rotulo: "hipoglicemia nível 2 (< 54)", tom: "crit", hipo: true };
    if (v < 70) return { rotulo: "hipoglicemia nível 1 (< 70)", tom: "crit", hipo: true };
    if (v >= 300) return { rotulo: "hiperglicemia acentuada (≥ 300)", tom: "crit" };
    if (v >= 250) return { rotulo: "hiperglicemia importante (≥ 250)", tom: "crit" };
    if (ctx === "jejum") return v >= 126 ? { rotulo: "≥ 126 em jejum: sugere diabetes (confirmar)", tom: "warn" }
      : v >= 100 ? { rotulo: "glicemia de jejum alterada (100–125)", tom: "atencao" } : { rotulo: "normal em jejum", tom: "ok" };
    if (ctx === "pos") return v >= 200 ? { rotulo: "≥ 200 após refeição: sugere diabetes (confirmar)", tom: "warn" }
      : v >= 140 ? { rotulo: "140–199 após refeição: intolerância à glicose", tom: "atencao" } : { rotulo: "normal após refeição", tom: "ok" };
    return v >= 200 ? { rotulo: "≥ 200 casual: com sintomas, sugere diabetes (confirmar)", tom: "warn" }
      : v >= 140 ? { rotulo: "casual de 140 a 199: repetir em jejum", tom: "atencao" } : { rotulo: "casual abaixo de 140", tom: "ok" };
  }
  const imc = (peso, alturaCm) => { peso = n(peso); const a = n(alturaCm); return peso && a ? Math.round(peso / ((a / 100) ** 2) * 10) / 10 : null; };
  // cintura aumentada (IDF, populações sul-americanas): ≥ 90 cm homens, ≥ 80 cm mulheres
  const cinturaAlta = (c, sexo) => { c = n(c); return c != null && sexo ? c >= (sexo === "M" ? 90 : 80) : null; };

  /* Sinais de alarme de uma aferição. a = {pa:[...], glic, glicCtx, sint:[]}; p = paciente (hipoglic: "nao"|"oral"|"insulina").
     Devolve [{nivel: "urgente"|"hoje"|"atencao", texto}] em ordem de gravidade. */
  function alarmes(a, p) {
    const out = [], m = mediaPA(a.pa), sint = a.sint || [], g = n(a.glic);
    const lesao = ["pei", "ar", "neu"].filter((k) => sint.includes(k)).map((k) => SINT[k]);
    const maxS = Math.max(...(a.pa || []).map((x) => n(x && x.s) || 0)), maxD = Math.max(...(a.pa || []).map((x) => n(x && x.d) || 0));
    if (m && (m.s >= 180 || m.d >= 110 || maxS >= 180 || maxD >= 110)) {
      if (lesao.length || sint.includes("vis")) out.push({ nivel: "urgente", texto: `PA ≥ 180/110 com ${[...lesao, sint.includes("vis") ? SINT.vis : ""].filter(Boolean).join(", ")}: possível emergência hipertensiva. Encaminhar ao pronto-atendimento ou acionar o SAMU (192) agora e avisar o médico.` });
      else out.push({ nivel: "hoje", texto: "PA ≥ 180/110 sem sintomas de alarme: repetir após 5 minutos sentado, em silêncio. Se mantiver, avisar o médico hoje. Não oferecer remédio para baixar a pressão rapidamente." });
    } else if (lesao.length) out.push({ nivel: "urgente", texto: `Sintomas de alarme (${lesao.join(", ")}): avaliação médica imediata, mesmo com PA abaixo de 180/110. Se intensos ou persistentes, SAMU 192.` });
    if (m && m.s < 90) out.push({ nivel: sint.includes("ton") ? "hoje" : "atencao", texto: `PA baixa (sistólica ${m.s}). ${sint.includes("ton") ? "Com tontura: deitar com as pernas elevadas, medir de novo em pé e sentado e avisar o médico hoje." : "Perguntar sobre tontura ao levantar; medir em pé se houver queixa."}` });
    if (m && m.fc != null && (m.fc > 120 || m.fc < 50)) out.push({ nivel: m.fc > 130 || m.fc < 45 ? "hoje" : "atencao", texto: `Frequência cardíaca ${m.fc} bpm: conferir o pulso no punho por 1 minuto e avisar o médico.` });
    if (g != null && g < 70) out.push({ nivel: "urgente", texto: `Hipoglicemia (${g} mg/dL): se acordado e engolindo bem, dar 15 g de açúcar de absorção rápida (1 colher de sopa de açúcar em meio copo de água ou 150 mL de suco ou refrigerante comum) e medir de novo em 15 minutos; repetir se continuar abaixo de 70. Sonolento ou confuso: nada pela boca, SAMU 192. Avisar o médico.` });
    if (g != null && g >= 250) {
      const cet = ["vom", "neu", "poli"].filter((k) => sint.includes(k)).map((k) => SINT[k]);
      out.push({ nivel: g >= 300 || cet.length ? "hoje" : "atencao", texto: `Glicemia ${g} mg/dL${cet.length ? ` com ${cet.join(", ")}` : ""}: avisar o médico hoje${cet.length || g >= 300 ? "; se houver vômitos, respiração acelerada ou sonolência, pronto-atendimento" : ""}.${p && p.hipoglic === "insulina" ? " Usa insulina: perguntar se tomou as doses de hoje." : ""}` });
    }
    const ord = { urgente: 0, hoje: 1, atencao: 2 };
    return out.sort((x, y) => ord[x.nivel] - ord[y.nivel]);
  }

  /* Próxima verificação sugerida para monitorização de psicofármaco (ADA/APA): início, 12 semanas, depois anual.
     inicioISO = início do psicofármaco; datas = datas (ISO) das aferições com PA e glicemia de jejum. */
  function proximaPsi(inicioISO, datas) {
    if (!inicioISO) return null;
    const dia = (iso, d) => { const x = new Date(iso + "T12:00:00"); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
    const ord = (datas || []).filter(Boolean).sort(), ult = ord[ord.length - 1];
    const s12 = dia(inicioISO, 84);
    if (!ord.some((d) => d >= dia(inicioISO, -30))) return { data: inicioISO, porque: "avaliação inicial (antes ou no início do psicofármaco)" };
    if (!ord.some((d) => d >= dia(inicioISO, 70))) return { data: s12, porque: "12 semanas do início" };
    return { data: dia(ult, 365), porque: "controle anual" };
  }

  return { SINT, CTX, MOTIVO, UNID, n, mediaPA, classePA, classeGlic, imc, cinturaAlta, alarmes, proximaPsi };
})();
if (typeof module !== "undefined") module.exports = VitaisRegras;
