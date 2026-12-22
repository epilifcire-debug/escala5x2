'use strict';
// v0.11.0: folgas sorteadas por semana a partir de 04/01/2027.
const test = require('node:test');
const assert = require('node:assert/strict');
const Escala = require('../lib/escala');
const Folha = require('../lib/folha');

const FUNCS = [
  { id: 3, nome: 'Leilane Lazaro', turma: 'A', folga_fixa: 1, ativo: true },
  { id: 4, nome: 'rafael', turma: 'A', folga_fixa: 2, ativo: true },
  { id: 5, nome: 'Eric Filipe', turma: 'B', folga_fixa: 3, ativo: true },
  { id: 6, nome: 'Shirley Santana', turma: 'B', folga_fixa: 4, ativo: true }
];
const FER = [
  { data: '2027-01-01', nome: 'Confraternização', tipo: 'nacional', fechado: true },
  { data: '2027-02-08', nome: 'Carnaval', tipo: 'ponto facultativo', fechado: false },
  { data: '2027-03-26', nome: 'Sexta-feira Santa', tipo: 'nacional', fechado: true },
  { data: '2027-11-15', nome: 'República', tipo: 'nacional', fechado: true },
  { data: '2027-11-20', nome: 'Consciência Negra', tipo: 'nacional', fechado: true }
];
const montar = (extra = {}, cfg = {}) => Escala.criar(Object.assign({
  config: Object.assign({}, Escala.CONFIG_PADRAO, { folgas_inicio: '2026-12', turma_domingo_par: 'B' }, cfg),
  funcionarios: FUNCS, feriados: FER, vesperas: [], ajustes: [], escolhas: [], ferias: [],
  folgas: FUNCS.map((f) => ({ mes: '2026-12', funcionario_id: f.id, dia: f.folga_fixa, origem: 'revezamento' }))
}, extra));
const semana = (seg) => [...Array(7)].map((_, i) => Escala.addD(Escala.fromIso(seg), i));

test('antes de 04/01/2027 vale a folga fixa; a semana de 28/12 segue dezembro', () => {
  const E = montar();
  assert.equal(E.sorteada('2027-01-03'), false);
  assert.equal(E.sorteada('2027-01-04'), true);
  assert.equal(E.status(3, '2026-12-28'), 'F'); // segunda, Leilane
  assert.equal(E.status(6, '2026-12-31'), 'F'); // quinta, Shirley
  assert.equal(E.mesSorteado('2026-12'), false);
  assert.equal(E.mesSorteado('2027-01'), true);
});

test('2027 inteiro: domingo trabalhado = 2 folgas, domingo de folga = 1, nunca dois no mesmo dia fora das semanas com feriado fechado', () => {
  const E = montar();
  for (let s = Escala.fromIso('2027-01-04'); s < Escala.fromIso('2028-01-03'); s = Escala.addD(s, 7)) {
    const d7 = semana(Escala.iso(s)), seis = d7.slice(0, 6), feriado = seis.some((d) => E.fechado(d));
    for (const f of FUNCS) {
      const n = seis.filter((d) => E.status(f.id, d) === 'F').length;
      assert.equal(n, E.status(f.id, d7[6]) === 'T' ? 2 : 1, `${f.nome} ${Escala.iso(s)}`);
    }
    for (const d of seis) {
      const fol = FUNCS.filter((f) => E.status(f.id, d) === 'F');
      if (!feriado) assert.ok(fol.length <= 1, `dois de folga em ${Escala.iso(d)}`);
      else if (fol.length === 2) assert.notEqual(fol[0].turma, fol[1].turma, `mesma turma em ${Escala.iso(d)}`);
      assert.ok(!(E.fechado(d) && fol.length), 'folga não cai em feriado fechado');
    }
  }
});

test('semana de 18/01: Eric folga sábado 23/01 e Leilane fica com terça e quinta (resto igual)', () => {
  const E = montar({}, { turma_domingo_par: 'B', referencia: '2026-12-14' });
  const fol = (id) => semana('2027-01-18').slice(0, 6).filter((d) => E.status(id, d) === 'F').map((d) => d.getDay());
  assert.deepEqual(fol(3), [2, 4]);
  assert.deepEqual(fol(4), [3, 5]);
  assert.deepEqual(fol(5), [6]);
  assert.deepEqual(fol(6), [1]);
  for (const d of semana('2027-01-18').slice(0, 6)) assert.equal(FUNCS.filter((f) => E.status(f.id, d) === 'F').length, 1);
});

