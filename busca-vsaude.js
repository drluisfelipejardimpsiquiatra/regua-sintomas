/* =====================================================================================
 * BuscaVS · motor único de busca de pacientes do vSaúde para os apps do consultório
 * -------------------------------------------------------------------------------------
 * Mesmo código colado em todos os painéis (Monitor de Peso, Régua de Sintomas, Ficha de
 * Escetamina, Ficha de ECT, Rumo Livre, Enviar apps). Fonte da verdade: este arquivo.
 * Os artefatos têm uma cópia entre os marcadores "BuscaVS v2 início/fim"; ao mudar aqui,
 * copie para eles (scripts/sincronizar-busca.md).
 *
 * De onde vêm os pacientes (em ordem):
 *  1) índice completo no banco privado do app (documentos c00, c01…; cada linha
 *     [id, nome, cpf, telefone, e-mail, nascimento, peso, última consulta, próxima consulta]),
 *     montado na nuvem por integracao/nuvem/indice-pacientes.mjs 4x por dia
 *     (cadastro completo do vSaúde + agenda + buscas pedidas pelos apps);
 *  2) diretório antigo do Monitor de Peso ({id, n, t, c (hash do CPF), u, p}), se ainda for o que há;
 *  3) busca direta no vSaúde pelo conector do computador (host:vsaude), quando o app roda lá;
 *  4) "Pedir busca no vSaúde": grava o termo numa fila; a rotina procura no cadastro e o
 *     paciente passa a aparecer em todos os apps na rodada seguinte.
 *
 * Como acha:
 *  - nome em qualquer ordem e incompleto ("silva maria", "mar sil", "jose carlos");
 *  - sem acento, sem letra dobrada, y=i, ph=f, th=t, k=c, w=v, ç=c, "de/da/dos" ignorados
 *    (Michele = Michelle, Thaís = Tais, Kátia = Catia, Matheus = Mateus, Wagner = Vagner);
 *  - 1 letra errada, sobrando ou faltando em palavras de 5+ letras, se nada exato aparecer;
 *  - CPF inteiro ou começo do CPF (com ou sem pontos), final do telefone (4+ dígitos),
 *    data de nascimento (dd/mm/aaaa);
 *  - ordena: nome que começa igual > palavras inteiras > pedaços; empate: quem tem consulta
 *    marcada mais perto, depois quem foi atendido mais recentemente.
 * ===================================================================================== */
