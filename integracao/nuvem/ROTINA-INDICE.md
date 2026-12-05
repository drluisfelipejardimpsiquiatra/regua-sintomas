# Busca de pacientes única nos apps (BuscaVS) · rotina do índice

**Motor**: `busca-vsaude.js` (raiz do repositório). A mesma cópia está colada, entre os marcadores
`BuscaVS v2 início/fim`, nos painéis: Monitor de Peso, Régua de Sintomas, Ficha de Infusão (escetamina),
Ficha de ECT, Rumo Livre e Enviar apps ao paciente. Ao mudar o motor, mude aqui e recole nos seis.

O que ele acha: nome em qualquer ordem e incompleto, sem acento, sem letra dobrada, y=i, ph=f, th=t, k=c, w=v,
"de/da/dos" ignorados, 1 letra errada/sobrando/faltando ou 2 letras vizinhas trocadas (palavras de 5+ letras),
CPF inteiro ou começo, final do telefone, data de nascimento. Ordena por qualidade do nome; empate: consulta
marcada mais próxima, depois atendimento mais recente. Mostra CPF mascarado, nascimento, telefone, última e próxima consulta.
Teste com a lista real (taxa de acerto, sem nomes): com erro de digitação o motor antigo achava 3/258, o novo 254/258.

**Índice**: `integracao/nuvem/indice-pacientes.mjs` (somente leitura no vSaúde). Base = índice anterior (cadastro completo);
soma a agenda desde 07/2024 (última/próxima consulta, telefone e CPF mais recentes, pacientes novos), os termos pedidos em
"Pedir busca no vSaúde" de qualquer app (PatientService/Search) e PatientService/Get de quem entrou (nascimento, e-mail, peso).
Saída: `c00.json…` com `{atualizadoEm, parte, partes, total, p: [[id, nome, cpf, tel, email, nasc, peso, última, próxima]]}`.
Os apps antigos leem as 7 primeiras colunas; os novos usam as 9.

| App | Coleção do índice | Fila de "Pedir busca" |
|---|---|---|
| Ficha de Infusão (escetamina) · Nt9e63j1f2rmeBDT3FhyST | data/users/me/clinica/vsaude | data/users/me/clinica/buscas |
| Enviar apps ao paciente · 8zaRDCJyhzEdX9TMUH5Dd8 | data/users/me/clinica/vsaude | data/users/me/clinica/buscas |
| Ficha de ECT · RXskQkGopYQ85DMHc1csPk | data/users/me/ect/vsaude | data/users/me/ect/buscas |
| Rumo Livre · EDpcnp4jeZ8jvy3pxSLiok | data/users/me/rumo/indice | data/users/me/rumo/buscas |
| Monitor de Peso · Q52YEmjLCTgEvgeamHoB6J | data/users/me/peso/indice | data/users/me/peso/buscas |
| Régua de Sintomas · RTURZsSw67VjjJ2u2yzN7q | data/users/me/regua/indice | data/users/me/regua/buscas |
| Psicoeducação · W7TSpMQjsmkWbo44Y287ac | data/users/me/psi/indice | data/users/me/psi/buscas |

A tarefa agendada "Mural de receitas · vSaúde" roda o índice (passo 4d do prompt) e grava nas seis coleções.
Teste local: `NODE_USE_ENV_PROXY=1 node integracao/nuvem/indice-pacientes.mjs /tmp/idx --anterior <pasta com c00.json…> --buscas buscas.json`.
LGPD: o índice só existe nos bancos privados dos apps (dono = o médico). Nada de paciente no git ou no log; o script imprime só contagens.
