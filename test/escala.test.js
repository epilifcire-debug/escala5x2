'use strict';
// Testes da regra da escala (lib/escala.js): node --test test/
const test = require('node:test');
const assert = require('node:assert/strict');
const Escala = require('../lib/escala');

const FUNCS = [
  { id: 1, nome: 'Leilane', turma: 'A', folga_fixa: 1, ativo: true },
  { id: 2, nome: 'Rafael', turma: 'A', folga_fixa: 2, ativo: true },
  { id: 3, nome: 'Eric Filipe', turma: 'B', folga_fixa: 3, ativo: true },
  { id: 4, nome: 'Shirley', turma: 'B', folga_fixa: 4, ativo: true }
];
const VESP = [{ data: '2026-12-24', nome: 'Véspera de Natal' }, { data: '2026-12-31', nome: 'Véspera de Ano Novo' }];
const FER = [{ data: '2026-12-25', nome: 'Natal', tipo: 'nacional', fechado: true }, { data: '2027-03-17', nome: 'Aniversário de Aracaju', tipo: 'municipal', fechado: false }];
const montar = (extra = {}, cfg = {}) => Escala.criar(Object.assign({
  config: Object.assign({}, Escala.CONFIG_PADRAO, { sorteio_desde: null, folgas_inicio: '2026-12' }, cfg),
  funcionarios: FUNCS, feriados: FER, vesperas: VESP, ajustes: [], escolhas: [], folgas: []
}, extra));
const dias = (e, m) => Object.fromEntries([...e.folgasDoMes(m)].map(([k, v]) => [k, v]));
const unicos = (mapa) => new Set(mapa.values()).size === mapa.size;

test('sem folgas_inicio vale a folga fixa (como antes)', () => {
  const e = montar({}, { folgas_inicio: undefined });
  assert.deepEqual(dias(e, '2027-01'), { 1: 1, 2: 2, 3: 3, 4: 4 });
  assert.equal(e.status(1, '2027-01-04'), 'F'); // segunda
});

test('mês de início não gira; os seguintes giram um dia por mês', () => {
  const e = montar();
  assert.deepEqual(dias(e, '2026-11'), { 1: 1, 2: 2, 3: 3, 4: 4 });
  assert.deepEqual(dias(e, '2026-12'), { 1: 1, 2: 2, 3: 3, 4: 4 });
  assert.deepEqual(dias(e, '2027-01'), { 1: 2, 2: 3, 3: 4, 4: 1 });
  assert.deepEqual(dias(e, '2027-02'), { 1: 3, 2: 4, 3: 1, 4: 2 });
  assert.equal(e.status(1, '2027-01-05'), 'F'); // terça de janeiro: Leilane
  assert.equal(e.status(1, '2027-01-04'), 'T');
  assert.equal(e.status(4, '2027-01-04'), 'F'); // segunda: Shirley
});

test('revezar desligado repete o dia do mês anterior', () => {
  const e = montar({}, { revezar: false });
  assert.deepEqual(dias(e, '2027-03'), { 1: 1, 2: 2, 3: 3, 4: 4 });
});

test('quem escolhe fica com o dia; o resto segue o revezamento sem repetir dia', () => {
  // Janeiro pelo revezamento: Leilane ter, Rafael qua, Eric qui, Shirley seg. Eric escolhe terça.
  const e = montar({ folgas: [{ mes: '2027-01', funcionario_id: 3, dia: 2, origem: 'escolha' }] });
  const d = e.folgasDoMes('2027-01');
  assert.equal(d.get('3'), 2);
  assert.equal(d.get('2'), 3); // dia do revezamento livre: mantém
  assert.equal(d.get('4'), 1);
  assert.equal(d.get('1'), 4); // queria terça (ocupada): fica com o próximo livre
  assert.ok(unicos(d));
  assert.equal(e.completo('2027-01'), false);
  assert.deepEqual(e.quadroFolgas('2027-01').map((q) => q.origem), ['previsao', 'previsao', 'escolha', 'previsao']);
});

