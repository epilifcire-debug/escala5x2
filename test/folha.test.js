'use strict';
// Folha da escala para imprimir: uma linha por dia, folgas, domingos, feriados e vésperas, rodapé.
const test = require('node:test');
const assert = require('node:assert/strict');
const Escala = require('../lib/escala');
const Folha = require('../lib/folha');

const FUNCS = [
  { id: 1, nome: 'Leilane', turma: 'A', folga_fixa: 1, ativo: true },
  { id: 2, nome: 'Rafael', turma: 'A', folga_fixa: 2, ativo: true },
  { id: 3, nome: 'Eric Filipe', turma: 'B', folga_fixa: 3, ativo: true },
  { id: 4, nome: 'Shirley <b>', turma: 'B', folga_fixa: 4, ativo: true },
  { id: 5, nome: 'Inativo', turma: 'A', folga_fixa: 1, ativo: false }
];
function E(extra = {}) {
  return Escala.criar(Object.assign({
    config: Object.assign({}, Escala.CONFIG_PADRAO, { folgas_inicio: '2026-12', turma_domingo_par: 'B' }),
    funcionarios: FUNCS,
    feriados: [{ data: '2026-12-25', nome: 'Natal', tipo: 'nacional', fechado: true }, { data: '2026-12-08', nome: 'Nossa Senhora da Conceição', tipo: 'municipal', fechado: false }],
    vesperas: [{ data: '2026-12-24', nome: 'Véspera de Natal' }, { data: '2026-12-31', nome: 'Véspera de Ano Novo' }],
    escolhas: [{ funcionario_id: 3, data: '2026-12-31', vai: true }],
    folgas: FUNCS.slice(0, 4).map((f) => ({ mes: '2026-12', funcionario_id: f.id, dia: f.folga_fixa, origem: 'revezamento' })),
    ajustes: []
  }, extra));
}
const agora = new Date(2026, 11, 19, 0, 45);
const folha = (e, o = {}) => Folha.montar(e, Object.assign({ ano: 2026, mes: 11, agora, versao: 'v0.7.4', quem: 'Eric Filipe', logo: '/icons/simbolo-claro.webp' }, o));

test('folha de dezembro: 31 dias, título, ativos só, rodapé com data e versão', () => {
  const h = folha(E());
  assert.equal((h.match(/<th class="d"><span class="m">/g) || []).length, 31);
  assert.match(h, /dezembro de 2026/);
  assert.equal((h.match(/<th class="p">/g) || []).length, 4); // o inativo fica fora
  assert.doesNotMatch(h, /Inativo/);
  assert.match(h, /Impresso por Eric Filipe em <span class="m">19\/12\/2026 às 00:45<\/span>/);
  assert.match(h, /by: efcsys <span class="m">v0\.7\.4<\/span>/);
  assert.match(h, /src="\/icons\/simbolo-claro\.webp"/);
  assert.doesNotMatch(h, /undefined|NaN|null/);
});

test('nomes são escapados', () => {
  const h = folha(E());
  assert.match(h, /Shirley/);
  assert.doesNotMatch(h, /Shirley <b>/);
});

test('células: horário de quem trabalha, folga no dia da folga, fechado no feriado nacional', () => {
  const e = E();
  const f = (id) => e.funcs.find((x) => x.id === id);
  // 07/12/2026 é segunda: Leilane folga, Rafael trabalha 10–16, Eric 16–22
  assert.deepEqual(Folha.celula(e, f(1), new Date(2026, 11, 7)), { cls: 'f', txt: 'folga' });
  assert.deepEqual(Folha.celula(e, f(2), new Date(2026, 11, 7)), { cls: 't', txt: '10:00–16:00' });
  assert.deepEqual(Folha.celula(e, f(3), new Date(2026, 11, 7)), { cls: 't', txt: '16:00–22:00' });
  assert.equal(Folha.celula(e, f(2), new Date(2026, 11, 25)).txt, 'fechado');
  // domingo 20/12: turma B trabalha das 14:00 às 20:00, turma A folga
  assert.equal(Folha.celula(e, f(3), new Date(2026, 11, 20)).txt, '14:00–20:00');
  assert.equal(Folha.celula(e, f(1), new Date(2026, 11, 20)).txt, 'folga');
  // véspera 31/12 (quinta): Eric na lista, 09:00–18:00; Shirley tem folga na quinta
  assert.equal(Folha.celula(e, f(3), new Date(2026, 11, 31)).txt, '09:00–18:00');
  assert.equal(Folha.celula(e, f(1), new Date(2026, 11, 31)).txt, 'vaga');
});

test('observações: domingo com a turma, feriado fechado e véspera com inscritos e horário', () => {
  const e = E();
  assert.equal(Folha.observacao(e, new Date(2026, 11, 20)), 'Domingo extra: turma B');
  assert.equal(Folha.observacao(e, new Date(2026, 11, 27)), 'Domingo extra: turma A');
  assert.match(Folha.observacao(e, new Date(2026, 11, 25)), /Natal<\/b> · empresa fechada/);
  const v = Folha.observacao(e, new Date(2026, 11, 31));
  assert.match(v, /Véspera de Ano Novo/);
  assert.match(v, /09:00–18:00/);
  assert.match(v, /Eric \(<span class="m">1<\/span> de <span class="m">2<\/span>\)/);
  assert.match(Folha.observacao(e, new Date(2026, 11, 24)), /ninguém na lista/);
  assert.equal(Folha.observacao(e, new Date(2026, 11, 7)), '');
});

