# Perfil visual do projeto · Escala 5x2

Ler antes de qualquer mudança de layout, cor, tipografia ou texto de interface. Base: efcsys-skills (efcsys-standard, design-direction, ui-ux, pwa).

## Assunto
- Produto e trabalho principal: escala de trabalho de uma equipe pequena em duas turmas (5x2), com folgas do mês, domingos extras, feriados e vésperas, trocas e a folha impressa.
- Quem usa: funcionários no celular (ver a semana, escolher a folga, pedir troca); gestão e Admin Master no computador e no celular (montar turmas, horários, aprovar, imprimir).
- Vocabulário: turma, folga, domingo extra, véspera, revezamento, troca, cobertura, folha.

## Identidade
- Logo: "Escala de Trabalho, gestão de turnos" (relógio com setas em azul-marinho, azul e verde). Logo e símbolo com fundo transparente, versão clara e escura.
- Elemento memorável (um só): as listras finas da folga (hatch). Aparecem no quadro, na semana, no login e na folha impressa.
- Tom: técnico e calmo, de quadro de horários.

## Cores (do logo)
| Nome | Claro | Escuro | Papel |
|---|---|---|---|
| Fundo | #F2F6FA | #0E1524 | 60% |
| Superfície | #FFFFFF / #F6F9FC | #151E31 / #1B263C | 30% (painéis, barra lateral) |
| Texto | #1E2A44 | #E8EDF4 | texto |
| Destaque | #1677C0 | #4FA8EC | ações, foco, dia de hoje (10%) |
| Turma A | #1F4E8C | #8DB0EC | categoria |
| Turma B | #148A5E | #45CF97 | categoria |
| Aviso | #9A6700 | #E3B341 | feriado e véspera |

## Tipografia
- Interface: IBM Plex Sans. Motivo: neutra e técnica, combina com quadro de horários.
- Horas e números: IBM Plex Mono (tabular), para os horários alinharem no quadro e na folha.
- Pesos: 400 / 500 / 600. Corpo 16px, secundário 14px, meta 12–13px.

## Padrões de página
| Rota | Padrão |
|---|---|
| Início (funcionário) | dashboard (semana em faixa de 7 dias) |
| Painel (gestão) | dashboard |
| Escala | quadro (board) semana/mês + impressão |
| Folgas | lista por dia, com escolha |
| Trocas / Aprovações | formulário + lista |
| Equipe | configurações (turmas, horários, mudança com data, extras, cobertura) |
| Usuários | lista |
| Conta | configurações |

## Movimento
- Momento orquestrado: transição em onda do login para o painel (não mexer sem pedido do Eric).
- Semana do Início: cascata curta (25ms por dia). Sem animação com prefers-reduced-motion.
- ColorBends: não usar (tela de trabalho densa).

## Proibido neste projeto
- Itens da lista de design-direction (degradê decorativo, glassmorphism, rótulo em maiúsculas acima de título, pills em metadado, fundo animado).
- Mais de um botão primário por bloco.
- Classes genéricas no quadro que batem com outras regras (ex.: `.td`, `.hol`): o quadro usa `b-*`.

## Revisão v0.8.0 (19/12/2026)
- Equipe refeita: uma lista de pessoas com seletor Turma A / Turma B / Fora (antes cada pessoa aparecia duas vezes), horários em linhas "entrada às saída", mudança com data no mesmo formato, domingos extras em blocos e cobertura em largura total.
- Folgas: cada dia em linha com quem está nele e a ação ao lado; botões sem destaque primário repetido; gestão muda o dia em grade compacta.
- Feriados e vésperas: texto em frase ("Quinta, das 09:00 às 18:00. 1 de 2 vagas preenchidas.") no lugar de metadados com "·".
- Usuários: papel e usuário em frase, sem pills. Conta: bloco com nome, papel e Sair, e a assinatura com a versão (alcance no celular).
- Login: layout mantido; a transição em onda para o painel não foi mexida.
- Conferido em 375px e 1280px, claro e escuro.

## v0.9.0 (20/12/2026)
- Férias no quadro: célula `Fé` com fundo `--acsoft` (não usa as listras, que são da folga). Cobertura: `T` com a letra da turma em cima.
- Folha de ponto no mesmo estilo da folha do mês (A4 em pé, Plex Sans e Plex Mono, listras finas na folga), uma página por pessoa.
- Botão "Folha de ponto" ao lado de Imprimir, com a mesma largura fixa; no celular os dois dividem a linha.

## Ponto digital (v0.10.0, 20/12/2026)
- Rota Ponto: funcionário vê um cartão de bater ponto (relógio grande em mono, quatro botões em grade 4×1 no computador e 2×2 no celular, o próximo em azul de destaque, os feitos em verde suave) e ao lado o dia e os últimos dias. Gestão vê a tabela da equipe com rolagem lateral no celular.
- Contagem do intervalo em painel azul suave (passou do tempo: amarelo de aviso), com barra fina.
- Barra de baixo do celular com 6 itens (texto 11px).