test('mês completo quando todos da escala têm o dia gravado', () => {
  const folgas = [[1, 4], [2, 3], [3, 2], [4, 1]].map(([id, dia]) => ({ mes: '2027-01', funcionario_id: id, dia, origem: 'escolha' }));
  const e = montar({ folgas });
  assert.equal(e.completo('2027-01'), true);
  assert.equal(e.completo('2027-02'), false);
  // Fevereiro gira a partir das escolhas de janeiro.
  assert.deepEqual(dias(e, '2027-02'), { 1: 1, 2: 4, 3: 3, 4: 2 });
});

test('linha de quem saiu da escala não conta e não prende o dia', () => {
  const folgas = [{ mes: '2027-01', funcionario_id: 9, dia: 2, origem: 'escolha' }];
  const e = montar({ folgas });
  assert.equal(e.folgaDe(1, '2027-01-05'), 2);
});

test('mês gravado não muda quando alguém sai da escala', () => {
  const folgas = [[1, 2], [2, 3], [3, 4], [4, 1]].map(([id, dia]) => ({ mes: '2027-01', funcionario_id: id, dia, origem: 'revezamento' }));
  const e = montar({ folgas, funcionarios: FUNCS.map((f) => (f.id === 2 ? { ...f, ativo: false } : f)) });
  assert.deepEqual(dias(e, '2027-01'), { 1: 2, 3: 4, 4: 1 });
  assert.equal(e.completo('2027-01'), true);
});

test('quem entra no meio fica com o primeiro dia livre a partir da folga padrão', () => {
  const folgas = [[1, 2], [3, 4], [4, 1]].map(([id, dia]) => ({ mes: '2027-01', funcionario_id: id, dia, origem: 'revezamento' }));
  const e = montar({ folgas, funcionarios: [...FUNCS.filter((f) => f.id !== 2), { id: 5, nome: 'Nova', turma: 'A', folga_fixa: 2, ativo: true }] });
  assert.equal(e.folgasDoMes('2027-01').get('5'), 3); // dezembro na folga padrão (terça), janeiro anda para quarta
  assert.equal(e.completo('2027-01'), false);
});

test('nunca duas pessoas no mesmo dia (sorteios)', () => {
  let semente = 7;
  const rnd = (n) => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente % n; };
  for (let i = 0; i < 2000; i++) {
    const n = 1 + rnd(4);
    const funcs = FUNCS.slice(0, n).map((f) => ({ ...f, folga_fixa: 1 + rnd(4) }));
    const fixos = new Map(), usados = new Set();
    funcs.forEach((f) => { const d = 1 + rnd(4); if (rnd(2) && !usados.has(d)) { fixos.set(String(f.id), d); usados.add(d); } });
    const anterior = rnd(2) ? new Map(funcs.map((f, j) => [String(f.id), ((j + rnd(4)) % 4) + 1])) : null;
    const r = Escala.montarFolgas(funcs, fixos, anterior, !!rnd(2));
    assert.equal(r.size, n);
    assert.ok(unicos(r));
    for (const [k, d] of fixos) assert.equal(r.get(k), d);
    for (const d of r.values()) assert.ok(d >= 1 && d <= 4);
  }
});

test('véspera de Natal: candidatura como feriado, sem turma fechada', () => {
  let e = montar();
  // 24/12/2026 é quinta: Shirley está de folga; os outros três podem colocar o nome.
  assert.equal(e.status(4, '2026-12-24'), 'F');
  assert.deepEqual([1, 2, 3].map((id) => e.status(id, '2026-12-24')), ['Hq', 'Hq', 'Hq']);
  assert.equal(e.cobertura('2026-12-24').baixa, true);
  assert.deepEqual(e.horario(1, '2026-12-24'), ['09:00', '18:00']);
  e = montar({ escolhas: [{ funcionario_id: 1, data: '2026-12-24', vai: true }, { funcionario_id: 3, data: '2026-12-24', vai: true }] });
  assert.deepEqual([1, 2, 3].map((id) => e.status(id, '2026-12-24')), ['Hy', 'Hn', 'Hy']);
  assert.deepEqual(e.nomesFeriado('2026-12-24').map((f) => f.id), [1, 3]);
  assert.equal(e.cobertura('2026-12-24').n, 2);
  assert.equal(e.cobertura('2026-12-24').baixa, false);
  // Natal continua fechado.
  assert.equal(e.status(1, '2026-12-25'), 'X');
});

