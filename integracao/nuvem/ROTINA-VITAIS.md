# Ficha de Pressão e Glicemia · rotina (parte E) e índice da busca

**Painel**: artefato "Pressão e Glicemia" (https://claude.ai/artifact/7Ta45PKiyUfw8aQu63NBYb) (fonte `paineis/pressao-glicemia.src.html`; montar com `node paineis/montar.js`,
que cola `busca-vsaude.js` e `vitais-regras.js`). Banco privado do app:

| Coleção | Conteúdo | Quem escreve |
|---|---|---|
| `data/users/me/vitais/pacientes` | um documento por paciente, com as aferições (`afer`) e o vínculo `vsaudeId` | painel |
| `data/users/me/vitais/vsaude` | índice da busca BuscaVS (c00, c01…) | rotina "Mural de receitas · vSaúde" (passo 4d) |
| `data/users/me/vitais/buscas` | pedidos "Pedir busca no vSaúde" | painel (a rotina do índice lê e apaga) |
| `data/users/me/vitais/anexos` | `{<aid>: {em, arquivo}}` por paciente: PDFs já anexados | **só a parte E abaixo** |

O que vai para o prontuário:
- **Evolução em texto** (copiar e colar no Prontuário do vSaúde, que não tem API): pelo painel, a cada aferição.
- **Relatório em PDF** nos Arquivos do paciente: quando a equipe toca em "Anexar relatório em PDF nos Arquivos";
  a parte E gera "Pressão e glicemia – dd-mm-aaaa.pdf" com todas as aferições, gráficos, classificação e alertas.

Teste sem anexar nada: `node integracao/nuvem/vitais.js <pasta pacientes> <pasta anexos> saida.json --simular`.

## Texto da parte E (rotina "V Saúde · anexar respostas dos apps", depois da parte D)
```
== E) FICHA DE PRESSÃO E GLICEMIA ==
E1. Se /tmp/vs/integracao/nuvem/vitais.js não existir, a parte E é "aguardando instalação": pule para as regras gerais.
E2. Com ArtifactData (url https://claude.ai/artifact/7Ta45PKiyUfw8aQu63NBYb), faça "list" com out_dir em data/users/me/vitais/pacientes → /tmp/vs/vit/pac e em data/users/me/vitais/anexos → /tmp/vs/vit/anx (coleções vazias ou inexistentes são normais). Só leia pacientes: nunca escreva nessa coleção.
E3. cd /home/user/regua-sintomas && git show origin/main:vitais-regras.js > /tmp/vs/vitais-regras.js . Depois rode uma única vez: node /tmp/vs/integracao/nuvem/vitais.js /tmp/vs/vit/pac /tmp/vs/vit/anx /tmp/vs/vit-saida.json (sem --simular).
E4. Para cada <pid> em "gravar" de /tmp/vs/vit-saida.json: ArtifactData "merge" em data/users/me/vitais/anexos, doc_id <pid>, com o objeto de "gravar"[<pid>] (use if_version se o documento já existir). Não escreva em nenhuma outra coleção.
E5. "alertas" vão no e-mail "Apps · resumo da rodada" (ou em "Apps · sinal de alarme" se algum sinal começar por data e citar SAMU). "semVinculo" (paciente sem ficha do vSaúde vinculada) entra no e-mail das 7h52 pedindo para vincular no painel Pressão e Glicemia. "erros" contam como falha (passo 7).
```
