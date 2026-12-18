# Integração V Saúde pela nuvem (sem instalar nada na planilha)

Uma tarefa agendada do Claude ("V Saúde · anexar respostas dos apps") roda **em dias úteis, às 7h52, 11h52, 15h52 e 19h52**
(horário de Brasília), dentro da sessão **"V Saúde · rotina automática"**, que serve só para isso (não usar para outras tarefas:
conversa longa deixa cada rodada mais cara e uma pergunta pendente na sessão atrasa a rotina). A cada rodada ela:
1. baixa a versão atual desta pasta para /tmp/vs (git archive, sem mexer no repositório);
2. lê a planilha "Pré-consulta por voz · recebimento (respostas)" pelo conector do Google Sheets
   (e, na parte B, a planilha da pré-consulta de adulto, com `adulto.js`);
3. roda `processar.js`, que usa o mesmo programa da planilha (`../vsaude-preconsulta.gs`):
   localiza o paciente no V Saúde (CPF; ou nome + nascimento), gera o PDF e anexa nos Arquivos;
4. escreve o resultado na coluna D, "Status V Saúde";
5. manda por e-mail os avisos (sinal de risco; paciente não encontrado) e, para cada DIVA-5 anexada,
   o e-mail "DIVA-5 recebida · nome" com o resumo dos critérios (sem CPF).

Só processa respostas a partir de 25/11/2026 que ainda não tenham ✅ ou ⛔ no status.
Para não tentar mais uma linha, escreva ⛔ no começo do status.
Se um dia o programa for instalado na própria planilha (COMO-INSTALAR.md), desligue esta tarefa para não anexar em dobro.
Respostas de sábado e domingo entram na segunda às 7h52 (o e-mail de risco também).

Teste local sem anexar nada: `node processar.js linhas.json saida.json --simular`

## Link pessoal (o consultório escolhe o paciente no V Saúde)
1. O médico pede no chat: "manda o Meu humor para o CPF ...".
2. `node link.js <CPF ou nome> [humor|diva|toc]` busca no V Saúde e gera um código aleatório e os links
   (`humor.html?c=CÓDIGO&n=PrimeiroNome`, `diva.html?c=...`, `toc.html?c=...` para a Y-BOCS).
3. A linha do código vai para a aba **Links** da planilha (código | ID do paciente no V Saúde | nome | app | data).
4. O paciente abre já identificado, sem digitar CPF. A resposta chega com "código ..." e o processador
   anexa direto no cadastro daquele ID ("localizado pelo link pessoal").
Os links sem código continuam funcionando como antes (o paciente informa o CPF).

## Y-BOCS (acompanhamento do TOC)
Página `consultorio/toc.html`: Y-BOCS autoaplicável (Y-BOCS-SR) a cada 14 dias, com a lista de sintomas na 1ª avaliação.
Chega à mesma planilha com o cabeçalho `[Y-BOCS]`. Cada avaliação vira o PDF "Y-BOCS (TOC) – data.pdf" no V Saúde, com a
evolução desde a primeira (total, obsessões e compulsões, itens, resposta ≥ 35% e remissão ≤ 12) e a lista de sintomas mais recente.
"Vontade de morrer ou de tirar a própria vida: SIM" gera o e-mail de sinal de risco, como o item 9 do PHQ-9.

## Minha clozapina (hemogramas, exames, peso e sintomas)
App do paciente: `clozapina.html` (link pessoal com `?c=CÓDIGO&n=Nome&i=início`). Regras clínicas em `clozapina-regras.js`
(bula brasileira; hemograma semanal por 26 semanas, quinzenal até a 39ª e mensal depois). Recebimento e alarme imediato:
`integracao/clozapina.gs` (instalação em `../COMO-INSTALAR-CLOZAPINA.md`). Na rotina, a cada rodada:
1. ler as abas **Registros** e **Pacientes** da planilha *Clozapina · registros* (conector do Google Sheets) para `cloz.json`;
2. para cada linha nova com arquivo, baixar o laudo do Drive (coluna *Arquivo*) para `/tmp/cloz-arq/<id>.pdf|.jpg`;
3. **conferir a leitura**: abrir cada laudo de hemograma e comparar leucócitos e neutrófilos com a coluna *Dados*.
   Igual → escrever "ok" na coluna *Conferência*. Diferente → escrever "⚠ laudo: leuco X, neutro Y" e avisar o médico por e-mail
   (a linha só vai para o V Saúde depois que ele decidir);
4. `node clozapina.js cloz.json saida.json --arquivos /tmp/cloz-arq` → anexa laudos e "Clozapina – monitorização – data.pdf"
   (gráfico, tabelas, peso, sintomas e **calendário dos próximos exames**) nos Arquivos do paciente;
5. escrever `saida.status` na coluna *Status V Saúde*; incluir `alertas` e `atrasados` no relatório do médico.
Teste sem anexar nada: `node clozapina.js cloz.json saida.json --simular`.

## Meu peso, mapa da pressão e Régua de sintomas (planilha única dos links pessoais)
Os apps `peso.html` (peso e aba de pressão) e `index.html` (Régua, ansiedade, pânico, TOC, sono) mandam as respostas para a planilha
"Regua de sintomas . registro (respostas)". `registros.js` transforma cada envio em PDF nos Arquivos do paciente no V Saúde
(Meu peso a cada envio; mapa da pressão quando fecha; escalas a cada resposta; sono por semana) e devolve o status da coluna D.
O vínculo código → paciente vem dos painéis do médico (`vinculos.js`). Prompt da tarefa: `ROTINA-REGISTROS.md`.
Teste sem anexar nada: `node registros.js entrada.json saida.json --simular`.
