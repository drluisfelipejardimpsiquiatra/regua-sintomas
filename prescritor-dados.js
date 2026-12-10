/* ==========================================================================
   Guia do Prescritor · base de dados
   Estrutura de seções inspirada no "Stahl's Essential Psychopharmacology:
   Prescriber's Guide". Conteúdo em resumo próprio, em português.
   NÃO transcrever o texto do livro: condensar e parafrasear.

   Cada fármaco:
     id        slug sem acento (usado na URL: prescritor.html#sertralina/dose)
     nome      nome genérico em português
     marcas    nomes comerciais (Brasil primeiro)
     grupo     um dos GRUPOS abaixo (filtro da lista)
     classe    classe farmacológica (nomenclatura por mecanismo)
     status    "rascunho" (redigido sem o livro) | "revisado"
     alerta    frase curta exibida em destaque no topo (opcional)
     secoes    { terapeutica, adversos, dose, populacoes, arte }
               cada seção = lista de blocos { t: título, i: [itens] }
               um item pode conter <b>, <i> e <br>.
   ========================================================================== */
window.GRUPOS = [
  "Antidepressivos",
  "Antipsicóticos",
  "Estabilizadores do humor",
  "Ansiolíticos e hipnóticos",
  "Estimulantes e TDAH",
  "Demência e cognição",
  "Dependências",
  "Outros"
];

window.SECOES = [
  { id: "terapeutica", curto: "Terapêutica", longo: "Terapêutica" },
  { id: "adversos",    curto: "Adversos",    longo: "Efeitos adversos" },
  { id: "dose",        curto: "Dose",  longo: "Dose e uso" },
  { id: "populacoes",  curto: "Populações",  longo: "Populações especiais" },
  { id: "arte",        curto: "Arte",        longo: "A arte da psicofarmacologia" }
];

