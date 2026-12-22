'use strict';
// Ponto digital (v0.10.0): regras das batidas, ajuste com justificativa, situação da equipe, intervalo e folha preenchida.
const test = require('node:test');
const assert = require('node:assert/strict');
const Escala = require('../lib/escala');
const Folha = require('../lib/folha');
const Ponto = require('../lib/ponto');

const FUNCS = [
  { id: 1, nome: 'Leilane', turma: 'A', folga_fixa: 1, ativo: true },
  { id: 2, nome: 'Rafael', turma: 'A', folga_fixa: 2, ativo: true },
  { id: 3, nome: 'Eric Filipe', turma: 'B', folga_fixa: 3, ativo: true },
  { id: 4, nome: 'Shirley', turma: 'B', folga_fixa: 4, ativo: true }
];
const E = (extra = {}) => Escala.criar(Object.assign({
  config: Object.assign({}, Escala.CONFIG_PADRAO, { sorteio_desde: null, folgas_inicio: '2026-12', turma_domingo_par: 'B', horarios: { A: ['10:00', '17:12'], B: ['14:48', '22:00'], especial: ['14:00', '20:00'], vespera: ['09:00', '18:00'] } }),
  funcionarios: FUNCS,
  feriados: [{ data: '2026-12-25', nome: 'Natal', tipo: 'nacional', fechado: true }],
  vesperas: [{ data: '2026-12-24', nome: 'Véspera de Natal' }, { data: '2026-12-31', nome: 'Véspera de Ano Novo' }],
  escolhas: [], ajustes: [],
  folgas: FUNCS.map((f) => ({ mes: '2026-12', funcionario_id: f.id, dia: f.folga_fixa, origem: 'revezamento' }))
}, extra));
const b = (fid, data, tipo, hora, x = {}) => Object.assign({ id: fid * 1000 + Number(data.slice(8)) * 10 + tipo, funcionario_id: fid, data, tipo, hora, origem: 'app', registrado_em: null, lat: null, lng: null, precisao: null, ajustado: false, hora_original: null }, x);

test('fuso de Aracaju (America/Maceio), UTC-3 o ano todo', () => {
  assert.equal(Ponto.TZ, 'America/Maceio');
  assert.equal(Ponto.dataBR(Date.parse('2026-12-21T02:30:00Z')), '2026-12-20');   // 23:30 em Aracaju
  assert.equal(Ponto.horaBR(Date.parse('2026-12-21T02:30:00Z')), '23:30');
  assert.equal(Ponto.horaBR(Date.parse('2027-01-15T13:05:59Z')), '10:05');        // janeiro: sem horário de verão
  assert.equal(Ponto.horaSegBR(Date.parse('2026-12-21T13:05:09Z')), '10:05:09');
});

test('bater: só em dia de trabalho, em ordem, e um minuto entre duas batidas', () => {
  const agora = Date.parse('2026-12-22T13:00:00Z');
  const v0 = [null, null, null, null];
  assert.equal(Ponto.validarBatida({ status: 'T', v: v0, tipo: 0, agoraMs: agora }), null);
  assert.match(Ponto.validarBatida({ status: 'F', v: v0, tipo: 0, agoraMs: agora }), /não é dia de trabalho/);
  assert.match(Ponto.validarBatida({ status: 'X', v: v0, tipo: 0, agoraMs: agora }), /não é dia de trabalho/);
  assert.match(Ponto.validarBatida({ status: 'V', v: v0, tipo: 0, agoraMs: agora }), /férias/);
  assert.equal(Ponto.validarBatida({ status: 'Hy', v: v0, tipo: 0, agoraMs: agora }), null);   // feriado com o nome na lista
  assert.match(Ponto.validarBatida({ status: 'Hq', v: v0, tipo: 0, agoraMs: agora }), /não é dia de trabalho/);
  assert.match(Ponto.validarBatida({ status: 'T', v: v0, tipo: 1, agoraMs: agora }), /já foi registrada/);      // pulou a entrada
  const v1 = [b(1, '2026-12-22', 0, '09:59', { registrado_em: new Date(agora - 30e3).toISOString() }), null, null, null];
  assert.match(Ponto.validarBatida({ status: 'T', v: v1, tipo: 0, agoraMs: agora }), /já foi registrada/);      // toque duplo na entrada
  assert.match(Ponto.validarBatida({ status: 'T', v: v1, tipo: 1, agoraMs: agora }), /acabou de bater/);
  assert.equal(Ponto.validarBatida({ status: 'T', v: v1, tipo: 1, agoraMs: agora + 60e3 }), null);
  const v4 = [0, 1, 2, 3].map((i) => b(1, '2026-12-22', i, `1${i}:00`));
  assert.match(Ponto.validarBatida({ status: 'T', v: v4, tipo: 3, agoraMs: agora }), /quatro batidas/);
});

