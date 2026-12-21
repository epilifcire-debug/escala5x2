'use strict';
// v0.10.2: horário intermediário na folga (sempre que a Shirley folga, o Rafael faz o intermediário).
const test = require('node:test');
const assert = require('node:assert/strict');
const Escala = require('../lib/escala');
const Folha = require('../lib/folha');

const FUNCS = [
  { id: 1, nome: 'Leilane', turma: 'A', folga_fixa: 1, ativo: true },
  { id: 2, nome: 'Rafael', turma: 'A', folga_fixa: 2, ativo: true },
  { id: 3, nome: 'Eric Filipe', turma: 'B', folga_fixa: 3, ativo: true },
  { id: 4, nome: 'Shirley', turma: 'B', folga_fixa: 4, ativo: true }
];
const VESP = [{ data: '2026-12-24', nome: 'Véspera de Natal' }, { data: '2026-12-31', nome: 'Véspera de Ano Novo' }];
const FER = [{ data: '2026-12-25', nome: 'Natal', tipo: 'nacional', fechado: true }];
const REGRA = { de: 4, quem: 2, ini: '13:00', fim: '20:12' };
const montar = (extra = {}, cfg = {}) => Escala.criar(Object.assign({
  config: Object.assign({}, Escala.CONFIG_PADRAO, { folgas_inicio: '2026-12', inter_folga: REGRA }, cfg),
  funcionarios: FUNCS, feriados: FER, vesperas: VESP, ajustes: [], escolhas: [], folgas: []
}, extra));

test('na folga da Shirley (quinta), o Rafael faz o intermediário', () => {
  const E = montar();
  assert.equal(E.status(4, '2026-12-17'), 'F');
  assert.deepEqual(E.horario(2, '2026-12-17'), ['13:00', '20:12']);
  assert.equal(E.intermediario(2, '2026-12-17').folga, true);
  assert.equal(E.intermediario(2, '2026-12-17').funcionario_id, '4');
  // nos outros dias o Rafael fica no horário da turma A
  assert.equal(E.intermediario(2, '2026-12-16'), null);
  assert.deepEqual(E.horario(2, '2026-12-16'), E.horariosEm('2026-12-16').A);
  // só o Rafael: os outros seguem a turma
  assert.equal(E.intermediario(1, '2026-12-17'), null);
});

test('com data de início, os dias antes não mudam', () => {
  const E = montar({}, { inter_folga: Object.assign({}, REGRA, { desde: '2026-12-21' }) });
  assert.equal(E.intermediario(2, '2026-12-17'), null);
  assert.deepEqual(E.horario(2, '2026-12-17'), E.horariosEm('2026-12-17').A);
  assert.equal(E.intermediario(2, '2026-12-31'), null); // véspera
  const d = Array.from({ length: 14 }, (_, i) => Escala.addD(Escala.fromIso('2027-01-04'), i)).find((x) => x.getDay() !== 0 && E.status(4, x) === 'F' && E.status(2, x) === 'T');
  assert.deepEqual(E.horario(2, d), ['13:00', '20:12']); // folga da Shirley em janeiro
});

test('fora da regra: domingo, véspera, feriado, folga do próprio Rafael, férias e sem configuração', () => {
  const E = montar();
  assert.equal(E.intermediario(2, '2026-12-27'), null); // domingo
  assert.equal(E.intermediario(2, '2026-12-24'), null); // véspera (folga da Shirley cai nela)
  assert.equal(E.intermediario(2, '2026-12-22'), null); // folga do Rafael
  const F = montar({ ferias: [{ id: 1, funcionario_id: 4, inicio: '2026-12-14', fim: '2026-12-19', cobrir: true }] });
  assert.equal(F.intermediario(2, '2026-12-17'), null); // Shirley de férias não é folga
  assert.equal(montar({}, { inter_folga: null }).intermediario(2, '2026-12-17'), null);
  assert.equal(montar({}, { inter_folga: { de: 4, quem: 4, ini: '13:00', fim: '20:12' } }).intermediario(4, '2026-12-17'), null);
});

test('folga trocada para o sábado (26/12) também leva o Rafael ao intermediário; horário trocado no dia vence a regra', () => {
  const aj = [{ funcionario_id: 4, data: '2026-12-24', status: 'T' }, { funcionario_id: 4, data: '2026-12-26', status: 'F' }];
  const E = montar({ ajustes: aj });
  assert.deepEqual(E.horario(2, '2026-12-26'), ['13:00', '20:12']);
  const G = montar({ ajustes: aj.concat([{ funcionario_id: 2, data: '2026-12-26', ini: '11:00', fim: '18:12' }]) });
  assert.equal(G.intermediario(2, '2026-12-26'), null);
  assert.deepEqual(G.horario(2, '2026-12-26'), ['11:00', '18:12']);
});

test('folhas explicam o intermediário na folga', () => {
  const E = montar();
  const o = { ano: 2026, mes: 11, agora: new Date(2026, 11, 21, 10, 0), versao: 'v0.10.2' };
  const esc = Folha.montar(E, o);
  assert.match(esc, /Quando Shirley folga, Rafael trabalha das <span class="m">13:00<\/span> às <span class="m">20:12<\/span>/);
  assert.match(esc, /13:00–20:12 \(I\)/);
  const fp = Folha.ponto(E, Object.assign({ ids: ['2'] }, o));
  assert.match(fp, /na folga de Shirley/);
  assert.doesNotMatch(fp, /por causa das férias/);
  // sem a regra, nada disso aparece
  assert.doesNotMatch(Folha.montar(montar({}, { inter_folga: null }), o), /Horário intermediário/);
});

