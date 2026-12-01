# Rotina V Saúde · parte D (Meu peso, mapa da pressão e Régua de sintomas)

Texto para acrescentar ao prompt da tarefa agendada "V Saúde · anexar respostas dos apps", depois da parte C e antes de "Regras gerais".
Ajustes no restante do prompt: na 1ª frase, incluir "(D) registros dos apps com link pessoal (Meu peso, pressão, Régua)"; no passo final, "passos A2 a D8".
Testado em modo simulado (dados fictícios) em 01/12/2026: `node registros.js ent.json saida.json --simular --hoje 2026-12-01`.

O que entra no prontuário (Arquivos do paciente no V Saúde):
- **Meu peso**: um PDF a cada envio novo ("Meu peso – dd-mm-aaaa.pdf"), com toda a evolução, hábitos, efeitos e bioimpedância.
- **Mapa da pressão**: um PDF quando o mapa fecha (5 dias com manhã e noite, 8 dias desde o início ou 2 dias sem envio),
  com médias sem o 1º dia, manhã × noite, pulso e todas as medidas. Enquanto isso, o status fica "⏳".
  Valores de alarme (≥ 180/110, PAS < 90, pulso > 120 ou < 45, dor no peito, falta de ar, sinais neurológicos) saem no e-mail da mesma rodada.
- **Régua de sintomas, ansiedade, pânico, TOC**: um PDF por rodada com resposta nova (itens dos últimos 8 registros e evolução do total).
- **Diário do sono**: um PDF a cada 7 noites (ou 7 dias da primeira noite pendente).
- Rumo Livre (e=dq…) e pré-ECT (e=prect) não são tocados: seguem pelos painéis próprios.

O código do link é ligado ao paciente do V Saúde pelos painéis do médico (campo vsId). Paciente sem vínculo fica com
"⚠ código sem paciente do V Saúde vinculado" e é listado no e-mail, até o médico vincular no painel.

```
== D) REGISTROS DOS APPS COM LINK PESSOAL (Meu peso, pressão, Régua) ==
Planilha "Regua de sintomas . registro (respostas)": spreadsheetId 1WFZiy5fJfoCxymdRvbnbn6GSoZBu_vKyS9ulucr3F6Y, aba 'Respostas ao formulário 1'. Colunas: A Carimbo | B Codigo | C Respostas | D Status V Saúde (só esta rotina escreve em D; os painéis leem só A:C).
D1. Se D1 estiver vazia, escreva "Status V Saúde" em 'Respostas ao formulário 1'!D1.
D2. Leia 'Respostas ao formulário 1'!A1:D5000. Pendentes = linhas cuja coluna C começa com "v1;" e cuja coluna D está vazia ou começa com ⚠ ou ⏳. Se não houver pendentes, a parte D é "nada novo" (pule para a próxima parte).
D3. Vínculos (código → paciente do V Saúde): com a ferramenta ArtifactData, action "list", out_dir /tmp/vs/vinc, leia
    - url https://claude.ai/artifact/Q52YEmjLCTgEvgeamHoB6J, collection data/users/me/peso/pacientes (Monitor de Peso);
    - url https://claude.ai/artifact/RTURZsSw67VjjJ2u2yzN7q, collection data/users/me/regua/pacientes (Régua de Sintomas).
    Só leia: nunca escreva nesses bancos. Depois rode: node /tmp/vs/integracao/nuvem/vinculos.js /tmp/vs/vinculos.json /tmp/vs/vinc
D4. Grave /tmp/vs/regs.json exatamente assim: {"linhas": <values de A1:D5000, sem alterar nada>, "vinculos": <conteúdo de /tmp/vs/vinculos.json>}.
D5. Garanta as escalas: cd /home/user/regua-sintomas && git show origin/main:escalas.js > /tmp/vs/escalas.js . Depois rode uma única vez: node /tmp/vs/integracao/nuvem/registros.js /tmp/vs/regs.json /tmp/vs/regs-saida.json (sem --simular).
D6. Para cada item de "status" em /tmp/vs/regs-saida.json (chave = número da linha), escreva o texto em 'Respostas ao formulário 1'!D<linha>. Não altere nenhuma outra célula.
D7. Se "alertas" tiver itens com "urgente": true, envie na mesma rodada um e-mail para o endereço dos avisos de risco, assunto "Apps · sinal de alarme", com paciente, app, data e sinais. Os demais alertas (ganho de peso ≥ 7%, compulsão, mapa da pressão fechado com a média) entram no resumo da rodada.
D8. Se "semVinculo" não estiver vazio, inclua no resumo da rodada (um e-mail por dia no máximo, assunto "Apps · código sem paciente vinculado"): os códigos e os apps, pedindo para vincular o paciente do V Saúde no painel do app.
```
