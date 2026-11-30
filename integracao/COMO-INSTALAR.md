# Respostas dos pacientes → prontuário do V Saúde: como instalar na planilha

Instalado uma vez, o programa leva ao V Saúde **na hora em que o paciente envia**, 7 dias por semana, sem custo:
- tudo o que chega à planilha **"Pré-consulta por voz · recebimento (respostas)"**: DIVA-5, Meu humor (PHQ-9 e check-in),
  Y-BOCS, avaliação pré-ECT e pré-consultas de criança/adolescente e de idoso;
- a **pré-consulta de adulto** do formulário oficial (planilha "Questionário de pré-consulta: (respostas)").

O **e-mail de sinal de risco** também sai na hora.
Respostas anteriores a 25/11/2026 (testes) nunca são processadas.

## Antes de começar
- **Use o computador** (no celular o editor do Google não funciona bem). Leva uns 10 minutos.
- **Chave da API do V Saúde** ("API Key da API pública"). Se não tiver em mãos, peça ao suporte do V Saúde.
- Entre no Google com a **mesma conta dona das duas planilhas**.

## Passo a passo
1. Abra a planilha **"Pré-consulta por voz · recebimento (respostas)"**.
2. Menu **Extensões → Apps Script**. Abre uma aba nova com o editor.
3. Apague tudo o que estiver no editor. Abra o arquivo do programa:
   https://raw.githubusercontent.com/drluisfelipejardimpsiquiatra/regua-sintomas/main/integracao/vsaude-preconsulta.gs
   selecione tudo (Ctrl+A), copie (Ctrl+C), cole no editor (Ctrl+V) e clique em **Salvar** (ícone de disquete).
4. À esquerda, clique na engrenagem **Configurações do projeto**:
   - em **Fuso horário**, escolha *(GMT-03:00) Horário de Brasília*;
   - no fim da página, em **Propriedades do script**, clique em **Adicionar propriedade do script**:
     nome `VSAUDE_API_KEY`, valor = a chave do V Saúde. Clique em **Salvar propriedades do script**.
5. Volte ao editor (ícone `< >` à esquerda). No alto, no seletor de funções, escolha **instalar** e clique em **Executar**.
6. O Google pede autorização: **Revisar permissões** → escolha a sua conta → **Avançado** →
   **Acessar (não seguro)** → **Permitir**. O aviso aparece porque o programa é seu e não passou por revisão do Google;
   ele só acessa as suas planilhas, o V Saúde e o envio de e-mail de aviso para você.
7. No **Registro de execução**, embaixo, deve aparecer:
   **"Instalado. A chave do V Saúde funciona e as duas planilhas (recebimento e adulto) estão ligadas."**
8. **Avise o Claude** para desligar a rotina automática da nuvem (senão os PDFs seriam anexados em dobro).

## Como funciona depois
- Cada resposta vira um PDF nos **Arquivos** do paciente no V Saúde, em segundos:
  `Pré-consulta – data.pdf`, `DIVA-5 (TDAH) – data.pdf`, `PHQ-9 (depressão) – data.pdf`, `Y-BOCS (TOC) – data.pdf`.
- A coluna **"Status V Saúde"** de cada planilha mostra o resultado:
  - ✅ anexado, e como o paciente foi localizado (link pessoal, CPF, ou nome + nascimento);
  - ⚠ paciente não encontrado ou mais de um cadastro possível: você recebe **um** e-mail e o programa tenta de novo
    a cada hora. Basta corrigir ou criar o cadastro no V Saúde que ele anexa sozinho.
- Para não tentar mais uma linha, escreva ⛔ no começo do status.

## Como o paciente é encontrado no V Saúde
1. **Link pessoal** (gerado no app "Enviar apps"): vai direto ao cadastro escolhido.
2. **CPF** informado pelo paciente.
3. Sem CPF no cadastro: **nome** conferido com a **data de nascimento** (acentos, maiúsculas, "de/da/dos" e um nome
   do meio a mais ou a menos não atrapalham).
Só anexa quando sobra **um único** cadastro.

## Se algo der errado
- **"Falta guardar a chave"**: refaça o passo 4 (o nome tem de ser exatamente `VSAUDE_API_KEY`).
- **"V Saúde 401"**: a chave está errada ou vencida; peça uma nova ao suporte do V Saúde.
- **Para conferir os gatilhos**: no editor, ícone de relógio (**Acionadores**) à esquerda. Devem aparecer três:
  `aoReceberResposta` (ao enviar o formulário), `aoReceberAdulto` (ao enviar o formulário) e `reprocessarPendentes` (a cada hora).
- **Para atualizar o programa** no futuro: repita os passos 2, 3 e 5 (a chave fica guardada).

## Teste recomendado (opcional)
1. Abra o seu link pessoal do Meu humor (código LADEDRK5, no app "Enviar apps") e envie um check-in.
2. Em segundos, a coluna "Status V Saúde" da planilha deve mostrar "✅ Check-in registrado".
