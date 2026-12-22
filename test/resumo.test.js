'use strict';
// v0.11.1: resumo das folgas do mês para o aviso do bot no grupo.
const test = require('node:test');
const assert = require('node:assert/strict');
const Escala = require('../lib/escala');

const FUNCS = [
  { id: 3, nome: 'Leilane Lazaro', turma: 'A', folga_fixa: 1, ativo: true },
  { id: 4, nome: 'rafael', turma: 'A', folga_fixa: 2, ativo: true },
  { id: 5, nome: 'Eric Filipe', turma: 'B', folga_fixa: 3, ativo: true },
  { id: 6, nome: 'Shirley Santana', turma: 'B', folga_fixa: 4, ativo: true }
];
const FER = [{ data: '2027-01-01', nome: 'Confraternização', tipo: 'nacional', fechado: true }, { data: '2027-02-08', nome: 'Carnaval', tipo: 'ponto facultativo', fechado: false }];
const montar = (extra = {}) => Escala.criar(Object.assign({
  config: Object.assign({}, Escala.CONFIG_PADRAO, { folgas_inicio: '2026-12', turma_domingo_par: 'B' }),
  funcionarios: FUNCS, feriados: FER, vesperas: [{ data: '2026-12-24', nome: 'Véspera de Natal' }], ajustes: [], escolhas: [], ferias: [],
  folgas: FUNCS.map((f) => ({ mes: '2026-12', funcionario_id: f.id, dia: f.folga_fixa, origem: 'revezamento' }))
}, extra));

test('resumo de janeiro bate com o status de cada dia', () => {
  const E = montar(), r = Escala.resumoMes(E, '2027-01');
  assert.equal(r.pessoas.length, 4);
  for (const p of r.pessoas) {
    for (let d = Escala.fromIso('2027-01-01'); d.getMonth() === 0; d = Escala.addD(d, 1)) {
      const k = Escala.iso(d), s = E.status(p.id, d);
      assert.equal(p.folgas.includes(k), s === 'F' && d.getDay() !== 0, `${p.nome} ${k}`);
      assert.equal(p.domingos.includes(k), s === 'F' && d.getDay() === 0, `${p.nome} ${k}`);
    }
  }
  const leilane = r.pessoas.find((p) => p.id === 3);
  assert.ok(leilane.folgas.includes('2027-01-04') && leilane.folgas.includes('2027-01-08')); // seg + sex da semana marcada
  assert.deepEqual(r.fechados, [{ data: '2027-01-01', nome: 'Confraternização' }]);
  assert.deepEqual(r.listas, []);
});

test('férias saem como férias, troca aprovada muda a folga', () => {
  const E = montar({ ferias: [{ id: 1, funcionario_id: 4, inicio: '2027-02-01', fim: '2027-02-14' }], ajustes: [{ funcionario_id: 5, data: '2027-02-17', status: 'F' }] });
  const r = Escala.resumoMes(E, '2027-02');
  const rafael = r.pessoas.find((p) => p.id === 4), eric = r.pessoas.find((p) => p.id === 5);
  assert.equal(rafael.ferias.length, 14);
  assert.ok(!rafael.folgas.some((d) => d <= '2027-02-14'));
  assert.ok(eric.folgas.includes('2027-02-17'));
  assert.deepEqual(r.listas, [{ data: '2027-02-08', nome: 'Carnaval' }]);
});
