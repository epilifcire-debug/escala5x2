# Escala 5x2

App de escala para 4 funcionários em duas turmas, com domingo extra alternado, folgas escolhidas por mês com revezamento automático, feriados e vésperas com lista de quem quer trabalhar e pedidos de troca com aprovação. PWA instalável no celular.

by: [efcsys](https://www.efcsys.com)

## Regras da escala

- Turma A trabalha das 10:00 às 16:00 e turma B das 16:00 às 22:00 (ajustável em Equipe).
- De segunda a sábado cada pessoa trabalha 5 dias e tem uma folga de segunda a quinta, num dia só dela (duas pessoas nunca folgam no mesmo dia). O domingo é a segunda folga.
- Folgas do mês: em **Folgas**, cada funcionário escolhe o dia da folga dos próximos 3 meses (cada dia tem uma vaga). Quando todos escolhem, o mês fica completo e travado; só a gestão muda.
- Revezamento: quem não escolher fica com o dia seguinte ao do mês anterior (seg → ter → qua → qui → seg). No último dia do mês, o sistema grava esses dias do mês seguinte e ele fica marcado na escala, para cada um saber a folga com antecedência. A gestão pode desligar o giro em Equipe (aí repete o mesmo dia) e mudar o dia de qualquer pessoa no mês atual e nos próximos (se o dia for de outra pessoa, as duas trocam).
- O mês em que a versão 0.7.0 subiu fica com a folga fixa de cada um; o revezamento começa no mês seguinte.
- Aos domingos uma turma trabalha das 14:00 às 20:00 como dia extra, fora do 5x2, alternando toda semana. O app conta os domingos extras de cada um no mês.
- Feriado é opcional: quem estaria na escala marca se vai. Quem vai faz das 14:00 às 20:00.
- Vésperas de Natal e Ano Novo (24/12 e 31/12): funcionam como feriado aberto. Quem estaria na escala coloca o nome até completar as vagas, das 09:00 às 18:00 (ajustável em Equipe). Cada pessoa pode colocar o nome em só uma das duas: escolheu o 24, o 31 fica travado (e o contrário).
- Trocas:
  - **Folga** (segunda a sábado): o colega aceita, depois a gestão aprova.
  - **Domingo** (com alguém da outra turma): o colega aceita, depois a gestão aprova. O domingo continua com 2 pessoas.
  - **Horário de um dia**: a gestão aprova.
  - A troca aprovada é lançada na escala.

Papéis: Funcionário, Gestão e Administrador Master. Login com nome de usuário ou e-mail; o e-mail é opcional e não precisa de confirmação.

## Senha provisória (v0.7.2)

- Em **Usuários**, o Admin Master toca em **Redefinir senha** e a senha da pessoa vira `123mudar`. O banco guarda só o hash, marca a conta como "precisa trocar a senha" (`usuarios.trocar_senha`) e derruba as sessões abertas dela.
- No próximo login com `123mudar`, o app abre direto a tela **Nova senha** (nova senha + confirmar). Até trocar, o servidor recusa qualquer outra rota da API (só passa `PUT /api/me/senha`), para todos os papéis.
- A nova senha precisa ter pelo menos 6 caracteres, as duas precisam ser iguais e não pode ser `123mudar`. Ao salvar, a marca sai, as outras sessões da pessoa são encerradas e ela entra no painel.
- Em **Conta**, a troca comum agora também pede a confirmação da nova senha.
- A coluna `trocar_senha` é criada sozinha no boot (sem SQL manual). Criar o Admin Master pelo script ou pelo SQL limpa a marca.

## Calendário e vésperas (v0.7.3)

- **Semana do Início:** no celular cada dia vira um quadrinho com o código do quadro da Escala (`T` trabalho, `D` domingo extra, `F✓` feriado com o nome na lista, `?` vaga aberta, `×` empresa fechada, listras para folga). Tocar num dia mostra o resumo embaixo (status, horário, nome do feriado). Com espaço (área da semana a partir de 680px, por container query) o dia vira cartão com o texto inteiro, sem sair do quadro. Entrada curta em cascata (25ms por dia) e nada de animação com `prefers-reduced-motion`.
- **Quadro da Escala:** cada dia tem no mínimo 36px; no mês a tabela rola dentro do próprio quadro e o texto não vaza da célula.
- **Folgas:** aparecem só o 24 e o 31 do próximo fim de ano (`Escala.vesperasDaVez`); as vésperas de 2027 continuam no banco e entram sozinhas quando chegar a vez.
- **Uma véspera por pessoa:** com o nome no 24, o 31 fica travado (e o contrário), com aviso e cadeado na tela. O servidor confere de novo em `POST /api/escolhas` (409) e trava por pessoa, para dois toques juntos não passarem.
- Horário das vésperas: **09:00 às 18:00** (padrão; a gestão ainda pode mudar em Equipe).

## Imprimir a escala (v0.7.4)

- Em **Escala** tem o botão **Imprimir** (para todos os papéis). Ele imprime o mês aberto na visão Mês; na visão Semana, o mês em que cai a quinta-feira da semana. O nome do mês aparece no botão.
- O app monta a folha (`lib/folha.js`) e abre a impressão do navegador, onde dá para imprimir ou salvar em PDF.
- Folha A4 em pé, uma página: logo e mês no topo, uma linha por dia com o horário de quem trabalha, `folga`, `vaga` (feriado ou véspera com vaga aberta) ou `fechado`. A última coluna mostra a turma do domingo, os feriados e as vésperas com os nomes da lista e o horário (★ no dia). Linha grossa no começo de cada semana, domingos em cinza.
- Embaixo: a folga da semana de cada pessoa no mês (com "previsão" quando o revezamento ainda não gravou), os domingos extras de cada um, os horários das turmas, legenda e rodapé com quem imprimiu, data e hora e a versão.
- CSS de impressão: some menu, botões, avisos e animações; fundo branco; legível em preto e branco (as folgas têm listras finas e texto, não dependem de cor).

## Mudança de horário com data (v0.7.5)

- Em **Equipe**, o painel **Mudança de horário com data** agenda o horário novo das turmas a partir de um dia (hoje ou depois). Dá para trocar o horário da mesma data ou **Cancelar mudança** enquanto ela não começou.
- Fica gravado na config (`periodos_horario`: lista de `{ desde, A, B }`). Cada período vale a partir de `desde` e troca só as turmas que traz; antes dele vale o horário de base. Assim os dias antigos guardam o horário antigo, na tela e na folha impressa.
- Aviso no Início, no Painel e na Escala desde que a mudança é marcada até uma semana depois de começar: "A partir de segunda, 21/12, a escala passa a ser 5x2: turma A das 10:00 às 17:12 e turma B das 14:48 às 22:00".
- A folha impressa do mês da mudança traz o aviso no topo, a linha do dia com "Horário novo a partir de hoje" e, em Horários, até quando valeu o antigo e desde quando vale o novo.
- O formulário de Horários em Equipe mostra o horário que vale hoje. Se a mudança já começou, salvar ali grava na mudança (os dias antes dela não mudam). A regra está em `lib/config.js`.
- Domingo e feriado (14:00 às 20:00) e vésperas (09:00 às 18:00) seguem como estão.

## Quadro do mês (v0.7.6)

- Todos os dias com a mesma largura e o mesmo cabeçalho (dia da semana em cima, número com dois dígitos embaixo), em tabela de largura fixa. O mês inteiro cabe no computador; no celular o quadro rola de lado e já abre com o dia de hoje à vista.
- O cabeçalho usa classes próprias (`b-hoje`, `b-fer`, `b-dom`). Antes usava `td` e `hol`, que batiam com o `.td` do tema (escondia o dia de hoje no modo claro) e com o `.hol` da lista de feriados (o 24, o 25 e o 31 viravam grade e saíam do lugar).
- Hoje fica com o número num quadrinho azul; feriado e véspera com uma faixa amarela em cima; domingo com fundo cinza claro.
- Na visão Semana da Escala, cada dia de trabalho mostra o horário embaixo do código. A legenda, o texto "Como a escala gira", o Início e as turmas em Equipe mostram o horário do período que está na tela (com antes e depois quando muda no meio).

## Revisão no padrão EFCSYS (v0.8.0)

- Telas revisadas com o efcsys-skills (efcsys-standard, design-direction, ui-ux). Perfil visual do projeto em `ux-profile.md`.
- Equipe: uma linha por pessoa com Turma A / Turma B / Fora, horários em linhas "entrada às saída", mudança com data no mesmo formato, domingos extras em blocos e cobertura em largura total.
- Folgas: cada dia em linha com quem está nele e a ação ao lado; gestão muda o dia numa grade compacta.
- Feriados, vésperas e usuários com texto em frase, sem metadados separados por "·" nem pills.
- Conta: nome, papel, Sair e a assinatura com a versão. Login com o mesmo layout; a transição em onda para o painel não mudou.

## Escala com controles parados (v0.8.1)

- Na tela Escala, Imprimir, Semana/Mês e ‹ Hoje › ficam sempre no mesmo lugar ao trocar de semana ou de mês: o botão Imprimir tem largura fixa (cabe "Imprimir fevereiro") e o período usa dois dígitos no dia ("06 set a 12 set").

## Correções da revisão de bugs (v0.8.2)

- Folga na semana que vira o mês: a folga seguia o dia do calendário, então na semana em que o mês muda (ex.: 29/03 a 04/04/2027) uma pessoa ficava sem folga e outra com duas. Agora a semana inteira segue o mês em que começou (o da segunda-feira); a folga desse mês já está marcada quando a semana começa. Dezembro e janeiro não mudam. A folha avisa quando o começo do mês segue a folga do mês anterior.
- Horários de hoje em Equipe: digitar ali o horário de uma mudança que ainda vai começar gravava esse horário também para os dias antes da mudança. Agora o servidor recusa e explica; o texto do formulário diz até quando vale o horário de hoje.
- Leituras dentro das transações de folgas uma de cada vez (o pg avisava que várias juntas no mesmo client deixam de funcionar na próxima versão).

## Troca da folga que cai na véspera (v0.8.3)

- Troca de folga agora é só com alguém da outra turma (a lista de colegas e o servidor seguem a mesma regra), como a de domingo.
- Se a folga de alguém cai na véspera de Natal ou de Ano Novo (ou num feriado aberto), dá para trocar essa folga com alguém da outra turma: a pessoa folga em outro dia, passa a poder colocar o nome na lista da véspera, e o colega folga na véspera. Não vale com colega que já está na lista desse dia, nem em feriado com a empresa fechada. Pedir folga num dia de véspera continua sendo pela lista.

## Estrutura

- `server.js` · servidor Express (API, sessão em cookie httpOnly, páginas 404 e de erro)
- `lib/escala.js` · regra da escala, usada pelo servidor e pelo navegador
- `lib/senha.js` · senha provisória e regra da nova senha
- `lib/folha.js` · folha do mês para imprimir (servida em `/folha.js`)
- `lib/config.js` · gravação dos horários e da mudança de horário com data
- `db/schema.sql` · tabelas (inclusive `folgas_mes`), feriados de 2026–2027 (nacionais, Sergipe e Aracaju) e vésperas
- `test/` · testes da regra da escala, da senha, dos horários, da folha de impressão e das telas (`npm test`)
- `db/criar-master.sql` e `scripts/criar-master.js` · criar o Administrador Master
- `public/` · app (HTML, CSS, JS), manifest, ícones, service worker, offline, 404 e erro

As tabelas ficam no schema `escala5x2` (variável `DB_SCHEMA`), então o app pode dividir o banco `efcsys` com os outros apps sem misturar.

## Variáveis de ambiente

| Nome | Para quê |
| --- | --- |
| `PORT` | Porta do servidor (padrão 80) |
| `NODE_ENV` | `production` no deploy (cookie seguro) |
| `DATABASE_URL` | Conexão do PostgreSQL |
| `DB_SCHEMA` | Schema das tabelas (padrão `escala5x2`) |
| `DATABASE_SSL` | `true` se o banco exigir SSL e a URL não tiver `sslmode=require` |
| `JWT_SECRET` | Segredo das sessões, 32+ caracteres. Também cifra os cadastros das duas etapas: trocar invalida todos |
| `DUAS_ETAPAS` | `opcional` (padrão), `obrigatoria` ou `desligada`. Ver "Duas etapas (v0.13.0)" |
| `MASTER_NOME`, `MASTER_LOGIN`, `MASTER_EMAIL`, `MASTER_SENHA` | Admin Master criado no primeiro boot, se ainda não houver nenhum |

Veja `.env.example`. Nunca envie o `.env` para o GitHub.

## Rodar

```bash
npm install
npm start
```

O servidor cria o schema e as tabelas sozinho no primeiro boot. `GET /health` responde `{ ok, versao }`.

## Admin Master

O jeito mais simples é preencher `MASTER_LOGIN` e `MASTER_SENHA` antes do primeiro boot. Para criar ou trocar a senha depois:

```bash
DATABASE_URL=... node scripts/criar-master.js eric NOVA-SENHA seu@email.com "Eric Filipe"
```

Ou rode `db/criar-master.sql` no banco, trocando login, e-mail e senha.

## Shard Cloud

Linguagem Node, branch `main`, comando de início `npm start` (ou entrada `server.js`). Coloque as variáveis no painel da Shard.

## Férias e folha de ponto (v0.9.0)

- **Férias** (Equipe, só gestão e Admin Master): escolha a pessoa, o primeiro e o último dia. Nesses dias ela sai da escala (`Fé` no quadro, "férias" na folha impressa e na folha de ponto), não conta na cobertura, não entra em lista de feriado nem em troca. Até 60 dias por lançamento e um período por vez por pessoa (o servidor recusa datas que encostam em outro período). **Tirar férias** apaga só o período: nada da escala é apagado ao lançar (folgas do mês, trocas, listas de feriado), então a escala volta como era.
- **Folgas recalculadas:** as folgas da semana dos outros continuam uma por dia, de segunda a quinta, no dia que já tinham no mês.
- **Horários recalculados (cobrir a turma):** ligado por padrão em cada período. No dia de segunda a sábado em que a turma de quem saiu fica sem ninguém (a folga de quem ficou nela), uma pessoa da outra turma faz o horário dessa turma, revezando entre quem está na escala naquele dia, em ordem alfabética, desde que a outra turma não fique sem ninguém. No quadro aparece `T` com a turma em cima (`Tᴬ`), na folha "10:00–17:12 (A)" e na folha de ponto "cobre turma A". Domingo, feriado e véspera não são cobertos (domingo seria um domingo extra a mais): esses dias ficam em vermelho em "Na escala" e aparecem em Equipe como "ainda com gente de menos". Desligando "Cobrir", ninguém muda de horário.
- **Avisos:** o Painel da gestão mostra quem está ou vai sair de férias nas próximas duas semanas; o Início do funcionário mostra as férias dele.
- **Folha de ponto** (Escala → Folha de ponto): escolha o mês e, na gestão, a pessoa ou todas (uma página A4 por pessoa). O funcionário imprime a dele. Cada dia traz a escala prevista (horário, domingo extra, feriado, cobertura) e as colunas Entrada, Saída intervalo, Volta intervalo, Saída, Hora extra e Observações. Folga, domingo de folga, feriado fechado e férias vêm escritos na linha ("Folga referente à escala 5x2"). Embaixo: resumo do mês (dias de trabalho, folgas da escala 5x2, domingos de folga e extras, feriados, férias, dias cobrindo a outra turma), o quadro "Sobre as folgas" explicando que as folgas são da escala 5x2 e as linhas para a assinatura do funcionário e da gestão.
- Banco: tabela nova `ferias` (id, funcionario_id, inicio, fim, cobrir, obs, criado_por, criado_em), criada sozinha no boot pelo `db/schema.sql` (`CREATE TABLE IF NOT EXISTS`). Nada é alterado nas tabelas que já existem.
- Regras em `lib/escala.js` (`feriasEm`, `coberturaFerias`, `cobre`, `turmaNoDia`) e folha de ponto em `lib/folha.js` (`ponto`, `previsto`). Testes em `test/ferias.test.js`.
- **Hora extra** na folha de ponto: duas colunas (Início e Fim) em todo dia, inclusive folga e feriado (se chamarem para trabalhar); só a linha de férias fica fechada. (A linha do total de horas extras no resumo saiu na v0.9.1, a pedido do Eric.)
- **Observações** (v0.9.1): no lugar da coluna Assinatura de cada dia, uma coluna Observações, aberta em todos os dias (férias também). As linhas de assinatura do funcionário e da gestão no fim da folha continuam.
- **Horário intermediário nas férias** (v0.9.1, regra da gestão): ao lançar as férias, a gestão escolhe quem da outra turma faz o horário intermediário (padrão 13:00 às 20:12) e pode mudar o horário. Essa pessoa fica nele de segunda a sábado enquanto durarem as férias; domingo extra, feriado e véspera seguem o horário próprio e a folga dela não muda. No dia em que a turma de quem saiu fica sem ninguém (ex.: segunda, folga da Leilane), ela faz o horário dessa turma (10:00 às 17:12), escolha do Eric em 20/12. Substitui o revezamento automático da v0.9.0 (a regra antiga só vale para períodos gravados com "cobrir", que a tela não grava mais). No quadro aparece `Tᴵ`, na folha "13:00–20:12 (I)" e na folha de ponto "intermediário". Banco: colunas novas `intermediario_id`, `inter_ini`, `inter_fim` em `ferias` (`ADD COLUMN IF NOT EXISTS`).
- Cabeçalho da folha de ponto (v0.9.1): só a logo e o título "Folha de ponto", sem o nome do app (pedido do Eric).
- **Substituto na folga** (v0.9.1, ajuste do Eric em 20/12): ao lançar as férias, a gestão escolhe quem da outra turma substitui quem ficou na turma no dia da folga dele (ex.: Shirley faz 10:00 às 17:12 na segunda, folga da Leilane, nas férias do Rafael). Nos outros dias essa pessoa fica no horário da turma dela. O horário intermediário nos outros dias virou opcional (caixa "Horário intermediário nos outros dias", desmarcada por padrão).

## Ponto digital (v0.10.0)
Controle interno da empresa (sem REP-P, INPI ou certificado), aprovado pelo Eric na simulação de 20/12/2026.
- **Bater ponto** (tela Ponto e atalho no Início): quatro batidas por dia, sempre em ordem (entrada, saída intervalo, volta intervalo, saída). A hora é a do servidor no fuso de Aracaju (`America/Maceio`, UTC-3 o ano todo, sem horário de verão), nunca a do celular. O relógio da tela corre a cada segundo, acertado pela hora do servidor. Só bate quem está na escala para trabalhar no dia; em folga, feriado ou férias quem lança é a gestão. Toque duplo não vira duas batidas (trava por pessoa + 1 minuto entre batidas).
- **Localização**: o app pede só no toque do botão e guarda com a batida (se o celular liberar; sem ela a batida vale igual). A gestão abre no mapa pelo alfinete.
- **Contagem do intervalo**: depois da saída para o intervalo, aparece quanto falta e a hora da volta. A duração fica em Equipe → Horários e regras (`ponto_intervalo`, 15 a 180 min, padrão 60).
- **Ponto da equipe** (gestão e Admin Master): batidas do dia de cada pessoa, situação (folga, entra às, trabalhando, no intervalo, completo, atraso, falta batida), navegação por dia.
- **Ajuste**: a gestão corrige ou lança uma batida com justificativa obrigatória. A hora original fica em `ponto_batidas.hora_original` e cada ajuste vira uma linha em `ponto_ajustes` (de, para, justificativa, quem, quando).
- **Folha de ponto**: preenchida com as batidas (ajuste com `*` e a justificativa em Observações; folga trabalhada entra como hora extra) ou em branco. **Baixar PDF** gera o arquivo no próprio celular (html2canvas + jsPDF em `public/vendor`, carregados só no clique) e mostra os passos do assinador do gov.br (https://assinador.iti.br), sem integração automática.
- Banco: só tabelas novas (`ponto_batidas`, `ponto_ajustes`), `CREATE TABLE IF NOT EXISTS`. Rotas: `GET /api/ponto?de=&ate=`, `POST /api/ponto/bater`, `POST /api/ponto/ajuste`. Regras em `lib/ponto.js` (servidor e navegador).
- "Hoje" da escala no servidor também passou para `America/Maceio`.

## Horário intermediário na folga (v0.10.2)

Em Equipe → Horários e regras: "Quando folgar" (pessoa) e "Fica no intermediário" (outra pessoa), com o horário (padrão 13:00 às 20:12). Nos dias de segunda a sábado em que a primeira pessoa folga, a segunda faz o intermediário. Domingo, feriado, véspera, férias e horário trocado no dia seguem as regras deles. A regra vale da data em que foi salva em diante (`inter_folga.desde`); os dias antes não mudam. Na folha da escala aparece "(I)" e uma nota; na folha de ponto, "intermediário" e a explicação.

## Escala de 6 horas e regras de intermediário (v0.10.3 e v0.10.4, 21/12/2026)

- O RH não deixa aumentar a carga diária: desde 21/12 a turma A é 10:00–16:00, a turma B 16:00–22:00 e o intermediário 13:00–19:00. As vésperas de 24 e 31/12 seguem 09:00–18:00 (horário especial das datas).
- Equipe → Horários e regras: uma caixa por regra de intermediário (e uma vazia para criar outra). Cada regra tem quem fica no intermediário, quem folga (pode marcar mais de uma pessoa) e o horário. Exemplo: o Rafael nas folgas da Shirley e do Eric; a Shirley nas folgas do Rafael e da Leilane. O intermediário não pode passar da carga do dia das turmas.
- Férias: o intermediário sugerido é 13:00–19:00, e a tela mostra os horários das turmas que valem hoje.
- Folha da escala: o mês atual sai de hoje até o fim do mês (com o período no título); traz os domingos de folga e de extra de cada pessoa e avisa que a folga é rotativa (quando o mês repete o anterior e quando muda).

## Precisa de folguista (v0.12.0, 23/12/2026)

- Pedido do Eric (com o Rafael de férias em janeiro): nunca duas folgas no mesmo dia e no mínimo 3 pessoas trabalhando; com menos, o dia precisa de folguista.
- `Escala.cobertura(d).falta`: quantas pessoas faltam no dia. Mínimo de segunda a sábado `cfg.minimo_dia` (3) e no domingo `cfg.minimo_domingo` (2, uma turma). Só marca com alguém de férias no dia (Eric: aparece sozinho quando alguém entra de férias). Empresa fechada, feriado aberto e véspera ficam de fora (seguem a lista).
- Quadro (Início, Escala e Equipe): o número do dia fica em vermelho com "+1" e a lista "Precisa de folguista" aparece embaixo. Folha impressa: linha em vermelho claro, aviso na coluna da direita e o total de dias no fim. Férias em Equipe: "Precisa de folguista" com os dias.

## Folgas do mês para o bot de WhatsApp (v0.11.1, 22/12/2026)

- Rota só de leitura `GET /api/integracao/folgas?mes=AAAA-MM`, com `Authorization: Bearer <INTEGRACAO_TOKEN>`. Sem a variável (ou com menos de 32 caracteres), a rota responde 404.
- Devolve, por pessoa da escala, as folgas de segunda a sábado, os domingos de folga e os dias de férias do mês (já com trocas e ajustes), mais os feriados fechados e as datas com lista. Cálculo em `Escala.resumoMes` (`lib/escala.js`), o mesmo das telas.
- Quem usa: o Bot Agenda Point, que no último dia do mês manda as folgas do mês seguinte num grupo.

## Duas etapas (v0.13.0, 29/12/2026)

- Pedido do Eric: gestão e Admin Master entram com a senha **e** o código do Google Authenticator. Funcionário não muda. Projeto e regras R1 a R8: `docs/projetos/duas-etapas.md` (modelo: Técnica Gestão).
- Variável `DUAS_ETAPAS`: `opcional` (padrão, também sem a variável) cobra o código só de quem já cadastrou; `obrigatoria` leva quem não cadastrou para o cadastro logo depois da senha; `desligada` é a saída de emergência (ninguém é cobrado). Outro valor: o app não sobe e diz por quê no log.
- Primeiro acesso: entrar como sempre, abrir **Conta → Duas etapas → Ligar duas etapas**, digitar a senha, ler o QR no Google Authenticator (no próprio celular: **Abrir no autenticador** ou **Copiar chave**), digitar o código e guardar os 8 códigos de reserva (aparecem uma vez só). Depois de todos os admins cadastrarem, trocar a variável para `obrigatoria`.
- Login: senha certa de admin cobrado não abre sessão; o mesmo card pede o código (ou um código de reserva). A sessão leva a marca da segunda etapa dentro do JWT; sem ela, sessão de admin cobrado não vale (ligar `obrigatoria` derruba as antigas). Senha provisória e troca de senha não pulam o código. App antigo em cache recebe "Feche e abra o app para atualizar antes de entrar."
- Limites: 5 erros matam a etapa (volta para a senha); 10 erros em 15 min ou 30 em 24 h bloqueiam o autenticador da pessoa (contados no banco); o código de reserva continua valendo.
- Trocar de celular: Conta → **Trocar celular ou códigos** (senha + código atual ou de reserva); o antigo vale até o novo ser confirmado e as reservas são trocadas. Perdeu celular e reservas: outro Master usa **Usuários → Zerar duas etapas**. Master único: `DUAS_ETAPAS=desligada`, entrar só com a senha, cadastrar o celular novo em Conta e voltar a variável.
- **Trocar o `JWT_SECRET` invalida os cadastros** (e derruba todas as sessões): zerar e cadastrar de novo, ou `desligada` até lá.
- Banco: tabelas novas `duas_etapas`, `codigos_reserva`, `etapas_pendentes` e `tentativas_2fa` (`CREATE TABLE IF NOT EXISTS` no boot; nada apagado). Segredo cifrado (AES-256-GCM), reservas só em hash; nenhum dos dois vai para o log.
- Rotas: `POST /api/login` (responde `etapa`), `GET /api/etapa`, `POST /api/etapa/confirmar`, `POST /api/duas-etapas/iniciar`, `POST /api/duas-etapas/ativar`, `GET /api/duas-etapas`, `PUT /api/usuarios/:id` com `zerar_duas_etapas`. QR desenhado no servidor com `uqr` (sem dependências).
- Testes: `npm test` (inclui os vetores da RFC 6238 e as telas) e `TEST_DATABASE_URL=postgres://... npm run test:api` num Postgres de teste (R1 a R8; leva uns 3 minutos porque o mesmo código não vale duas vezes).
