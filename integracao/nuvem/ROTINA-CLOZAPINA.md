# Rotina V Saúde · parte C (clozapina)

Texto para acrescentar ao prompt da tarefa agendada "V Saúde · anexar respostas dos apps", logo antes de "Regras gerais".
Ajustes no restante do prompt: na 1ª frase, "São três planilhas: (A) …, (B) … e (C) clozapina (app Minha clozapina)"; no passo 7, "passos A2 a C7".
Testado em modo simulado com a mesma estrutura de pastas (/tmp/vs) em 01/12/2026.

```
== C) CLOZAPINA ==
Planilha "Clozapina · registros": spreadsheetId 11TqSK2xtz1v8-pFWhV196a1F2UrkD2yiz5vL-BrYjP8. Colunas da aba Registros: A Recebido em | B Código | C Tipo | D Data | E Dados (JSON) | F Classificação | G Arquivo (id no Drive) | H Status V Saúde | I Conferência. O alarme imediato e o lembrete das 7h já saem por e-mail pelo próprio script do Google: aqui NÃO reenvie esses alertas.
C1. Leia 'Registros'!A1:I5000. Pendentes = linhas a partir da 2 com a coluna H vazia ou começando com ⚠. Linhas com ✅ ou ⛔ nunca são reprocessadas. Se não houver pendentes, a parte C é "nada novo".
C2. Para cada linha pendente com a coluna G preenchida: baixe o arquivo com o conector Google Drive (download_file_content, fileId = G) e copie o arquivo salvo para /tmp/vs/cloz-arq/<G>.pdf (se for PDF) ou /tmp/vs/cloz-arq/<G>.jpg (se for imagem).
C3. Conferência (só linhas pendentes com C = "hemograma", G preenchida e I vazia): abra o laudo baixado e leia leucócitos, neutrófilos (absolutos, em /mm³; se o laudo separa bastões e segmentados, some os absolutos) e a data da coleta. Compare com E (leuco, neutro) e D. Iguais (diferença de até 1%) → escreva "ok" em I<linha>. Diferentes ou ilegíveis → escreva em I<linha> "⚠ laudo: leuco X, neutro Y, coleta dd/mm/aaaa" (ou "⚠ laudo ilegível") e envie um e-mail para drfelipe_jardim@hotmail.com, assunto "Clozapina · leitura do laudo diverge", com o código (coluna B), o que o paciente informou e o que está no laudo. Não altere as colunas A a G.
C4. Leia de novo 'Registros'!A1:I5000 e leia 'Pacientes'!A1:F500. Grave /tmp/vs/cloz.json exatamente assim: {"registros": <values de Registros, sem alterar nada>, "pacientes": <values de Pacientes, sem alterar nada>}.
C5. Garanta as regras: cd /home/user/regua-sintomas && git show origin/main:clozapina-regras.js > /tmp/vs/clozapina-regras.js . Depois rode uma única vez: node /tmp/vs/integracao/nuvem/clozapina.js /tmp/vs/cloz.json /tmp/vs/cloz-saida.json --arquivos /tmp/vs/cloz-arq (sem --simular).
C6. Para cada item de "status" em /tmp/vs/cloz-saida.json (chave = número da linha), escreva o texto em 'Registros'!H<linha>. Não altere nenhuma outra célula.
C7. Se "semCadastro" não estiver vazio, envie um e-mail para drfelipe_jardim@hotmail.com, assunto "Clozapina · código sem paciente cadastrado", listando os códigos e pedindo para incluir na aba Pacientes (código | ID V Saúde | nome | início | ativo).
```
