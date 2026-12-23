'use strict';
// v0.9.0: férias por período (sai da escala, cobertura da turma que fica sem ninguém) e folha de ponto.
const test = require('node:test');
const assert = require('node:assert/strict');
const Escala = require('../lib/escala');
const Folha = require('../lib/folha');

const FUNCS = [
  { id: 1, nome: 'Leilane', turma: 'A', folga_fixa: 1, ativo: true },
  { id: 2, nome: 'Rafael', turma: 'A', folga_fixa: 2, ativo: true },
  { id: 3, nome: 'Eric Filipe', turma: 'B', folga_fixa: 3, ativo: true },
  { id: 4, nome: 'Shirley <b>', turma: 'B', folga_fixa: 4, ativo: true }
];
const RAFAEL = { id: 7, funcionario_id: 2, inicio: '2027-01-11', fim: '2027-01-30', cobrir: true };
function E(ferias = [RAFAEL], extra = {}) {
  const folgas = [];
  for (const m of ['2026-12', '2027-01']) for (const f of FUNCS) folgas.push({ mes: m, funcionario_id: f.id, dia: f.folga_fixa, origem: 'gestao' });
  return Escala.criar(Object.assign({
    config: Object.assign({}, Escala.CONFIG_PADRAO, { sorteio_desde: null, folgas_inicio: '2026-12', turma_domingo_par: 'B', periodos_horario: [{ desde: '2026-12-21', A: ['10:00', '17:12'], B: ['14:48', '22:00'] }] }),
    funcionarios: FUNCS,
    feriados: [{ data: '2027-01-01', nome: 'Confraternização Universal', tipo: 'nacional', fechado: true }, { data: '2027-01-20', nome: 'Feriado de teste', tipo: 'municipal', fechado: false }],
    vesperas: [], ajustes: [], folgas,
    escolhas: [{ funcionario_id: 2, data: '2027-01-20', vai: true }],
    ferias
  }, extra));
}
const D = (s) => Escala.fromIso(s);

test('nos dias de férias a pessoa fica V, antes e depois volta ao normal', () => {
  const e = E();
  assert.equal(e.status(2, '2027-01-10'), 'T');   // domingo 10/01: turma A trabalha
  assert.equal(e.status(2, '2027-01-11'), 'V');
  assert.equal(e.status(2, '2027-01-17'), 'V');   // domingo dentro das férias
  assert.equal(e.status(2, '2027-01-30'), 'V');
  assert.equal(e.status(2, '2027-01-31'), 'F');   // domingo 31: turma B
  assert.equal(e.status(2, '2027-02-01'), 'T');
  assert.equal(e.feriasEm(2, '2027-01-15').id, 7);
  assert.equal(e.feriasEm(1, '2027-01-15'), null);
});

test('férias não apagam nada: sem o período, a lista do feriado e a escala voltam como eram', () => {
  const com = E(), sem = E([]);
  assert.deepEqual(com.nomesFeriado('2027-01-20').map((f) => f.id), []);
  assert.deepEqual(sem.nomesFeriado('2027-01-20').map((f) => f.id), [2]);
  assert.equal(sem.status(2, '2027-01-12'), 'F');  // terça: folga do Rafael
  assert.equal(sem.status(2, '2027-01-13'), 'T');
});

test('folgas dos outros continuam uma por dia, de segunda a quinta', () => {
  const e = E();
  for (const d of ['2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14']) {
    const folgando = e.funcs.filter((f) => e.status(f.id, d) === 'F').map((f) => f.id);
    assert.ok(folgando.length <= 1, `${d}: ${folgando}`);
  }
  assert.equal(e.status(1, '2027-01-11'), 'F');
  assert.equal(e.status(3, '2027-01-13'), 'F');
  assert.equal(e.status(4, '2027-01-14'), 'F');
});

