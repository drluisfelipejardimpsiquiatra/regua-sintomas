# Minha testosterona · como ligar ao seu Google

Faça isto uma vez, no computador. Leva uns 10 minutos.
Sem esta instalação o app continua funcionando, mas os dados ficam só no celular.

## O que você ganha
- **Planilha "Testosterona · registros"** no seu Drive. A aba **Registros** tem uma linha por aplicação, exame ou "como estou". A aba **Painel** mostra o ciclo atual, a próxima aplicação, a janela do vale, os últimos resultados com minigráficos, os vales por ciclo e as aplicações.
- **Pasta "Testosterona · exames"** com a foto ou o PDF de cada laudo.
- **E-mails automáticos** para você:
  - 🔴 **na hora**, quando um exame recente vier com hematócrito ≥ 54% ou com PSA em alerta (acima de 4 ou subida > 1,4 em 12 meses);
  - **às 7h**: quando abre a janela do vale (10 dias antes da aplicação); quando o vale ainda não foi colhido (3 dias antes); quando a aplicação está a 2 dias; no dia da aplicação; e quando a aplicação atrasa (3, 7 e 14 dias).
- **Nada se perde.** Troca de celular ou limpeza do navegador não apagam os dados: basta abrir o link de novo e o app baixa tudo, inclusive as fotos.

## Passo a passo
1. Abra https://script.google.com e clique em **Novo projeto**. Dê o nome **Minha testosterona**.
2. Em outra aba, abra o arquivo pronto:
   https://raw.githubusercontent.com/drluisfelipejardimpsiquiatra/regua-sintomas/main/integracao/testosterona-completo.gs
   Copie tudo (Ctrl+A, Ctrl+C), volte ao editor, apague o que estiver lá, cole e clique em **Salvar**.
3. Clique na engrenagem (**Configurações do projeto**) e mude o **Fuso horário** para *(GMT-03:00) Horário de Brasília*.
4. No menu de funções, escolha **instalar** e clique em **Executar**. Autorize com a sua conta: Avançado → Acessar → Permitir.
5. Clique em **Implantar → Nova implantação**, tipo **App da Web**:
   - *Executar como*: **Eu**;
   - *Quem pode acessar*: **Qualquer pessoa**. Isso é necessário para o celular conseguir enviar. Mesmo assim, nada é lido nem gravado sem a chave secreta.

   Clique em **Implantar**.
6. Volte ao editor, escolha a função **enviarLink** e clique em **Executar**. Chega no seu e-mail o link *"Minha testosterona · link para conectar o app"*.
7. **No celular**, abra esse link no mesmo lugar onde você usa o app (o ícone da tela inicial ou o Safari). O app avisa que está conectado e envia para a planilha tudo o que já estava no aparelho.

## Segurança
- O link do e-mail contém a **chave secreta**. Quem tiver o link lê e altera os seus registros, então não encaminhe.
- A chave fica só no aparelho. Ela não está no código, que é público.
- Se o link vazar: rode **trocarChave** e depois **enviarLink**, e abra o link novo nos seus aparelhos.
- O endereço /exec sem a chave só responde que o serviço existe.
- O nome dos arquivos no Drive leva só a data e o laboratório.

## Atualizar o script (quando o Claude avisar que mudou)
1. Abra o projeto **Minha testosterona**, apague tudo, cole de novo o arquivo `testosterona-completo.gs` (link acima) e salve.
2. Vá em **Implantar → Gerenciar implantações**, clique no lápis, escolha *Versão*: **Nova versão** e clique em **Implantar**. O endereço continua o mesmo e o link do e-mail continua valendo.

## Observações
- A aba **Painel** é refeita a cada registro e às 7h. Para refazer na hora, rode **atualizarPainel**. Não escreva nela: ela é apagada a cada atualização.
- Ajustes feitos no app (intervalo, alvo do vale, faixas de referência) valem também para o Painel e para os e-mails.
- Para apagar um registro, prefira apagar pelo app: ele some da planilha e o laudo vai para a lixeira do Drive. Apagar a linha na aba Registros também funciona: o registro some do app na próxima sincronização, mas o laudo fica na pasta.
- Para o desenvolvedor: `testosterona-completo.gs` é gerado por `integracao/montar-testosterona-completo.sh` a partir de `testosterona-regras.js` e `integracao/testosterona.gs`.
