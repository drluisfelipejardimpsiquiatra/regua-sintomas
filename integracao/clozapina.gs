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
