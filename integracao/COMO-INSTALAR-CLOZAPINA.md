# Minha clozapina · como instalar o recebimento

Faça isto uma vez, no computador. Leva uns 10 minutos.
Até instalar, o app já funciona: os números vão pelo formulário do consultório, o gráfico fica no celular do paciente,
e o app pede que a foto ou o PDF seja mandado pelo WhatsApp. **Sem a instalação não há e-mail de alarme na hora.**

## Passo a passo
1. Abra https://script.google.com e clique em **Novo projeto**. Nome: **Minha clozapina · recebimento**.
2. Em outra aba, abra o arquivo pronto para colar:
   https://raw.githubusercontent.com/drluisfelipejardimpsiquiatra/regua-sintomas/main/integracao/clozapina-completo.gs
   Selecione tudo (Ctrl+A), copie (Ctrl+C), volte ao editor, apague o que estiver lá e cole (Ctrl+V). Clique em **Salvar** (ícone de disquete).
   (Esse arquivo junta `clozapina-regras.js` e `integracao/clozapina.gs`; ele é refeito por `integracao/montar-clozapina-completo.sh`.)
3. Engrenagem **Configurações do projeto** → **Fuso horário**: *(GMT-03:00) Horário de Brasília*.
4. Escolha a função **instalar** e clique em **Executar**. Autorize com a sua conta (Avançado → Acessar → Permitir).
   O registro deve mostrar: **"Instalado. Pasta: Clozapina · exames · Planilha: … · Lembrete diário às 7h"**.
5. **Implantar → Nova implantação** → tipo **App da Web**:
   - *Executar como*: **Eu**;
   - *Quem pode acessar*: **Qualquer pessoa**.
   Clique em **Implantar** e copie o **URL do app da Web** (termina em `/exec`).
6. Mande esse endereço para o Claude. Ele coloca o endereço em `CLOZ_URL`, no `clozapina.html`, e publica.

## Cadastrar um paciente
No chat: *"manda o app da clozapina para o CPF …, começou em 01/09/2026"*. O Claude roda
`node integracao/nuvem/link.js <CPF> clozapina 2026-09-01`, que:
- busca o paciente no V Saúde e cria o código pessoal;
- devolve o link `…/clozapina.html?c=CÓDIGO&n=Nome&i=2026-09-01` (rascunho da mensagem para o senhor enviar);
- devolve a linha para a aba **Pacientes** da planilha *Clozapina · registros* (código | ID V Saúde | nome | início | ativo).

Para parar os lembretes de um paciente (suspendeu a clozapina, mudou de médico): escreva **não** na coluna *Ativo*.

## O que acontece a cada envio
| Envio | Na hora (Apps Script) | Na rotina (Claude, dias úteis) |
|---|---|---|
| Hemograma | Reclassifica pela bula; e-mail 🔴 se suspender, 🟠 se vigilância ou queda ≥ 1.500 | Confere os números com o laudo; anexa laudo + relatório com gráfico no V Saúde |
| Outro exame | Guarda o laudo | Anexa o laudo e atualiza o calendário |
| Peso e sintomas | E-mail 🔴 se febre, dor no peito, barriga, convulsão; 🟠 se 3 dias sem evacuar, mudou o fumo, FC ≥ 120 etc. | Entra no relatório (peso, evacuações, adesão, fumo) |

**Todo dia às 7h** (inclusive fim de semana) chega o e-mail *"Clozapina · lembretes"*: hemogramas atrasados, os que vencem em 3 dias
e outros exames do protocolo pendentes. Sem nada pendente, não chega e-mail.

## Painel (a central dos pacientes)
A aba **Painel**, a primeira da planilha *Clozapina · registros*, tem uma linha por paciente ativo, com os urgentes no topo:
🔴 SUSPENDER · 🔴 SINTOMA GRAVE · 🟠 VIGILÂNCIA · 🟠 ATRASADO · 🟡 ATENÇÃO · ⚪ SEM EXAME · 🟢 EM DIA.
Quem ainda não enviou nenhum hemograma aparece como 🟠 SEM EXAME, com os dias contados desde o cadastro: a data de "link de dd/mm/aaaa" na coluna
*Observação* da aba Pacientes (não apague esse trecho). Sem essa data, conta desde o início da clozapina.
Colunas: semana de tratamento, ritmo do hemograma, último hemograma (leucócitos e neutrófilos), minigráficos dos leucócitos e dos neutrófilos,
próximo hemograma, sintomas dos últimos 14 dias, peso e variação, outros exames pendentes, link do laudo e link do cadastro no V Saúde.
Ela é refeita a cada exame recebido e todo dia às 7h. Para refazer na hora: no editor do script, rode **atualizarPainel**.
Não escreva nada na aba Painel: ela é apagada e montada de novo a cada atualização.

## Atualizar o script (quando o Claude avisar que mudou)
1. Abra o projeto **Minha clozapina** em script.google.com, apague tudo e cole de novo o arquivo
   https://raw.githubusercontent.com/drluisfelipejardimpsiquiatra/regua-sintomas/main/integracao/clozapina-completo.gs . Salve.
2. **Implantar → Gerenciar implantações** → lápis (editar) → *Versão*: **Nova versão** → **Implantar**. O endereço /exec continua o mesmo.
3. Se a mudança trouxe função nova (como o Painel), rode-a uma vez pelo menu de funções (ex.: **atualizarPainel**).

## Histórico e gráfico no app do paciente
Cada hemograma recebido fica numa linha da aba **Registros**, e o app busca essa lista toda vez que é aberto: gráfico de leucócitos e neutrófilos
e tabela com todos os exames. O celular guarda só uma cópia, para abrir sem internet. Para corrigir ou apagar um exame, mexa na linha da aba
Registros: o app acompanha. Na mesma data de coleta, vale o último envio.

## Exames antigos
O paciente pode mandar exames anteriores, em qualquer ordem: cada um entra na data da coleta e o gráfico fica em ordem.
Exame com coleta há mais de 30 dias (ou mais de 14, quando já existe um mais novo) vai para o histórico **sem alarme** e sem a tela de suspensão.

## Segurança e LGPD
- Laudos e planilha ficam **no seu Google Drive**, na pasta privada *Clozapina · exames*.
- O nome dos arquivos leva só o código pessoal (`CZ_ABCD2345_2026-11-28_hemograma_073012.pdf`), nunca nome ou CPF.
- O endereço `/exec` aceita só JPEG ou PDF, com código e data válidos. Ele não devolve laudos nem nada do Drive.
- Desde 22/12/2026, quem tem o link pessoal vê o **histórico de números** daquele código (datas, hemograma, peso), para o gráfico não se perder
  quando o paciente troca de celular. Não saem nome, CPF, sintomas nem laudos. Só responde a código **ativo** na aba Pacientes.
- O nome do paciente aparece apenas no e-mail para o senhor (tirado da aba Pacientes).
- Para trocar o endereço (por exemplo, se vazar): nova implantação, arquivar a antiga e avisar o Claude.