test('na segunda (folga da Leilane) a turma A fica sem ninguém e Eric e Shirley revezam cobrindo', () => {
  const e = E();
  const quem = (d) => [...e.coberturaFerias(D(d))].map(([id, t]) => `${id}${t}`);
  assert.deepEqual(quem('2027-01-11'), ['3A']);    // Eric (ordem alfabética), depois Shirley
  assert.deepEqual(quem('2027-01-18'), ['4A']);
  assert.deepEqual(quem('2027-01-25'), ['3A']);
  assert.deepEqual(quem('2027-01-12'), []);        // terça: Leilane trabalha
  assert.deepEqual(quem('2027-01-04'), []);        // antes das férias
  assert.deepEqual(e.horario(3, '2027-01-11'), ['10:00', '17:12']);
  assert.deepEqual(e.horario(3, '2027-01-12'), ['14:48', '22:00']);
  assert.equal(e.turmaNoDia(3, '2027-01-11'), 'A');
  assert.equal(e.cobertura(D('2027-01-11')).baixa, false);
  assert.equal(e.cobertura(D('2027-01-12')).baixa, false);
});

test('domingo da turma A nas férias não é coberto: fica marcado como gente de menos', () => {
  const e = E();
  assert.equal(e.turmaDomingo('2027-01-24'), 'A');
  assert.deepEqual([...e.coberturaFerias(D('2027-01-24'))], []);
  assert.equal(e.cobertura(D('2027-01-24')).baixa, true);
});

test('sem cobrir, ninguém muda de horário e a segunda fica com gente de menos', () => {
  const e = E([Object.assign({}, RAFAEL, { cobrir: false })]);
  assert.deepEqual([...e.coberturaFerias(D('2027-01-11'))], []);
  assert.deepEqual(e.horario(3, '2027-01-11'), ['14:48', '22:00']);
  assert.equal(e.cobertura(D('2027-01-11')).baixa, true);
});

test('feriado aberto nas férias não tem cobertura automática (vale a lista)', () => {
  const e = E();
  assert.deepEqual([...e.coberturaFerias(D('2027-01-20'))], []);
  assert.equal(e.status(2, '2027-01-20'), 'V');
});

test('troca com quem está de férias é recusada com o motivo', () => {
  const e = E();
  assert.equal(e.validarTroca({ tipo: 'folga', de_id: 3, para_id: 2, dia_folga: '2027-01-12', dia_cobre: '2027-01-13' }), 'Rafael está de férias nesse dia.');
  assert.equal(e.validarTroca({ tipo: 'horario', de_id: 2, dia: '2027-01-15', ini: '10:00', fim: '16:00' }), 'Nesse dia você está de férias.');
  assert.equal(e.feriasDoMes(2027, 0).length, 1);
  assert.equal(e.feriasDoMes(2027, 1).length, 0);
});

const agora = new Date(2026, 11, 20, 5, 0);
const ponto = (e, o = {}) => Folha.ponto(e, Object.assign({ ano: 2027, mes: 0, agora, versao: 'v0.9.0', quem: 'Eric Filipe' }, o));

test('folha de ponto: uma página por pessoa, 31 dias, colunas de ponto e explicação da escala 5x2', () => {
  const h = ponto(E());
  assert.equal((h.match(/<article class="fl pt"/g) || []).length, 4);
  assert.equal((h.match(/<th class="d"><span class="m">/g) || []).length, 31 * 4);
  assert.match(h, /Saída<\/th><th class="he" colspan="2">Hora extra<\/th><th class="ob" rowspan="2">Observações/);
  assert.match(h, /<th class="he">Início<\/th><th class="he">Fim<\/th>/);
  assert.doesNotMatch(h, /Total de horas extras/);
  // Folga deixa a hora extra aberta (se chamarem para trabalhar); férias fecham a linha inteira.
  assert.match(h, /<td class="fx" colspan="4">Folga referente à escala 5x2<\/td><td class="he"><\/td><td class="he"><\/td><td class="ob"><\/td>/);
  assert.match(h, /As folgas desta folha são referentes à escala 5x2\./);
  assert.match(h, /Folga referente à escala 5x2/);
  assert.match(h, /Folga \(domingo\) referente à escala 5x2/);
  assert.match(h, /Assinatura do funcionário/);
  // Cabeçalho só com a logo e "Folha de ponto" (sem o nome do app).
  assert.match(h, /<b class="pt-tit">Folha de ponto<\/b><\/div><\/div>/);
  assert.doesNotMatch(h, /<span>Escala 5x2<\/span>/);
  assert.match(h, /by: efcsys <span class="m">v0\.9\.0<\/span>/);
  assert.doesNotMatch(h, /undefined|NaN|null|Shirley <b>/);
});