test('folha da escala com desde: só de 21 a 31/12, com o período no título', () => {
  const E = montar();
  const h = Folha.montar(E, { ano: 2026, mes: 11, desde: '2026-12-21', agora: new Date(2026, 11, 21, 10, 0), versao: 'x' });
  assert.match(h, /fl-per">de <span class="m">21\/12<\/span> a <span class="m">31\/12<\/span>/);
  assert.doesNotMatch(h, /<span class="m">20<\/span> dom/);
  assert.match(h, /<span class="m">21<\/span> seg/);
  assert.match(h, /<span class="m">31<\/span> qui/);
  const t = Folha.montar(E, { ano: 2026, mes: 11, agora: new Date(2026, 11, 21, 10, 0), versao: 'x' });
  assert.doesNotMatch(t, /fl-per/);
  assert.match(t, /<span class="m">01<\/span> ter/);
});

test('folha da escala avisa que a folga é rotativa (sem o aviso quando o revezamento está desligado)', () => {
  const o = { ano: 2026, mes: 11, agora: new Date(2026, 11, 21, 10, 0), versao: 'x' };
  assert.match(Folha.montar(montar(), o), /A folga da semana é rotativa e muda de dia na virada do mês\./);
  assert.doesNotMatch(Folha.montar(montar({}, { revezar: false }), o), /rotativa/);
});

test('regra com mais de uma pessoa: o Rafael faz o intermediário nas folgas da Shirley e do Eric', () => {
  const E = montar({}, { inter_folga: { de: [4, 3], quem: 2, ini: '13:00', fim: '19:00' } });
  assert.equal(E.status(3, '2026-12-16'), 'F'); // quarta, folga do Eric
  assert.deepEqual(E.horario(2, '2026-12-16'), ['13:00', '19:00']);
  assert.equal(E.intermediario(2, '2026-12-16').funcionario_id, '3');
  assert.deepEqual(E.horario(2, '2026-12-17'), ['13:00', '19:00']); // quinta, folga da Shirley
  assert.equal(E.intermediario(2, '2026-12-17').funcionario_id, '4');
  assert.equal(E.intermediario(2, '2026-12-14'), null); // segunda, folga da Leilane
  const h = Folha.montar(E, { ano: 2026, mes: 11, agora: new Date(2026, 11, 21, 10, 0), versao: 'x' });
  assert.match(h, /Quando Shirley ou Eric folga, Rafael trabalha das <span class="m">13:00<\/span> às <span class="m">19:00<\/span>/);
  const fp = Folha.ponto(E, { ano: 2026, mes: 11, agora: new Date(2026, 11, 21, 10, 0), versao: 'x', ids: ['2'] });
  assert.match(fp, /na folga de (Shirley e Eric|Eric e Shirley)/);
});

test('duas regras: Rafael nas folgas da Shirley e do Eric, Shirley nas folgas do Rafael e da Leilane', () => {
  const E = montar({}, { inter_folga: [
    { de: [4, 3], quem: 2, ini: '13:00', fim: '19:00', desde: '2026-12-21' },
    { de: [2, 1], quem: 4, ini: '13:00', fim: '19:00', desde: '2026-12-21' }
  ] });
  assert.deepEqual(E.horario(4, '2026-12-21'), ['13:00', '19:00']); // segunda, folga da Leilane: Shirley
  assert.equal(E.intermediario(4, '2026-12-21').funcionario_id, '1');
  assert.deepEqual(E.horario(4, '2026-12-22'), ['13:00', '19:00']); // terça, folga do Rafael: Shirley
  assert.deepEqual(E.horario(2, '2026-12-23'), ['13:00', '19:00']); // quarta, folga do Eric: Rafael
  assert.deepEqual(E.horario(2, '2026-12-28'), E.horariosEm('2026-12-28').A); // segunda, Rafael na turma A
  assert.equal(E.intermediario(4, '2026-12-14'), null); // antes da data da regra
  const h = Folha.montar(E, { ano: 2026, mes: 11, desde: '2026-12-21', agora: new Date(2026, 11, 21, 10, 0), versao: 'x' });
  assert.match(h, /Quando Shirley ou Eric folga, Rafael trabalha/);
  assert.match(h, /Quando Rafael ou Leilane folga, Shirley trabalha/);
});

test('folha da escala explica semana, domingo alternado e folga rotativa com exemplo', () => {
  const E = montar();
  const h = Folha.montar(E, { ano: 2026, mes: 11, agora: new Date(2026, 11, 21, 10, 0), versao: 'x' });
  assert.match(h, /Como funcionam as folgas/);
  assert.match(h, /<b>Domingo:<\/b> é a segunda folga da semana, alternada por turma/);
  assert.match(h, /<b>Folga rotativa:<\/b> A folga da semana é rotativa/);
  assert.match(h, /<b>Exemplo:<\/b> em (dezembro|janeiro), Leilane segunda, Rafael terça, Eric quarta e Shirley quinta; em (janeiro|fevereiro), /);
  const sem = Folha.montar(montar({}, { revezar: false }), { ano: 2026, mes: 11, agora: new Date(2026, 11, 21, 10, 0), versao: 'x' });
  assert.match(sem, /<b>Domingo:<\/b>/);
  assert.doesNotMatch(sem, /rotativa|Exemplo/);
});
