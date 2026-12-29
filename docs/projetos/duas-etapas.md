# Duas etapas para Gestão e Admin Master
Status: programado e testado na branch `duas-etapas` (29/12/2026), sem publicar; falta a revisão do peixinho, o Eric testar no celular e ligar `obrigatoria`. Nível Leve do elefante-peixinho. Modelo: Técnica Gestão (`docs/projetos/duas-etapas.md` de lá).

## Problema e objetivo
Quem descobre a senha de um gestor ou do Admin Master entra no app inteiro. Os papéis `master` e `gestor` ("admin" neste documento) passam a entrar com senha **e** código do Google Authenticator (TOTP). `funcionario` não muda. Pedido do Eric (29/12): todos os apps da Shard com OTP pelo Google Authenticator; regra dele: admin só com duas etapas, sem WhatsApp.

## Fora do escopo
Duas etapas para funcionário; passkey; "lembrar aparelho" (a sessão já dura 30 dias); recuperar senha sem a gestão (o Escala não tem recuperação: o Master redefine para `123mudar`); conferência de origem nas gravações (o app ainda não tem, vale para todo o app, fica para outra versão).

## O que muda em relação ao Técnica
- Sessão é um JWT em cookie (`escala_sessao`), sem tabela de sessões. A marca de que a sessão nasceu com a segunda etapa vai **dentro do JWT** (`de: 1`), assinado com o `JWT_SECRET`. `usuarioDaSessao` (por onde passa toda rota) recusa sessão de admin cobrado sem a marca.
- "Derrubar sessões" continua sendo `usuarios.sessao_v + 1`, como na troca e na redefinição de senha.
- Front sem build (`public/app.js`): o QR é desenhado no servidor com `uqr` (sem dependências) e vai pronto em SVG na resposta.
- Sem rota de recuperação com autenticador + reserva (não existe recuperação de senha no Escala).

## Como funciona
Variável `DUAS_ETAPAS`:
- `opcional` (padrão, também quando falta): cobra o código só do admin que já cadastrou;
- `obrigatoria`: admin sem cadastro é levado a cadastrar logo depois da senha;
- `desligada`: ninguém é cobrado (saída de emergência).
Outro valor: o app não sobe e diz no log quais valores aceita.

"Cobrado" = papel `master` ou `gestor`, modo diferente de `desligada` e (já cadastrou ou modo `obrigatoria`).

| Rota | Quem | O que faz | Erro |
|---|---|---|---|
| `POST /api/login` | todos | senha certa de admin cobrado: **não** abre sessão; abre etapa pendente (cookie httpOnly `escala_etapa`, 10 min) e responde `{ etapa: 'codigo' \| 'cadastrar' }`. Pedido sem `etapas: true` (app antigo em cache) de admin cobrado: 400 "Feche e abra o app para atualizar antes de entrar." | igual a hoje |
| `GET /api/etapa` | quem tem cookie de etapa | `{ etapa }` ou `{ etapa: null }`: a tela volta ao passo certo se a página recarregou | — |
| `POST /api/etapa/confirmar` | etapa `codigo` | `{ codigo }`: 6 números = autenticador; outra coisa = código de reserva. Certo: abre sessão com a marca e responde `{ ok, trocar_senha }` | "Código incorreto ou já usado…" / "O tempo acabou. Entre de novo com a sua senha." / 429 |
| `POST /api/duas-etapas/iniciar` | etapa `cadastrar`, ou sessão de admin + `senha` (+ `codigo` atual ou de reserva, se já cadastrado e o modo não for `desligada`) | gera o segredo novo e devolve `{ endereco (otpauth://), chave, qr_svg }` | "Senha incorreta." / código errado |
| `POST /api/duas-etapas/ativar` | os mesmos | `{ codigo }` do segredo novo: ativa, derruba as outras sessões e etapas, abre sessão nova com a marca e devolve os 8 códigos de reserva (uma vez só) | código errado / "Entre de novo…" |
| `GET /api/duas-etapas` | sessão de admin | `{ ativo, reserva (quantos restam), modo }` | 403 para funcionário |
| `PUT /api/usuarios/:id` `{ zerar_duas_etapas: true }` | Master, para outro admin | apaga cadastro e reservas, derruba as sessões da pessoa | 403 nas próprias; 400 se não for admin |
| `GET /api/usuarios` | Master | ganha o campo `duas_etapas` (cadastrou?) | — |