test('sorteio é sempre o mesmo para a mesma semana e muda de uma semana para outra', () => {
  const a = montar(), b = montar();
  const mapa = (E, seg) => semana(seg).slice(0, 6).map((d) => FUNCS.filter((f) => E.status(f.id, d) === 'F').map((f) => f.id).join()).join('|');
  assert.equal(mapa(a, '2027-01-04'), mapa(b, '2027-01-04'));
  const varias = new Set(['2027-01-04', '2027-01-18', '2027-02-01', '2027-02-15', '2027-03-01'].map((s) => mapa(a, s)));
  assert.ok(varias.size > 1);
});

test('domingo trabalhado é dia comum na folha (sem "domingo extra") e o resumo conta as folgas', () => {
  const E = montar();
  const h = Folha.montar(E, { ano: 2027, mes: 0, agora: new Date(2027, 0, 2), versao: 'x' });
  // Só o domingo 03/01 (semana que começou em dezembro, regra antiga) ainda é domingo extra.
  assert.equal((h.match(/Domingo extra/g) || []).length, 1);
  assert.doesNotMatch(h, /Domingos extras|Como funcionam/);
  assert.match(h, /Feriados e vésperas/);
  for (const f of FUNCS) {
    const nome = f.nome.split(' ')[0].replace(/^./, (c) => c.toUpperCase());
    const m = h.match(new RegExp(`<b>${nome}</b> <span class="m">(\\d+)</span> folgas: <span class="m">(\\d+)</span> na semana e <span class="m">(\\d+)</span> no domingo`));
    assert.ok(m, nome);
    const dias = [...Array(31)].map((_, i) => new Date(2027, 0, i + 1));
    const fol = dias.filter((d) => E.status(f.id, d) === 'F');
    assert.equal(Number(m[1]), fol.length);
    assert.equal(Number(m[3]), fol.filter((d) => d.getDay() === 0).length);
  }
  const p = Folha.ponto(E, { ano: 2027, mes: 1, agora: new Date(2027, 0, 2), versao: 'x', ids: ['5'] });
  assert.doesNotMatch(p, /domingo extra|Domingos extras/);
  assert.match(p, /Folgas no mês/);
  assert.match(p, /quem trabalha no domingo tem 2 folgas/);
  assert.equal(E.extras(5, 2027, 0) >= 0, true);
});

test('férias na semana: quem fica mantém a regra; a pessoa de férias não folga', () => {
  const E = montar({ ferias: [{ id: 1, funcionario_id: 4, inicio: '2027-01-04', fim: '2027-01-31', intermediario_id: 6 }] });
  for (const seg of ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']) {
    const d7 = semana(seg), seis = d7.slice(0, 6);
    assert.equal(seis.filter((d) => E.status(4, d) === 'F').length, 0);
    for (const id of [3, 5, 6]) assert.equal(seis.filter((d) => E.status(id, d) === 'F').length, E.status(id, d7[6]) === 'T' ? 2 : 1);
    for (const d of seis) assert.ok(FUNCS.filter((f) => E.status(f.id, d) === 'F').length <= 1);
  }
});

test('sem sorteio_desde, tudo continua como antes', () => {
  const E = montar({}, { sorteio_desde: null });
  assert.equal(E.sorteada('2027-03-01'), false);
  assert.equal(E.status(3, '2027-01-05'), 'F'); // terça: o revezamento anda um dia em janeiro
});

test('semana marcada pela gestão: 04/01 Leilane segunda e sexta, Rafael terça e sábado, Eric quarta, Shirley quinta', () => {
  const E = montar();
  const fol = (id) => semana('2027-01-04').slice(0, 6).filter((d) => E.status(id, d) === 'F').map((d) => d.getDay());
  assert.deepEqual(fol(3), [1, 5]);
  assert.deepEqual(fol(4), [2, 6]);
  assert.deepEqual(fol(5), [3]);
  assert.deepEqual(fol(6), [4]);
});
