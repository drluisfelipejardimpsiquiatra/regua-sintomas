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
5. manda por e-mail os avisos (sinal de risco; paciente não encontrado).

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