Telas:
- **Login:** depois da senha, o mesmo card troca o formulário pelo passo do código (campo único de 6 números, 16px+, `inputmode="numeric"`, `autocomplete="one-time-code"`, confere sozinho no 6º número) com o link "Usar código de reserva". Etapa `cadastrar`: passos, QR, botão "Abrir no autenticador" (link `otpauth://`), chave com "Copiar chave" e o campo do primeiro código; depois os 8 códigos de reserva com "Copiar códigos" e "Já guardei, entrar". A transição em onda (entrada no painel) não muda; senha provisória continua indo para "Nova senha" depois do código.
- **Conta (gestor e master):** cartão "Duas etapas" (Ligadas/Desligadas, quantos códigos de reserva restam) com "Ligar duas etapas" ou "Trocar celular ou códigos": pede senha (+ código atual) e abre o mesmo cadastro num diálogo.
- **Usuários (master):** "Zerar duas etapas" nos outros admins que cadastraram, com confirmação.

## Regras de negócio
- R1. Sessão de admin cobrado só vale se nasceu com a segunda etapa (marca no JWT), conferido em `usuarioDaSessao`. Ligar `obrigatoria` derruba as sessões antigas de admin (não têm a marca); funcionário promovido a gestor em `obrigatoria` também precisa entrar de novo.
- R2. TOTP: SHA-1, 6 números, 30 s, tolerância de 1 passo para cada lado. O mesmo passo não vale duas vezes (`ultimo_passo`).
- R3. 5 erros matam a etapa pendente. Por pessoa: 10 erros em 15 min ou 30 em 24 h bloqueiam o TOTP (429), contados **no banco** (`tentativas_2fa`, gravadas mesmo quando o pedido falha). O código de reserva continua valendo.
- R4. 8 códigos de reserva de 10 caracteres (sem 0/O, 1/I/L), uso único, só o HMAC no banco, mostrados uma vez.
- R5. Segredo cifrado no banco (AES-256-GCM, chave derivada do `JWT_SECRET` por HKDF, id da pessoa como AAD). Segredo e códigos nunca vão para o log.
- R6. Senha provisória (`123mudar`) e troca de senha não pulam a segunda etapa: o login com a provisória passa pelo código antes da tela "Nova senha", e a troca mantém a marca na sessão nova.
- R7. Trocar de celular pede senha e código atual (ou de reserva); o antigo só deixa de valer quando o novo é confirmado. Refazer gera 8 reservas novas. Em `desligada`, cadastrar outro celular pede só a senha (saída de quem perdeu celular e reserva).
- R8. Ninguém zera as próprias duas etapas por Usuários. Zerar também apaga os erros contados da pessoa (eram do celular antigo), para ela conseguir cadastrar o novo na hora.

## Dados e permissões
No schema do app, em `db/schema.sql` (roda no boot, idempotente: `CREATE TABLE IF NOT EXISTS`, nada apagado nem transformado):
- `duas_etapas` (usuario_id PK → usuarios, segredo, segredo_novo, novo_de, ativo_em, ultimo_passo);
- `codigos_reserva` (usuario_id, codigo_hash, usado_em; PK nos dois primeiros);
- `etapas_pendentes` (token_hash PK, usuario_id, sessao_v, tipo `codigo|cadastrar`, tentativas, expira_em);
- `tentativas_2fa` (usuario_id, criado_em), com índice; linhas de mais de 24 h são apagadas ao gravar uma nova.
Só o servidor lê e grava; nenhuma rota devolve segredo depois do cadastro.

## Onde mexer
`lib/duasEtapas.js` (novo: TOTP, base32, reserva, cifra; adaptado do `server/duasEtapas.mjs` do Técnica), `server.js` (login, `usuarioDaSessao`, `abrirSessao`, troca de senha, rotas novas, usuários), `db/schema.sql`, `public/app.js` e `public/app.css` (passo do código, cadastro, cartão em Conta, botão em Usuários), `package.json` (0.13.0, `uqr`), testes, README. Variáveis: `DUAS_ETAPAS` (nova), `JWT_SECRET` (já existe).