/* BuscaVS v2 início */
const BuscaVS = (() => {
  const PART = new Set(["de", "da", "do", "das", "dos", "e", "d"]);
  const sem = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // grafia "fonética" leve: o que costuma variar no cadastro brasileiro
  const fon = (w) => w.replace(/ph/g, "f").replace(/th/g, "t").replace(/y/g, "i").replace(/w/g, "v").replace(/k/g, "c")
    .replace(/ç/g, "c").replace(/h(?=[^aeiou]|$)/g, "").replace(/^h/, "").replace(/([a-z])\1+/g, "$1");
  const toks = (s) => sem(s).replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w && !PART.has(w)).map(fon).filter(Boolean);
  const dig = (s) => String(s || "").replace(/\D/g, "");
  // distância de edição ≤ 1 (troca, sobra ou falta de uma letra, ou duas vizinhas invertidas)
  const quase = (a, b) => {
    if (a === b) return true; const la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
    if (la === lb) { let i = 0; while (i < la && a[i] === b[i]) i++; if (i < la - 1 && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)) return true; }
    let i = 0, j = 0, d = 0;
    while (i < la && j < lb) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (la > lb) i++; else if (lb > la) j++; else { i++; j++; } }
    return d + (la - i) + (lb - j) <= 1;
  };
  // normaliza qualquer formato de linha para {id, nome, cpf, telefone, email, nascimento, peso, ultima, proxima}
  const deLinha = (r) => Array.isArray(r)
    ? { id: r[0], nome: r[1] || "", cpf: dig(r[2]), telefone: dig(r[3]), email: r[4] || "", nascimento: r[5] || "", peso: r[6] || null, ultima: r[7] || "", proxima: r[8] || "" }
    : { id: r.id, nome: r.n || r.nome || "", cpf: dig(r.cpf), cpfHash: r.c || "", telefone: dig(r.t || r.telefone), email: r.email || "", nascimento: r.nasc || r.nascimento || "", peso: r.peso || null, ultima: r.u || r.ultima || "", proxima: r.p || r.proxima || "" };
  function preparar(linhas) {
    const vis = new Map();
    for (const r of linhas || []) {
      const x = deLinha(r); if (!x.id || !x.nome) continue;
      const a = vis.get(x.id);
      if (a) { for (const k in x) if (!a[k] && x[k]) a[k] = x[k]; if (x.ultima > a.ultima) a.ultima = x.ultima; continue; }
      x._t = toks(x.nome); x._s = x._t.join(" "); vis.set(x.id, x);
    }
    return [...vis.values()];
  }
  async function hash16(d) {
    try { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(d)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 16); } catch (e) { return ""; }
  }
  const hojeISO = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const desempate = (a, b) => {
    const h = hojeISO(), pa = a.proxima >= h ? a.proxima : "", pb = b.proxima >= h ? b.proxima : "";
    if (pa && pb && pa !== pb) return pa < pb ? -1 : 1; if (!!pa !== !!pb) return pa ? -1 : 1;
    if ((a.ultima || "") !== (b.ultima || "")) return (a.ultima || "") > (b.ultima || "") ? -1 : 1;
    return a.nome.localeCompare(b.nome, "pt-BR");
  };
  // devolve {lista, total, modo}; modo: "cpf" | "telefone" | "nascimento" | "nome" | "aproximado"
  async function buscar(base, termo) {
    const t = String(termo || "").trim(); if (!t) return { lista: [], total: 0, modo: "" };
    const nasc = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (nasc) { const iso = `${nasc[3]}-${nasc[2].padStart(2, "0")}-${nasc[1].padStart(2, "0")}`; const l = base.filter((x) => String(x.nascimento).slice(0, 10) === iso).sort(desempate); return { lista: l, total: l.length, modo: "nascimento" }; }
    const d = dig(t), soNum = d.length >= 3 && d.length === t.replace(/[\s().\-\/]/g, "").length;
    if (soNum) {
      if (d.length === 11) {
        const h = await hash16(d);
        const l = base.filter((x) => x.cpf === d || (h && x.cpfHash === h) || x.telefone.endsWith(d)).sort(desempate);
        return { lista: l, total: l.length, modo: "cpf" };
      }
      const l = base.filter((x) => (d.length >= 3 && x.cpf.startsWith(d)) || (d.length >= 4 && x.telefone.endsWith(d))).sort(desempate);
      return { lista: l, total: l.length, modo: d.length >= 8 ? "telefone" : "cpf" };
    }
    const q = toks(t); if (!q.length) return { lista: [], total: 0, modo: "" };
    const pont = [];
    for (const x of base) {
      let s = 0, ok = true;
      for (let i = 0; i < q.length; i++) {
        const w = q[i];
        let m = 0;
        for (let j = 0; j < x._t.length; j++) { const n = x._t[j]; const v = n === w ? 3 : n.startsWith(w) ? 2 : n.includes(w) && w.length >= 3 ? 1 : 0; const vv = v + (j === 0 && v >= 2 ? 1 : 0); if (vv > m) m = vv; if (m >= 4) break; }
        if (!m) { ok = false; break; } s += m;
      }
      if (ok) pont.push([s, x]);
    }
    let modo = "nome";
    pont.sort((a, b) => b[0] - a[0] || desempate(a[1], b[1]));
    if (pont.length < 5) { // poucos ou nenhum exato: acrescenta nomes com 1 letra de diferença (palavras de 5+ letras)
      const ja = new Set(pont.map((p) => p[1].id)), apr = [];
      for (const x of base) {
        if (ja.has(x.id)) continue;
        let s = 0, ok = true, erro = 0;
        for (const w of q) {
          const m = x._t.some((n) => n === w || n.startsWith(w)) ? 2 : w.length >= 5 && x._t.some((n) => quase(n, w) || (n.length > w.length && quase(n.slice(0, w.length), w))) ? 1 : 0;
          if (!m) { ok = false; break; } if (m === 1) erro++; s += m;
        }
        if (ok && erro) apr.push([s, x]);
      }
      apr.sort((a, b) => b[0] - a[0] || desempate(a[1], b[1]));
      if (!pont.length && apr.length) modo = "aproximado";
      pont.push(...apr);
    }
    return { lista: pont.map((p) => p[1]), total: pont.length, modo };
  }
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dBR = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : ""; };
  const cpfMask = (c) => c && c.length === 11 ? `***.${c.slice(3, 6)}.***-${c.slice(9)}` : "";
  const fone = (t) => { t = dig(t); if (t.length >= 12 && t.startsWith("55")) t = t.slice(2); return t.length === 11 ? `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}` : t.length === 10 ? `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}` : t; };
  const detalhe = (x) => { const h = hojeISO(); return [x.cpf ? "CPF " + cpfMask(x.cpf) : "", x.nascimento ? "nasc. " + dBR(x.nascimento) : "", x.telefone ? fone(x.telefone) : "",
    x.ultima ? "última " + dBR(x.ultima) : "", x.proxima && x.proxima >= h ? "<b>próxima " + dBR(x.proxima) + "</b>" : ""].filter(Boolean).join(" · "); };
  /* Liga a busca a um campo de texto.
     op: { input, botao?, caixa, onPick(x), carregar: async () => linhas|null, quando?: () => "dd/mm hh:mm",
           pedir?: async (termo) => void, direto?: async (termo) => [{id,nome,cpf,telefone}]|null, max? } */
  function ligar(op) {
    const max = op.max || 30; let base = null, carregando = null, seq = 0, timer = null;
    const garante = () => base ? Promise.resolve(base) : (carregando = carregando || Promise.resolve(op.carregar()).then((l) => (base = l && l.length ? preparar(l) : null)).catch(() => null).finally(() => { carregando = null; }));
    const msg = (h) => { op.caixa.innerHTML = h; };
    const lista = (l, rodape) => {
      msg(`<div style="max-height:260px;overflow:auto;display:flex;flex-direction:column;gap:4px">${l.map((x, i) => `<button type="button" data-bvs="${i}" style="display:block;width:100%;text-align:left;padding:7px 9px;border-radius:9px;border:1px solid rgba(0,0,0,.12);background:rgba(255,255,255,.85);cursor:pointer;font:inherit;color:inherit"><b>${esc(x.nome)}</b><div style="font-size:12.5px;opacity:.8">${detalhe(x) || "&nbsp;"}</div></button>`).join("")}</div>${rodape || ""}`);
      op.caixa.querySelectorAll("[data-bvs]").forEach((b) => b.onclick = () => op.onPick(l[+b.dataset.bvs]));
    };
    const botaoPedir = (t) => op.pedir ? `<button type="button" data-bvs-pede style="margin-top:6px">Pedir busca de “${esc(t)}” no vSaúde</button>` : "";
    const ligaPedir = (t) => { const b = op.caixa.querySelector("[data-bvs-pede]"); if (b) b.onclick = async () => { b.disabled = true; try { await op.pedir(t); b.textContent = "Busca pedida: o paciente aparece aqui na próxima atualização da lista (até 4 horas). Se tiver pressa, preencha à mão."; } catch (e) { b.disabled = false; b.textContent = "Não foi possível pedir a busca; tente de novo"; } }; };
    async function rodar(final) {
      const t = op.input.value.trim(), eu = ++seq;
      if (t.replace(/\s/g, "").length < 2) { msg(`<div style="font-size:13px;opacity:.75">Digite parte do nome (em qualquer ordem), o CPF, o final do telefone ou a data de nascimento.</div>`); return; }
      const idx = await garante(); if (eu !== seq) return;
      const quando = op.quando && op.quando();
      const rodapeBase = `<div style="font-size:12px;opacity:.7;margin-top:4px">${quando ? `Lista do vSaúde atualizada em ${esc(quando)}. ` : ""}Não é nenhum destes? ${op.pedir ? "Peça a busca no cadastro do vSaúde." : ""}</div>${botaoPedir(t)}`;
      if (idx) {
        const r = await buscar(idx, t); if (eu !== seq) return;
        if (r.lista.length) {
          lista(r.lista.slice(0, max), `${r.modo === "aproximado" ? `<div style="font-size:12px;opacity:.75;margin-top:4px">Nada exato: mostrando nomes parecidos (1 letra de diferença).</div>` : ""}${r.total > max ? `<div style="font-size:12px;opacity:.75;margin-top:4px">Mostrando ${max} de ${r.total}. Digite mais do nome para afunilar.</div>` : ""}${rodapeBase}`);
          ligaPedir(t); return;
        }
        if (!final) { msg(`<div style="font-size:13px;opacity:.75">Ninguém na lista com “${esc(t)}”. Tecle Enter ou Buscar para procurar direto no vSaúde.</div>`); return; }
      }
      if (op.direto) {
        msg(`<div style="font-size:13px;opacity:.75">Procurando no cadastro do vSaúde…</div>`);
        try { const l = await op.direto(t); if (eu !== seq) return; if (l && l.length) { lista(l.slice(0, max).map((x) => ({ ...x, cpf: dig(x.cpf), telefone: dig(x.telefone) })), rodapeBase); ligaPedir(t); return; } } catch (e) {}
      }
      if (eu !== seq) return;
      msg(`<div style="font-size:13px">Ninguém encontrado com “${esc(t)}”${idx ? " na lista do vSaúde" : ""}. Tente outra parte do nome, o CPF ou o final do telefone.</div>${idx ? "" : `<div style="font-size:12px;opacity:.75;margin-top:4px">A lista de pacientes do vSaúde não carregou neste app${estado.erro === "vazio" ? " (ela ainda não foi gravada aqui pela rotina automática)" : estado.erro ? ` (erro: ${esc(estado.erro)})` : ""}. Tecle Buscar de novo em instantes.</div><div style="font-size:11px;opacity:.5;margin-top:2px">diagnóstico: ${esc(estado.erro || "sem erro")} · partes lidas ${estado.partes ?? "nenhuma"} · busca v4</div>`}${botaoPedir(t)}`);
      ligaPedir(t);
    }
    op.input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => rodar(false), 220); });
    op.input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(timer); rodar(true); } });
    if (op.botao) op.botao.onclick = () => { clearTimeout(timer); rodar(true); };
    garante();
    return { rodar, recarregar: () => { base = null; return garante(); } };
  }
  // lê os documentos c00, c01… de uma coleção do banco do app e devolve {linhas, em}
  // lê os documentos c00, c01… de uma coleção do banco do app e devolve {linhas, em}.
  // Lê documento por documento (cada um < 256 KB): a leitura da coleção inteira de uma vez pode
  // voltar incompleta ou com uma cópia antiga quando a coleção é grande.
  const estado = { erro: "" };
  const umDoc = async (ref) => { for (let t = 0; ; t++) { try { return await ref.get(); } catch (e) { if (t >= 2 || (e && e.code === "invalid_argument")) throw e; await new Promise((r) => setTimeout(r, 400 + Math.random() * 600 * (t + 1))); } } };
  // o banco entrega os dados congelados (somente leitura): copia antes de usar
  const copia = (x) => { try { return structuredClone(x); } catch (_) { return JSON.parse(JSON.stringify(x)); } };
  async function lerDocs(colecao) {
    const docs = [];
    const c0 = await umDoc(colecao.doc("c00"));
    if (c0 && c0.exists) {
      const x0 = copia(c0.data() || {}); docs.push({ id: "c00", data: () => x0 });
      const n = Math.max(1, Math.min(99, +x0.partes || 1));
      const resto = await Promise.all(Array.from({ length: n - 1 }, (_, i) => umDoc(colecao.doc("c" + String(i + 1).padStart(2, "0")))));
      resto.forEach((d) => { if (d && d.exists) { const x = copia(d.data() || {}); docs.push({ id: d.id, data: () => x }); } });
      if (docs.length === n) return docs;
    }
    try { const snap = await colecao.get(); const ja = new Set(docs.map((d) => d.id)); snap.docs.forEach((d) => { if (!ja.has(d.id)) { const x = copia(d.data() || {}); docs.push({ id: d.id, data: () => x }); } }); } catch (e) { if (!docs.length) throw e; }
    return docs;
  }
  // devolve algo com .docs, no formato de um QuerySnapshot (para os carregadores antigos dos apps)
  async function lerSnap(colecao) {
    try { const docs = await lerDocs(colecao); estado.partes = docs.length; estado.erro = docs.length ? "" : "vazio"; return { docs }; }
    catch (e) { estado.erro = (e && (e.code || e.name)) || "erro"; throw e; }
  }
  async function lerIndice(colecao) {
    const { docs } = await lerSnap(colecao); const linhas = []; let em = 0;
    docs.forEach((d) => { if (!/^c\d+$/.test(d.id)) return; const x = d.data() || {}; (x.p || []).forEach((r) => linhas.push(r)); em = Math.max(em, +new Date(x.atualizadoEm || 0) || 0); });
    return { linhas, em };
  }
  return { buscar, preparar, ligar, lerIndice, lerSnap, estado, toks, detalhe, cpfMask, fone, dBR };
})();
/* BuscaVS v2 fim */
if (typeof module !== "undefined") module.exports = BuscaVS;