test('folha de ponto do Rafael: férias nos dias certos, resumo e explicação', () => {
  const h = ponto(E(), { ids: [2] });
  assert.equal((h.match(/<article/g) || []).length, 1);
  assert.equal((h.match(/<td class="fx" colspan="6">Férias<\/td><td class="ob"><\/td>/g) || []).length, 20);
  assert.match(h, /Dias de férias<\/span><b class="m">20</);
  assert.match(h, /<span class="m">11\/01\/2027<\/span> a <span class="m">30\/01\/2027<\/span>/);
  assert.match(h, /Nos dias marcados como férias, Rafael está fora da escala/);
  assert.match(h, /Empresa fechada/);
});

test('folha de ponto do Eric: dias cobrindo a turma A com o horário da turma A', () => {
  const h = ponto(E(), { ids: ['3'] });
  assert.match(h, /10:00–17:12<\/span><span class="nt">cobre turma A/);
  assert.match(h, /Dias cobrindo a outra turma<\/span><b class="m">2</);
  assert.match(h, /férias de Rafael/);
  const p = Folha.previsto(E(), FUNCS[2], D('2027-01-13'));
  assert.equal(p.tipo, 'folga');
});

test('folha do mês mostra férias na célula e o bloco Férias no mês', () => {
  const h = Folha.montar(E(), { ano: 2027, mes: 0, agora, versao: 'v0.9.0' });
  assert.match(h, /<td class="v">férias<\/td>/);
  assert.match(h, /Férias no mês/);
  assert.match(h, /Férias de Rafael<\/b> até <span class="m">30\/01<\/span>/);
  assert.match(h, /Rafael volta das férias/);
  assert.match(h, /Eric cobre a turma A/);
  assert.match(h, /<td class="t c">10:00–17:12 \(A\)<\/td>/);
});

/* v0.9.1: horário intermediário (regra da gestão: nas férias, Shirley faz 13:00–20:12, Eric fica no horário dele). */
const RAFAEL_INT = { id: 8, funcionario_id: 2, inicio: '2027-01-11', fim: '2027-01-30', cobrir: false, intermediario_id: 4, inter_ini: '13:00', inter_fim: '20:12' };

test('intermediário: Shirley 13:00–20:12 de segunda a sábado nas férias, Eric no horário dele', () => {
  const e = E([RAFAEL_INT]);
  assert.deepEqual(e.horario(4, '2027-01-12'), ['13:00', '20:12']);
  assert.deepEqual(e.horario(4, '2027-01-16'), ['13:00', '20:12']);   // sábado
  assert.deepEqual(e.horario(3, '2027-01-11'), ['14:48', '22:00']);
  assert.deepEqual(e.horario(4, '2027-01-08'), ['14:48', '22:00']);   // antes das férias
  assert.deepEqual(e.horario(4, '2027-02-01'), ['14:48', '22:00']);   // depois
  assert.equal(e.status(4, '2027-01-14'), 'F');                          // a folga dela (quinta) não muda
  assert.deepEqual(e.horario(4, '2027-01-17'), ['14:00', '20:00']);   // domingo extra da turma B: horário de domingo
  assert.equal(e.intermediario(4, '2027-01-20'), null);                  // feriado aberto: horário de feriado
  // Segunda (folga da Leilane): turma A sem ninguém, Shirley faz o horário da turma A (escolha do Eric).
  assert.deepEqual([...e.coberturaFerias(D('2027-01-11'))], [['4', 'A']]);
  assert.deepEqual(e.horario(4, '2027-01-11'), ['10:00', '17:12']);
  assert.deepEqual(e.horario(4, '2027-01-18'), ['10:00', '17:12']);   // sempre a Shirley, sem revezar com o Eric
  assert.equal(e.cobertura(D('2027-01-11')).baixa, false);
  assert.deepEqual(e.horario(1, '2027-01-12'), ['10:00', '17:12']);
});

