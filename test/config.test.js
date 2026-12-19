'use strict';
// Gravação dos horários e da mudança de horário com data (PUT /api/config).
const test = require('node:test');
const assert = require('node:assert/strict');
const { novosHorarios } = require('../lib/config');
const Escala = require('../lib/escala');

const ATUAL = { referencia: '2026-12-14', turma_domingo_par: 'B', horarios: { A: ['10:00', '16:00'], B: ['16:00', '22:00'], especial: ['14:00', '20:00'] }, revezar: true };
const MUD = { desde: '2026-12-21', A: ['10:00', '17:12'], B: ['14:48', '22:00'] };

test('agendar a mudança a partir de 21/12 guarda o período e não mexe no horário de hoje', () => {
  const r = novosHorarios(ATUAL, { mudanca: MUD }, '2026-12-18');
  assert.ok(!r.erro);
  assert.deepEqual(r.config.periodos_horario, [MUD]);
  assert.deepEqual(r.config.horarios.A, ['10:00', '16:00']);
  assert.deepEqual(r.config.horarios.vespera, ['09:00', '18:00']); // padrão completa a config antiga
  assert.equal(r.config.turma_domingo_par, 'B');
  assert.equal(r.config.revezar, true);
  const e = Escala.criar({ config: r.config });
  assert.deepEqual(e.horariosEm('2026-12-20').A, ['10:00', '16:00']);
  assert.deepEqual(e.horariosEm('2026-12-21').A, ['10:00', '17:12']);
});

test('mesma data troca a mudança, remover cancela, data passada e horário errado são recusados', () => {
  const com = novosHorarios(ATUAL, { mudanca: MUD }, '2026-12-18').config;
  const troca = novosHorarios(com, { mudanca: { desde: '2026-12-21', A: ['09:00', '17:00'] } }, '2026-12-18').config;
  assert.equal(troca.periodos_horario.length, 1);
  assert.deepEqual(troca.periodos_horario[0].A, ['09:00', '17:00']);
  assert.equal(novosHorarios(com, { mudanca: { desde: '2026-12-21', remover: true } }, '2026-12-18').config.periodos_horario.length, 0);
  assert.match(novosHorarios(ATUAL, { mudanca: MUD }, '2026-12-22').erro, /hoje ou depois/);
  assert.match(novosHorarios(ATUAL, { mudanca: { desde: '2026-12-21', A: ['18:00', '10:00'] } }, '2026-12-18').erro, /Confira/);
  assert.match(novosHorarios(ATUAL, { mudanca: { desde: '2026-12-21' } }, '2026-12-18').erro, /pelo menos uma turma/);
  assert.match(novosHorarios(ATUAL, { mudanca: { desde: 'x' } }, '2026-12-18').erro, /data/);
});

test('salvar horários em Equipe antes da mudança muda a base; depois da mudança muda o período e os dias antigos ficam', () => {
  const com = novosHorarios(ATUAL, { mudanca: MUD }, '2026-12-18').config;
  const form = (A, B) => ({ horarios: { A, B, especial: ['14:00', '20:00'], vespera: ['09:00', '18:00'] } });
  // antes: o formulário mostra 10–16 / 16–22; mudar a B para 15–22 mexe na base
  const antes = novosHorarios(com, form(['10:00', '16:00'], ['15:00', '22:00']), '2026-12-18').config;
  assert.deepEqual(antes.horarios.B, ['15:00', '22:00']);
  assert.deepEqual(antes.periodos_horario[0].B, ['14:48', '22:00']);
  // depois: o formulário mostra 10–17:12 / 14:48–22; mudar a A para 10–17:30 grava no período
  const depois = novosHorarios(com, form(['10:00', '17:30'], ['14:48', '22:00']), '2026-12-23').config;
  assert.deepEqual(depois.periodos_horario[0].A, ['10:00', '17:30']);
  assert.deepEqual(depois.horarios.A, ['10:00', '16:00']);
  assert.deepEqual(com.periodos_horario[0].A, ['10:00', '17:12']); // não mexe no objeto de entrada
  const e = Escala.criar({ config: depois });
  assert.deepEqual(e.horariosEm('2026-12-18').A, ['10:00', '16:00']);
  assert.deepEqual(e.horariosEm('2026-12-23').A, ['10:00', '17:30']);
});

test('salvar só o revezamento (sem horários) mantém tudo', () => {
  const com = novosHorarios(ATUAL, { mudanca: MUD }, '2026-12-18').config;
  const r = novosHorarios(com, {}, '2026-12-23');
  assert.deepEqual(r.config.periodos_horario, [MUD]);
  assert.deepEqual(r.config.horarios.A, ['10:00', '16:00']);
});

test('v0.8.2: o horário de uma mudança marcada não entra nos horários de hoje (senão valeria para os dias antes)', () => {
  const com = novosHorarios(ATUAL, { mudanca: MUD }, '2026-12-18').config;
  const hojeForm = { A: ['10:00', '16:00'], B: ['16:00', '22:00'], especial: ['14:00', '20:00'], vespera: ['09:00', '18:00'] };
  const r = novosHorarios(com, { horarios: Object.assign({}, hojeForm, { A: ['10:00', '17:12'], B: ['14:48', '22:00'] }) }, '2026-12-19');
  assert.match(r.erro, /começa em 21\/12.*vale até 20\/12/);
  // Salvar o formulário sem mexer nos horários (só a turma do domingo, por exemplo) continua funcionando.
  const ok = novosHorarios(com, { horarios: hojeForm }, '2026-12-19');
  assert.ok(!ok.erro);
  assert.deepEqual(ok.config.horarios.A, ['10:00', '16:00']);
  // Outro horário qualquer continua podendo ser salvo.
  assert.ok(!novosHorarios(com, { horarios: Object.assign({}, hojeForm, { A: ['09:00', '15:00'] }) }, '2026-12-19').erro);
  // Depois que a mudança começou, o formulário edita o período e não há bloqueio.
  assert.ok(!novosHorarios(com, { horarios: Object.assign({}, hojeForm, { A: ['10:00', '17:12'], B: ['14:48', '22:00'] }) }, '2026-12-21').erro);
});