window.FARMACOS = [
{
  id: "sertralina",
  nome: "Sertralina",
  marcas: ["Zoloft", "Assert", "Tolrest", "Serenata"],
  grupo: "Antidepressivos",
  classe: "ISRS · inibidor da recaptação de serotonina (SERT), com leve bloqueio de DAT e afinidade sigma-1",
  status: "rascunho",
  secoes: {
    terapeutica: [
      { t: "Indicações aprovadas", i: ["Transtorno depressivo maior", "TOC (adultos e crianças ≥ 6 anos)", "Transtorno de pânico", "TEPT", "Transtorno de ansiedade social", "Transtorno disfórico pré-menstrual"] },
      { t: "Uso fora de bula", i: ["TAG", "Bulimia", "Ejaculação precoce"] },
      { t: "Como funciona", i: ["Bloqueio do SERT → aumento agudo de 5-HT sináptica → dessensibilização de autorreceptores 5-HT1A e de receptores pós-sinápticos ao longo de semanas, que acompanha o efeito clínico.", "O leve bloqueio de DAT é clinicamente discreto, mas pode contribuir para menor sedação e alguma melhora de energia."] },
      { t: "Tempo de ação", i: ["Ansiedade e insônia podem melhorar na 1ª–2ª semana; humor em 2–4 semanas.", "TOC e pânico: avaliar resposta só após 8–12 semanas em dose adequada."] },
      { t: "Se funciona", i: ["Meta é remissão, não apenas resposta.", "Manter 6–12 meses após o 1º episódio; uso prolongado se episódios recorrentes ou TOC."] },
      { t: "Se não funciona", i: ["Confirmar adesão e dose; subir até 150–200 mg.", "Reavaliar o diagnóstico: espectro bipolar, uso de substâncias, condição clínica.", "Trocar de classe ou potencializar."] },
      { t: "Melhores potencializações", i: ["Bupropiona, mirtazapina", "Antipsicótico atípico (aripiprazol, quetiapina, brexpiprazol)", "Lítio, T3", "Benzodiazepínico por tempo limitado no início em pânico"] },
      { t: "Exames", i: ["Nenhum obrigatório.", "Sódio em idosos ou em uso de diurético."] }
    ],
    adversos: [
      { t: "Como causa", i: ["Estímulo serotoninérgico em receptores inadequados: 5-HT3 (náusea, diarreia), 5-HT2A/2C medular e central (disfunção sexual, ativação, insônia)."] },
      { t: "Notáveis", i: ["Diarreia e desconforto GI, mais frequentes que com outros ISRS", "Disfunção sexual (libido, ejaculação retardada, anorgasmia)", "Insônia ou sonolência, inquietação, tremor, sudorese", "Bruxismo"] },
      { t: "Raros, potencialmente graves", i: ["Hiponatremia (SIADH), sobretudo em idosos", "Aumento de sangramento (antiagregação plaquetária)", "Virada maníaca ou hipomaníaca", "Síndrome serotoninérgica em associações", "Ativação suicida em < 25 anos"] },
      { t: "Peso", i: ["Incomum ganhar peso no curto prazo; pode haver ganho em uso prolongado."] },
      { t: "Sedação", i: ["Incomum; mais frequentemente ativador."] },
      { t: "O que fazer", i: ["Esperar: muitos efeitos cedem em 2–3 semanas.", "GI: tomar com alimento, titular mais devagar.", "Insônia: dose pela manhã.", "Disfunção sexual: reduzir dose, associar bupropiona, trocar."] }
    ],
    dose: [
      { t: "Faixa usual", i: ["50–200 mg/dia, dose única"] },
      { t: "Apresentações", i: ["Comprimidos de 25, 50 e 100 mg"] },
      { t: "Como dosar", i: ["Depressão e TOC: iniciar 50 mg; subir 25–50 mg a cada ≥ 1 semana; máximo 200 mg.", "Pânico, TEPT e ansiedade social: iniciar 25 mg por 1 semana, depois 50 mg."] },
      { t: "Dicas", i: ["Tomar após refeição reduz efeitos GI.", "Pacientes ansiosos toleram melhor um início com 12,5–25 mg."] },
      { t: "Superdosagem", i: ["Raramente fatal isoladamente; sonolência, vômitos, taquicardia, tremor. Risco maior em associações."] },
      { t: "Como suspender", i: ["Reduzir gradualmente para evitar síndrome de descontinuação (tontura, parestesias, irritabilidade, sintomas gripais).", "Se surgirem sintomas, voltar à dose anterior e reduzir mais devagar."] },
      { t: "Farmacocinética", i: ["Meia-vida ≈ 26 h; metabólito desmetilsertralina com meia-vida longa e pouca atividade.", "Metabolização por múltiplas CYP (2B6, 2C19, 2C9, 3A4, 2D6).", "Inibição de CYP2D6 moderada e dependente de dose (relevante ≥ 150 mg)."] },
      { t: "Interações", i: ["IMAO: contraindicado (intervalo de 14 dias); também linezolida e azul de metileno.", "Pimozida: contraindicada.", "Triptanos, tramadol, lítio, outros serotoninérgicos: vigiar síndrome serotoninérgica.", "AINE, AAS, anticoagulantes: aumentam o risco de sangramento.", "Substratos de 2D6 (tioridazina, metoprolol, TCA) em doses altas de sertralina."] },
      { t: "Contraindicações", i: ["Uso de IMAO ou pimozida", "Hipersensibilidade"] }
    ],
    populacoes: [
      { t: "Insuficiência renal", i: ["Sem ajuste."] },
      { t: "Insuficiência hepática", i: ["Doses menores ou menos frequentes."] },
      { t: "Cardiopatia", i: ["Boa evidência de segurança após IAM e em insuficiência coronariana: opção preferencial."] },
      { t: "Idosos", i: ["Iniciar 25 mg; vigiar hiponatremia e quedas."] },
      { t: "Crianças e adolescentes", i: ["Aprovada para TOC a partir de 6 anos.", "Alerta de suicidalidade: monitorar de perto no início e nas mudanças de dose."] },
      { t: "Gestação", i: ["Entre os ISRS mais estudados.", "Exposição no 3º trimestre: síndrome de adaptação neonatal transitória e pequeno aumento de risco de hipertensão pulmonar persistente do RN.", "Pesar o risco de depressão não tratada."] },
      { t: "Lactação", i: ["Níveis baixos ou indetectáveis no lactente: uma das opções preferenciais."] }
    ],
    arte: [
      { t: "Potenciais vantagens", i: ["Cardiopatas", "Gestação e lactação", "Depressão atípica com fadiga e hipersonia", "Amplo espectro ansioso"] },
      { t: "Potenciais desvantagens", i: ["Intestino irritável com diarreia", "Titulação mais lenta em pânico", "Interações por 2D6 em doses altas"] },
      { t: "Sintomas-alvo principais", i: ["Humor deprimido", "Ansiedade e ataques de pânico", "Obsessões e compulsões", "Revivescências e evitação"] },
      { t: "Pérolas", i: ["A diarreia inicial costuma ser o principal motivo de abandono: antecipar na psicoeducação aumenta a adesão.", "Em ansiosos, iniciar baixo e explicar a possível piora transitória da ansiedade na 1ª semana."] }
    ]
  }
},
{
  id: "litio",
  nome: "Lítio",
  marcas: ["Carbolitium", "Carbolitium CR"],
  grupo: "Estabilizadores do humor",
  classe: "Íon monovalente; inibe GSK-3 e inositol-monofosfatase e modula segundos mensageiros",
  status: "rascunho",
  alerta: "Janela terapêutica estreita: toxicidade com nível acima de 1,5 mEq/L.",
  secoes: {
    terapeutica: [
      { t: "Indicações aprovadas", i: ["Episódio maníaco", "Manutenção do transtorno bipolar"] },
      { t: "Uso fora de bula", i: ["Depressão bipolar", "Potencialização de antidepressivo na depressão unipolar resistente", "Redução de risco de suicídio", "Agressividade e impulsividade", "Cefaleia em salvas"] },
      { t: "Como funciona", i: ["Mecanismo não totalmente esclarecido.", "Inibe GSK-3 e inositol-monofosfatase, modula sinalização por fosfoinositídeos e proteína quinase C.", "Efeitos neurotróficos e neuroprotetores (BDNF, Bcl-2)."] },
      { t: "Tempo de ação", i: ["Efeito antimaníaco em 1–3 semanas.", "Efeito profilático e antissuicida se consolida em meses."] },
      { t: "Se funciona", i: ["Manter de forma prolongada; a interrupção abrupta aumenta o risco de recaída e de suicídio."] },
      { t: "Se não funciona", i: ["Checar nível sérico e adesão.", "Associar antipsicótico atípico, valproato ou lamotrigina conforme o polo predominante."] },
      { t: "Melhores associações", i: ["Valproato", "Antipsicótico atípico", "Lamotrigina (depressão bipolar)"] },
      { t: "Exames", i: ["<b>Antes de iniciar:</b> creatinina e TFG, ureia, eletrólitos, TSH, cálcio, hemograma, peso, β-hCG; ECG se > 40 anos ou cardiopatia.", "<b>Litemia:</b> 5 dias após início ou mudança de dose, 12 h após a última tomada.", "<b>Seguimento:</b> litemia a cada 3–6 meses; função renal e TSH a cada 6–12 meses; cálcio anual."] }
    ],
    adversos: [
      { t: "Notáveis", i: ["Tremor fino de mãos", "Poliúria e polidipsia (diabetes insípido nefrogênico)", "Náusea e diarreia, sobretudo no início", "Ganho de peso", "Acne, piora de psoríase", "Hipotireoidismo; hiperparatireoidismo com hipercalcemia", "Leucocitose benigna", "Lentificação cognitiva leve"] },
      { t: "Raros, potencialmente graves", i: ["Intoxicação por lítio", "Nefropatia crônica no uso prolongado", "Disfunção do nó sinusal, alteração de onda T", "Neurotoxicidade em associação com antipsicóticos (rara)"] },
      { t: "Intoxicação", i: ["<b>1,5–2,0 mEq/L:</b> diarreia, vômitos, tremor grosseiro, ataxia, sonolência.", "<b>> 2,0 mEq/L:</b> disartria, confusão, mioclonias, convulsões, arritmias, coma.", "Conduta: suspender, hidratar, corrigir eletrólitos; hemodiálise nos casos graves."] },
      { t: "Peso", i: ["Ganho de peso frequente."] },
      { t: "Sedação", i: ["Pouca a moderada."] },
      { t: "O que fazer", i: ["Tremor: reduzir dose, formulação CR, propranolol.", "Poliúria: dose única noturna, menor nível-alvo aceitável.", "Hipotireoidismo: repor levotiroxina, sem necessidade de suspender."] }
    ],
    dose: [
      { t: "Faixa usual", i: ["600–1.800 mg/dia de carbonato de lítio, guiado pela litemia"] },
      { t: "Níveis-alvo", i: ["Mania aguda: 0,8–1,2 mEq/L", "Manutenção: 0,6–0,8 mEq/L (até 1,0)", "Idosos: 0,4–0,7 mEq/L"] },
      { t: "Apresentações", i: ["Comprimidos de 300 mg", "Comprimidos de liberação controlada de 450 mg"] },
      { t: "Como dosar", i: ["Iniciar 300 mg 2×/dia (ou 450 mg CR à noite); ajustar pela litemia."] },
      { t: "Dicas", i: ["Dose única noturna pode reduzir a poliúria.", "Orientar ingestão regular de água e sal; atenção a febre, diarreia, calor e jejum."] },
      { t: "Como suspender", i: ["Reduzir gradualmente em ≥ 2–4 semanas: a retirada abrupta eleva o risco de recaída maníaca e de suicídio."] },
      { t: "Farmacocinética", i: ["Sem metabolização hepática; excreção renal.", "Meia-vida ≈ 18–30 h (maior em idosos)."] },
      { t: "Interações", i: ["<b>Aumentam a litemia:</b> AINE, IECA, BRA, tiazídicos, desidratação, dieta hipossódica.", "<b>Reduzem a litemia:</b> teofilina, cafeína em grande quantidade, acetazolamida.", "Antipsicóticos: rara neurotoxicidade.", "ISRS: vigiar síndrome serotoninérgica."] },
      { t: "Contraindicações", i: ["Doença renal grave", "Doença cardiovascular grave", "Desidratação ou depleção de sódio"] }
    ],
    populacoes: [
      { t: "Insuficiência renal", i: ["Evitar na doença renal moderada a grave; na leve, doses menores e monitorização frequente."] },
      { t: "Insuficiência hepática", i: ["Sem ajuste: boa opção no hepatopata."] },
      { t: "Cardiopatia", i: ["Cautela; evitar em doença do nó sinusal. ECG basal."] },
      { t: "Idosos", i: ["Doses e níveis-alvo menores; maior sensibilidade à neurotoxicidade."] },
      { t: "Crianças e adolescentes", i: ["Aprovado a partir de 7 anos; monitorização igual à do adulto."] },
      { t: "Gestação", i: ["Pequeno aumento de malformações cardíacas (anomalia de Ebstein); risco absoluto baixo.", "Ecocardiografia fetal; o clearance aumenta na gestação e cai no parto: litemias frequentes, reduzir ou pausar perto do parto e retomar no pós-parto.", "O pós-parto é período de alto risco de recaída."] },
      { t: "Lactação", i: ["Passa ao leite em quantidade relevante; em geral desaconselhado. Se mantido, monitorar o lactente (litemia, TSH, função renal)."] }
    ],
    arte: [
      { t: "Potenciais vantagens", i: ["Mania eufórica clássica", "Curso episódico com intervalos livres", "História familiar de boa resposta", "Risco de suicídio", "Hepatopatas"] },
      { t: "Potenciais desvantagens", i: ["Ciclagem rápida e estados mistos", "Uso comórbido de substâncias", "Baixa adesão a exames", "Doença renal"] },
      { t: "Sintomas-alvo principais", i: ["Elação e grandiosidade", "Instabilidade do humor", "Impulsividade e ideação suicida"] },
      { t: "Pérolas", i: ["Único estabilizador com efeito antissuicida consistente.", "O fenótipo que melhor responde lembra a doença maníaco-depressiva clássica: episódica, eufórica, com retorno pleno ao basal.", "Psicoeducação sobre sinais de intoxicação e situações de risco (gastroenterite, calor, AINE) é parte da prescrição."] }
    ]
  }
}
];