test('intermediário na folha de ponto e na folha do mês', () => {
  const e = E([RAFAEL_INT]);
  const h = ponto(e, { ids: [4] });
  assert.match(h, /13:00–20:12<\/span><span class="nt">intermediário/);
  assert.match(h, /Dias no horário intermediário<\/span><b class="m">11</);  // 12 dias de seg a sáb sem a segunda, menos o feriado de teste de 20/01
  assert.match(h, /Dias cobrindo a outra turma<\/span><b class="m">3</);
  assert.match(h, /trabalha das 13:00 às 20:12, entre as duas turmas, por causa das férias de Rafael/);
  assert.match(h, /<th class="ob" rowspan="2">Observações/);
  const m = Folha.montar(e, { ano: 2027, mes: 0, agora, versao: 'v0.9.1' });
  assert.match(m, /<td class="t c">13:00–20:12 \(I\)<\/td>/);
  assert.match(m, /Shirley no horário intermediário, <span class="m">13:00–20:12/);
  assert.match(m, /com Shirley no horário intermediário/);
  assert.doesNotMatch(m + h, /undefined|NaN|null/);
});

test('só substituta na folga (sem intermediário): Shirley faz a turma A na segunda e fica no horário dela nos outros dias', () => {
  const e = E([Object.assign({}, RAFAEL_INT, { inter_ini: null, inter_fim: null })]);
  assert.deepEqual(e.horario(4, '2027-01-11'), ['10:00', '17:12']);   // segunda, folga da Leilane
  assert.deepEqual(e.horario(4, '2027-01-18'), ['10:00', '17:12']);
  assert.deepEqual(e.horario(4, '2027-01-12'), ['14:48', '22:00']);   // terça: horário da turma B
  assert.deepEqual(e.horario(3, '2027-01-11'), ['14:48', '22:00']);   // Eric sempre no dele
  assert.equal(e.intermediario(4, '2027-01-12'), null);
  assert.equal(e.cobertura(D('2027-01-11')).baixa, false);
  const h = ponto(e, { ids: [4] });
  assert.match(h, /Dias cobrindo a outra turma<\/span><b class="m">3</);
  assert.doesNotMatch(h, /intermediário/);
  const m = Folha.montar(e, { ano: 2027, mes: 0, agora, versao: 'v0.9.1' });
  assert.match(m, /Shirley substitui na folga de quem ficou na turma/);
  assert.match(m, /com Shirley substituindo na folga da turma A/);
  assert.doesNotMatch(m, /\(I\)|undefined|NaN/);
});

test('v0.12.0: dia com menos de 3 (seg a sáb) ou menos de 2 (domingo) precisa de folguista, na escala e na folha', () => {
  const e = E();
  const falta = (d) => e.cobertura(D(d)).falta;
  assert.equal(falta('2027-01-11'), 1);   // segunda: Leilane folga, Rafael de férias, só Eric e Shirley
  assert.equal(falta('2027-01-12'), 0);   // terça: Leilane, Eric e Shirley
  assert.equal(falta('2027-01-24'), 1);   // domingo da turma A: só a Leilane
  assert.equal(falta('2027-01-05'), 0);   // antes das férias: 3 trabalhando
  assert.equal(falta('2027-01-20'), 0);   // feriado aberto segue a lista
  assert.equal(falta('2027-01-01'), 0);   // empresa fechada
  // Sem ninguém de férias não marca, mesmo com só 2 no dia (semana com feriado fechado, por exemplo).
  const sem = E([], { ajustes: [{ funcionario_id: 1, data: '2027-01-12', status: 'F' }] });
  assert.equal(sem.cobertura(D('2027-01-12')).n, 2);
  assert.equal(sem.cobertura(D('2027-01-12')).falta, 0);
  const html = Folha.montar(e, { ano: 2027, mes: 0, agora: new Date(2026, 11, 23), versao: 'v0.12.0' });
  assert.match(html, /<tr class="seg fg"><th class="d"><span class="m">11<\/span>/);
  assert.match(html, /Precisa de folguista<\/b>: falta 1 pessoa/);
  assert.match(html, /<h3>Precisa de folguista<\/h3>/);
  assert.doesNotMatch(html, /<tr class="[^"]*fg[^"]*"><th class="d"><span class="m">12<\/span>/);
});