test('ajuste: justificativa obrigatória, sem pular batida, em ordem e sem dia futuro', () => {
  const v = [b(1, '2026-12-22', 0, '10:03'), b(1, '2026-12-22', 1, '13:00'), null, null];
  const ok = { v, tipo: 0, hora: '10:00', justificativa: 'chegou na hora, celular sem bateria', data: '2026-12-22', hoje: '2026-12-22', status: 'T' };
  assert.equal(Ponto.validarAjuste(ok), null);
  assert.match(Ponto.validarAjuste({ ...ok, justificativa: '  ok ' }), /justificativa/);
  assert.match(Ponto.validarAjuste({ ...ok, justificativa: 'x'.repeat(301) }), /até 300/);
  assert.match(Ponto.validarAjuste({ ...ok, hora: '25:00' }), /hora certa/);
  assert.match(Ponto.validarAjuste({ ...ok, hora: '10:03' }), /já é a hora/);
  assert.match(Ponto.validarAjuste({ ...ok, hora: '13:30' }), /antes da saída para o intervalo \(13:00\)/);
  assert.match(Ponto.validarAjuste({ ...ok, tipo: 3, hora: '17:12' }), /Ajuste antes a batida anterior \(volta do intervalo\)/);
  assert.equal(Ponto.validarAjuste({ ...ok, tipo: 2, hora: '14:00' }), null);                         // lança a volta esquecida
  assert.match(Ponto.validarAjuste({ ...ok, tipo: 2, hora: '12:00' }), /depois da saída para o intervalo/);
  assert.match(Ponto.validarAjuste({ ...ok, data: '2026-12-23' }), /ainda não chegou/);
  assert.match(Ponto.validarAjuste({ ...ok, status: 'V' }), /férias/);
  assert.equal(Ponto.validarAjuste({ ...ok, v: [null, null, null, null], status: 'F', hora: '14:00' }), null);   // chamado na folga
});

test('localização: guarda só coordenada válida, arredondada', () => {
  assert.deepEqual(Ponto.localizacao({}), { lat: null, lng: null, precisao: null });
  assert.deepEqual(Ponto.localizacao({ lat: 'x', lng: 1 }), { lat: null, lng: null, precisao: null });
  assert.deepEqual(Ponto.localizacao({ lat: 95, lng: 1 }), { lat: null, lng: null, precisao: null });
  assert.deepEqual(Ponto.localizacao({ lat: -10.94723456, lng: -37.07311119, precisao: 23.6 }), { lat: -10.947235, lng: -37.073111, precisao: 24 });
});

test('situação para a gestão: folga, ainda não entrou, intervalo, atraso, completo e falta de batida', () => {
  const e = E(), seg = '2026-12-21', ag = { data: seg, hora: '15:30' };
  const v = (...x) => Ponto.doDia(x, x[0] ? x[0].funcionario_id : 0, seg);
  assert.deepEqual(Ponto.situacao(e, 1, seg, [null, null, null, null], ag), { txt: 'Folga', tom: 'mut' });               // segunda: folga da Leilane
  assert.deepEqual(Ponto.situacao(e, 2, seg, [null, null, null, null], ag), { txt: 'Ainda não entrou', tom: 'warn' });
  assert.deepEqual(Ponto.situacao(e, 3, seg, [null, null, null, null], { data: seg, hora: '12:00' }), { txt: 'Entra às 14:48', tom: 'mut' });
  assert.deepEqual(Ponto.situacao(e, 2, seg, v(b(2, seg, 0, '10:02')), ag), { txt: 'Trabalhando', tom: 'ok' });
  assert.deepEqual(Ponto.situacao(e, 2, seg, v(b(2, seg, 0, '10:12'), b(2, seg, 1, '13:00')), ag), { txt: 'No intervalo, atraso de 12 min', tom: 'warn' });
  assert.deepEqual(Ponto.situacao(e, 2, seg, v(...[0, 1, 2, 3].map((i) => b(2, seg, i, ['10:00', '13:00', '14:00', '17:12'][i]))), ag), { txt: 'Completo', tom: 'ok' });
  assert.deepEqual(Ponto.situacao(e, 2, seg, v(b(2, seg, 0, '10:00'), b(2, seg, 1, '13:00')), { data: '2026-12-22', hora: '09:00' }), { txt: 'Falta volta do intervalo', tom: 'bad' });
  assert.deepEqual(Ponto.situacao(e, 2, seg, [null, null, null, null], { data: '2026-12-22', hora: '09:00' }), { txt: 'Sem batidas', tom: 'bad' });
  assert.deepEqual(Ponto.situacao(e, 1, seg, v(b(1, seg, 0, '10:00')), ag), { txt: 'Trabalhando fora da escala', tom: 'warn' });
});