test('uma véspera por pessoa: com o nome no 31, o 24 fica travado (e o contrário)', () => {
  let e = montar({ escolhas: [{ funcionario_id: 1, data: '2026-12-31', vai: true }] });
  assert.equal(e.parVespera('2026-12-24'), '2026-12-31');
  assert.equal(e.parVespera('2026-12-31'), '2026-12-24');
  assert.equal(e.parVespera('2026-12-23'), null);
  assert.equal(e.outraVespera(1, '2026-12-24'), '2026-12-31');
  assert.equal(e.status(1, '2026-12-31'), 'Hy');
  assert.equal(e.status(1, '2026-12-24'), 'Hn');
  // quem não pegou nenhuma continua livre para as duas
  assert.equal(e.outraVespera(2, '2026-12-24'), null);
  assert.equal(e.status(2, '2026-12-24'), 'Hq');
  // o contrário
  e = montar({ escolhas: [{ funcionario_id: 3, data: '2026-12-24', vai: true }] });
  assert.equal(e.outraVespera(3, '2026-12-31'), '2026-12-24');
  assert.equal(e.status(3, '2026-12-31'), 'Hn');
  // a trava não ocupa vaga de ninguém
  assert.deepEqual(e.nomesFeriado('2026-12-31'), []);
  // véspera de outro ano não trava
  e = Escala.criar({ config: Object.assign({}, Escala.CONFIG_PADRAO, { sorteio_desde: null }), funcionarios: FUNCS, feriados: [], ajustes: [], folgas: [],
    vesperas: [...VESP, { data: '2027-12-24', nome: 'Véspera de Natal' }], escolhas: [{ funcionario_id: 1, data: '2026-12-24', vai: true }] });
  assert.equal(e.outraVespera(1, '2027-12-24'), null);
});

test('vésperas da vez: só o próximo 24 e 31, sem repetir o ano seguinte', () => {
  const lista = [...VESP, { data: '2027-12-24', nome: 'Véspera de Natal' }, { data: '2027-12-31', nome: 'Véspera de Ano Novo' }];
  assert.deepEqual(Escala.vesperasDaVez(lista, '2026-12-18').map((v) => v.data), ['2026-12-24', '2026-12-31']);
  assert.deepEqual(Escala.vesperasDaVez(lista, '2026-12-25').map((v) => v.data), ['2026-12-31']);
  assert.deepEqual(Escala.vesperasDaVez(lista, '2027-01-01').map((v) => v.data), ['2027-12-24', '2027-12-31']);
  assert.deepEqual(Escala.vesperasDaVez([], '2026-12-18'), []);
});

test('véspera e feriado não entram em troca de folga', () => {
  const e = montar();
  const erro = e.validarTroca({ tipo: 'folga', de_id: 1, para_id: 4, dia_folga: '2026-12-31', dia_cobre: '2026-12-28' });
  assert.match(erro, /quem quiser trabalhar coloca o nome na lista/);
});

test('troca de folga em janeiro usa a folga do mês', () => {
  const e = montar();
  // Janeiro: Leilane folga terça (5/1) e Shirley segunda (4/1).
  assert.equal(e.validarTroca({ tipo: 'folga', de_id: 1, para_id: 4, dia_folga: '2027-01-04', dia_cobre: '2027-01-05' }), null);
  assert.ok(e.validarTroca({ tipo: 'folga', de_id: 1, para_id: 4, dia_folga: '2027-01-05', dia_cobre: '2027-01-04' }));
});

test('ajudantes de mês', () => {
  assert.equal(Escala.mesMais('2026-12', 1), '2027-01');
  assert.equal(Escala.mesMais('2027-01', -1), '2026-12');
  assert.equal(Escala.mesDe('2027-01-31'), '2027-01');
  assert.ok(Escala.isMes('2027-12') && !Escala.isMes('2027-13') && !Escala.isMes('2027-1'));
});