## Decisões
- Marca no JWT em vez de tabela de sessões: o app já usa JWT + `sessao_v`; a marca é assinada e não dá para forjar.
- Etapa pendente no banco (e não num JWT curto): precisa contar os 5 erros e morrer com `sessao_v`.
- Limite da segunda etapa no banco; o limite de senha por IP continua o `Map` de hoje (também usado no "Senha incorreta" do cadastro pela Conta).
- QR no servidor com `uqr`: o front não tem build; o pacote é pequeno e sem dependências.
- `opcional` como padrão: publicar não tranca ninguém.

## Riscos e como voltar atrás
- Perder celular e reserva: outro Master zera. Master único: `DUAS_ETAPAS=desligada` no painel da Shard, entrar só com a senha, cadastrar o celular novo em Conta e voltar a variável.
- Quem já tem a senha de um admin sem cadastro pode cadastrar o próprio celular antes dele, também em `opcional`: cadastrar todos os admins logo depois de publicar e então ligar `obrigatoria`.
- **Trocar o `JWT_SECRET` invalida os cadastros** (o segredo não decifra mais) e derruba todas as sessões: zerar e cadastrar de novo, ou `desligada` até lá.
- Voltar ao deploy anterior é seguro: as tabelas novas ficam sem uso.

## Testes de aceite
Vetores da RFC 6238 (unitário); R1–R8 pela API num Postgres local; suíte antiga verde; login → cadastro → código → reserva em 375 px se houver navegador.

## Andamento
- Feito: servidor, telas (login, Conta, Usuários), testes unitários (RFC 6238), testes de tela (`test/telas.test.js`) e de API (`test/api/duasEtapas.api.test.js`, R1–R8, num Postgres 16 local), versão 0.13.0, README.
- Falta: revisão do peixinho (abaixo); teste em navegador de verdade em 375 px (não havia navegador nesta máquina); aparelho real (botão "Abrir no autenticador" no Android e no iPhone); publicar; o Eric cadastrar e depois ligar `obrigatoria`.
- Memória (medir.mjs, banco de teste): parado 83 MB (main: 81 MB); pico 135 MB em `/app.js` (main: 136 MB); nada sobra depois de 300 pedidos.

## Revisão do peixinho
**Pendente.** Nesta sessão não havia como abrir um subagente sem memória da conversa (sem ferramenta de subagente e o `claude` do terminal sem login). Pedido pronto para colar num chat novo:

> Você nunca viu este projeto. Leia `docs/projetos/duas-etapas.md` do repositório escala5x2 (branch `duas-etapas`) e o código citado nele (`server.js`, `lib/duasEtapas.js`, `db/schema.sql`, `public/app.js`). Não altere nenhum arquivo. Seu papel: dá para entender e construir só com isto? O que quebra (permissão, perda de dados, repetição, falha externa, celular, internet ruim, alguém trancado para fora)? O que dá para reaproveitar ou cortar? Liste só problemas reais, do mais grave ao menos grave: trecho, o que acontece de errado e correção sugerida. Marque cada um: BLOQUEIA, IMPORTANTE ou DETALHE. Se não houver problema, diga isso.

Conferido pelo elefante enquanto programava (não substitui o peixinho), com teste:
- Gestor com 10 erros contados não conseguia cadastrar o celular novo depois de zerado (o limite de 15 min valia também para o primeiro código; achado pelo teste de API) → zerar apaga os erros da pessoa.
- Dois pedidos ao mesmo tempo com o mesmo código → só um entra (trava por pessoa + `ultimo_passo`), com teste.

## Diferenças do Técnica
- Marca da segunda etapa no JWT (o Escala não tem tabela de sessões).
- Sem rota de recuperação de senha com autenticador + reserva: o Escala não tem recuperação; quem esquece pede ao Master a provisória, que também passa pelo código.
- QR desenhado no servidor (`qr_svg` na resposta), porque o front não tem build.
- O "Senha incorreta" do cadastro pela Conta usa o limite por IP que o login já tinha (em memória); a segunda etapa é contada no banco.
- Zerar apaga também os erros contados (achado acima).