test('intervalo: contagem a partir da saída, com a duração da configuração', () => {
  const seg = '2026-12-21';
  const saida = Date.parse('2026-12-21T16:00:20Z');   // 13:00:20 em Aracaju
  const v = [b(2, seg, 0, '10:00'), b(2, seg, 1, '13:00', { registrado_em: new Date(saida).toISOString() }), null, null];
  const d = Ponto.descanso(v, seg, {}, saida + 15 * 60e3);
  assert.equal(d.fimHora, '14:00'); assert.equal(d.restaMs, 45 * 60e3); assert.equal(Ponto.relogioDe(d.restaMs), '45:00');
  const m = Ponto.descanso(v, seg, { ponto_intervalo: 30 }, saida + 40 * 60e3);
  assert.equal(m.fimHora, '13:30'); assert.ok(m.restaMs < 0); assert.equal(Ponto.relogioDe(m.restaMs), '10:00');
  assert.equal(Ponto.intervaloMin({ ponto_intervalo: 5 }), 60);                    // fora de 15 a 180: volta ao padrão
  // Saída ajustada pela gestão: conta da hora ajustada (UTC-3).
  const aj = [v[0], b(2, seg, 1, '12:30', { ajustado: true, registrado_em: new Date(saida).toISOString() }), null, null];
  assert.equal(Ponto.descanso(aj, seg, {}, saida).fimHora, '13:30');
  assert.equal(Ponto.descanso([v[0], null, null, null], seg, {}, saida), null);
  assert.equal(Ponto.descanso([v[0], v[1], b(2, seg, 2, '13:58'), null], seg, {}, saida), null);
  assert.equal(Ponto.relogioDe(3725e3), '1:02:05');
});

test('folha preenchida: batidas do app, * no ajuste com justificativa, folga trabalhada como hora extra; em branco sem batidas', () => {
  const e = E();
  const batidas = [
    b(2, '2026-12-23', 0, '10:00', { ajustado: true, hora_original: '10:07' }), b(2, '2026-12-23', 1, '13:00'), b(2, '2026-12-23', 2, '14:00'), b(2, '2026-12-23', 3, '17:15'),
    b(2, '2026-12-15', 0, '14:00', { origem: 'gestao', ajustado: true }), b(2, '2026-12-15', 3, '18:00', { origem: 'gestao', ajustado: true }),   // terça 15: folga do Rafael
    b(1, '2026-12-22', 0, '09:58')
  ];
  const ajustes = [{ id: 1, funcionario_id: 2, data: '2026-12-23', tipo: 0, de: '10:07', para: '10:00', justificativa: 'chegou às <10:00>, celular travou', feito_por_nome: 'Eric', feito_em: '2026-12-22T15:00:00Z' }];
  const o = { ano: 2026, mes: 11, ids: [2], agora: new Date(2026, 11, 22, 18, 0), versao: 'v0.10.0', quem: 'Eric' };
  const h = Folha.ponto(e, Object.assign({ preenchida: true, batidas, ajustes }, o));
  assert.match(h, /<td><span class="m">10:00\*<\/span><\/td><td><span class="m">13:00<\/span><\/td><td><span class="m">14:00<\/span><\/td><td><span class="m">17:15<\/span><\/td>/);
  assert.match(h, /Entrada era 10:07: chegou às &lt;10:00&gt;, celular travou/);
  assert.doesNotMatch(h, /09:58/);   // batida de outra pessoa não entra
  assert.match(h, /Folga referente à escala 5x2<\/td><td class="he"><span class="m">14:00\*<\/span><\/td><td class="he"><span class="m">18:00\*<\/span><\/td><td class="ob">Trabalhou fora da escala: entrada 14:00\*, saída 18:00\*/);
  assert.match(h, /Dias com as quatro batidas<\/span><b class="m">1<\/b>/);
  assert.match(h, /Ajustes da gestão<\/span><b class="m">1<\/b>/);
  assert.match(h, /Dias trabalhados fora da escala<\/span><b class="m">1<\/b>/);
  assert.match(h, /Horários das batidas no app, com a hora do servidor/);
  assert.doesNotMatch(h, /undefined|NaN|null/);
  const branco = Folha.ponto(e, Object.assign({ preenchida: false, batidas, ajustes }, o));
  assert.doesNotMatch(branco, /10:00\*|Trabalhou fora|Ajustes da gestão|batidas no app/);
  assert.match(branco, /<td><\/td><td><\/td><td><\/td><td><\/td><td class="he"><\/td>/);
});