test('resumo: folga da semana de cada um, domingos extras e horários', () => {
  const h = folha(E());
  assert.match(h, /<b>Leilane<\/b> segunda/);
  assert.match(h, /<b>Rafael<\/b> terça/);
  assert.match(h, /<b>Eric<\/b> quarta/);
  assert.match(h, /Domingos no mês/);
  assert.match(h, /<b>Leilane<\/b> folga <span class="m">\d\d(, \d\d)*( e \d\d)?<\/span> · extra <span class="m">\d\d/);
  assert.match(h, /Turma A <span class="m">10:00–16:00<\/span>/);
  assert.match(h, /Vésperas 24 e 31\/12 <span class="m">09:00–18:00<\/span>/);
});

test('mês futuro sem folgas gravadas marca como previsão', () => {
  const h = folha(E(), { ano: 2027, mes: 0 });
  assert.match(h, /janeiro de 2027/);
  assert.match(h, /\(previsão\)/);
  assert.equal((h.match(/<th class="d"><span class="m">/g) || []).length, 31);
});

test('fevereiro tem 28 linhas e sem funcionários a folha avisa', () => {
  assert.equal((folha(E(), { ano: 2027, mes: 1 }).match(/<th class="d"><span class="m">/g) || []).length, 28);
  const vazio = folha(E({ funcionarios: [] }));
  assert.match(vazio, /Ainda não há funcionários na escala/);
  assert.doesNotMatch(vazio, /undefined|NaN/);
});

// v0.7.5: mudança de horário com data (a partir de segunda, 21/12/2026)
const MUD = { desde: '2026-12-21', A: ['10:00', '17:12'], B: ['14:48', '22:00'] };
function Em() {
  return E({ config: Object.assign({}, Escala.CONFIG_PADRAO, { folgas_inicio: '2026-12', turma_domingo_par: 'B', periodos_horario: [MUD] }) });
}

test('mudança de horário: antes de 21/12 vale o antigo, a partir de 21/12 o novo', () => {
  const e = Em(), f = (id) => e.funcs.find((x) => x.id === id);
  assert.deepEqual(e.horario(2, '2026-12-19'), ['10:00', '16:00']);   // sábado antes
  assert.deepEqual(e.horario(3, '2026-12-19'), ['16:00', '22:00']);
  assert.deepEqual(e.horario(2, '2026-12-22'), ['10:00', '17:12']);   // terça depois
  assert.deepEqual(e.horario(3, '2026-12-22'), ['14:48', '22:00']);
  assert.deepEqual(e.horario(3, '2026-12-27'), ['14:00', '20:00']);   // domingo continua 14–20
  assert.deepEqual(e.horario(3, '2026-12-31'), ['09:00', '18:00']);   // véspera continua 09–18
  assert.deepEqual(e.horariosEm('2026-12-20').A, ['10:00', '16:00']);
  assert.deepEqual(e.horariosEm('2026-12-21').B, ['14:48', '22:00']);
  assert.equal(Folha.celula(e, f(4), new Date(2026, 11, 21)).txt, '14:48–22:00');
  assert.equal(Folha.celula(e, f(4), new Date(2026, 11, 18)).txt, '16:00–22:00');
});

test('mudança de horário ignora período com data ou hora inválida', () => {
  const e = E({ config: Object.assign({}, Escala.CONFIG_PADRAO, { periodos_horario: [{ desde: '2026-13-01', A: ['10:00', '17:00'] }, { desde: '2026-12-21', A: ['18:00', '10:00'], B: ['14:48', '22:00'] }] }) });
  assert.equal(e.periodos.length, 1);
  assert.deepEqual(e.horariosEm('2026-12-22').A, ['10:00', '16:00']);
  assert.deepEqual(e.horariosEm('2026-12-22').B, ['14:48', '22:00']);
});

test('folha de dezembro com a mudança: aviso no topo, linha do dia 21 e horários antes e depois', () => {
  const h = folha(Em());
  assert.match(h, /class="fl-aviso">A partir de segunda, 21\/12, a escala passa a ser 5x2: turma A das <span class="m">10:00<\/span> às <span class="m">17:12<\/span> e turma B das <span class="m">14:48<\/span> às <span class="m">22:00<\/span>/);
  assert.match(h, /Horário novo a partir de hoje/);
  assert.match(h, /Turma A <span class="m">10:00–16:00<\/span> até 20\/12, <span class="m">10:00–17:12<\/span> a partir de 21\/12/);
  assert.match(h, /Turma B <span class="m">16:00–22:00<\/span> até 20\/12, <span class="m">14:48–22:00<\/span> a partir de 21\/12/);
  assert.match(h, /Domingo e feriado <span class="m">14:00–20:00<\/span><\/span>/);
  assert.doesNotMatch(h, /undefined|NaN/);
  const jan = folha(Em(), { ano: 2027, mes: 0 });
  assert.doesNotMatch(jan, /fl-aviso/);
  assert.match(jan, /Turma A <span class="m">10:00–17:12<\/span><\/span>/);
});

test('v0.8.2: folha avisa quando o começo do mês segue a folga do mês anterior', () => {
  const html = Folha.montar(E(), { ano: 2027, mes: 5, agora: new Date(2027, 4, 20, 10, 0), versao: 'v0.8.2' });
  assert.match(html, /De 01 a 03\/06 vale a folga de maio, porque a semana começou em maio\./);
  const dez = Folha.montar(E(), { ano: 2026, mes: 11, agora: new Date(2026, 11, 19, 10, 0), versao: 'v0.8.2' });
  assert.doesNotMatch(dez, /fl-herda">/); // 01 a 03/12 seguem novembro, mas o dia de cada um é o mesmo: sem aviso
});