test('v0.8.2: toda semana cada pessoa tem uma folga só, também na semana que vira o mês', () => {
  const e = montar();
  for (let seg = Escala.fromIso('2026-12-14'); seg < Escala.fromIso('2028-01-03'); seg = Escala.addD(seg, 7)) {
    for (const f of FUNCS) {
      const n = [0, 1, 2, 3, 4, 5].filter((i) => e.base(f.id, Escala.addD(seg, i)) === 'F').length;
      assert.equal(n, 1, `${f.nome} na semana de ${Escala.iso(seg)}`);
    }
  }
});

test('v0.8.2: a semana que vira o mês segue o mês em que começou; dezembro e janeiro não mudam', () => {
  const e = montar();
  // 29/03/2027 é segunda: a semana inteira segue março (Leilane qui, Rafael seg, Eric ter, Shirley qua).
  assert.equal(e.mesDaFolga('2027-04-01'), '2027-03');
  assert.equal(e.status(1, '2027-04-01'), 'F');      // quinta 01/04: Leilane, pela folga de março
  assert.equal(e.status(4, '2027-04-01'), 'T');      // Shirley já folgou na quarta 31/03
  assert.equal(e.status(4, '2027-04-08'), 'F');      // na semana seguinte vale abril (Shirley qui)
  // Semana de 28/12/2026: segue dezembro, como antes.
  assert.equal(e.status(4, '2026-12-31'), 'F');
  assert.equal(e.status(1, '2026-12-28'), 'F');
  assert.equal(e.status(4, '2027-01-04'), 'F');      // segunda 04/01: Shirley, pela folga de janeiro
});

test('v0.8.3: folga que cai na véspera vai para outro dia com alguém da outra turma, e aí a pessoa entra na lista', () => {
  // Shirley (B) folga às quintas: 24/12 é véspera. Troca com Leilane (A, folga segunda): Shirley folga na segunda 21, trabalha a véspera.
  const t = { tipo: 'folga', de_id: 4, para_id: 1, dia_folga: '2026-12-21', dia_cobre: '2026-12-24' };
  const e = montar();
  assert.equal(e.validarTroca(t), null);
  const ajustes = e.ajustesDaTroca(t).map((a) => Object.assign({ ini: null, fim: null }, a));
  const depois = montar({ ajustes });
  assert.equal(depois.status(4, '2026-12-24'), 'Hq');   // Shirley pode colocar o nome
  assert.equal(depois.status(1, '2026-12-24'), 'F');    // Leilane folga na véspera
  assert.equal(depois.status(4, '2026-12-21'), 'F');
  assert.equal(depois.status(1, '2026-12-21'), 'T');
});

test('v0.8.3: troca de folga só com a outra turma; folga em feriado fechado ou colega já na lista não trocam', () => {
  const e = montar();
  // Eric e Shirley são da turma B.
  assert.match(e.validarTroca({ tipo: 'folga', de_id: 4, para_id: 3, dia_folga: '2026-12-23', dia_cobre: '2026-12-24' }), /outra turma/);
  // Pedir folga num dia de véspera continua fora: aí é pela lista.
  assert.match(e.validarTroca({ tipo: 'folga', de_id: 1, para_id: 4, dia_folga: '2026-12-24', dia_cobre: '2026-12-21' }), /coloca o nome na lista/);
  // Feriado fechado numa segunda (folga da Leilane): não há folga para trocar.
  const fechado = montar({ feriados: [{ data: '2027-01-04', nome: 'Teste', tipo: 'nacional', fechado: true }] });
  assert.match(fechado.validarTroca({ tipo: 'folga', de_id: 1, para_id: 4, dia_folga: '2027-01-07', dia_cobre: '2027-01-04' }), /empresa fecha/);
  // Leilane já está na lista de 24/12: Shirley não troca a véspera com ela.
  const naLista = montar({ escolhas: [{ funcionario_id: 1, data: '2026-12-24', vai: true }] });
  assert.match(naLista.validarTroca({ tipo: 'folga', de_id: 4, para_id: 1, dia_folga: '2026-12-21', dia_cobre: '2026-12-24' }), /já colocou o nome/);
});
