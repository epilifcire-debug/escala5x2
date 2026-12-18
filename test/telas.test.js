'use strict';
// Smoke test das telas: roda public/app.js num DOM mínimo, com a API simulada, e confere o HTML de cada rota.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Escala = require('../lib/escala');

const hojeIso = Escala.iso(new Date());
const mesAtual = hojeIso.slice(0, 7), mesProx = Escala.mesMais(mesAtual, 1);
const FUNCS = [
  { id: 1, nome: 'Leilane', turma: 'A', folga_fixa: 1, ativo: true },
  { id: 2, nome: 'Rafael', turma: 'A', folga_fixa: 2, ativo: true },
  { id: 3, nome: 'Eric Filipe', turma: 'B', folga_fixa: 3, ativo: true },
  { id: 4, nome: 'Shirley', turma: 'B', folga_fixa: 4, ativo: true }
];
function estado(me, folgas) {
  return {
    versao: 'v0.7.0', me,
    config: Object.assign({}, Escala.CONFIG_PADRAO, { folgas_inicio: mesAtual }),
    funcionarios: FUNCS,
    feriados: [{ data: `${Number(hojeIso.slice(0, 4)) + 1}-03-17`, nome: 'Aniversário de Aracaju', tipo: 'municipal', fechado: false }],
    vesperas: [{ data: `${hojeIso.slice(0, 4)}-12-31`, nome: 'Véspera de Ano Novo' }],
    ajustes: [], escolhas: [], trocas: [], contas: [],
    folgas: [...FUNCS.map((f) => ({ mes: mesAtual, funcionario_id: f.id, dia: f.folga_fixa, origem: 'revezamento' })), ...folgas]
  };
}
function rodar(est) {
  const els = {};
  const el = (k) => (els[k] = els[k] || { innerHTML: '', textContent: '', classList: { add() {}, remove() {} }, focus() {}, querySelector: () => null, querySelectorAll: () => [] });
  const ouvintes = {};
  const chamadas = [];
  const ctx = {
    Escala, console, setTimeout: (f) => 0, clearTimeout() {}, setInterval() {}, requestAnimationFrame() {}, cancelAnimationFrame() {}, performance: { now: () => 0 },
    location: { hash: '#inicio' }, navigator: {}, localStorage: { getItem() {}, setItem() {} },
    matchMedia: () => ({ matches: true }), scrollTo() {}, confirm: () => true,
    VERSAO: 'v0.7.0',
    fetch: async (url, opt = {}) => { chamadas.push([opt.method, url, opt.body]); return { ok: true, status: 200, json: async () => (url === '/api/estado' ? est : url === '/api/usuarios' ? [] : { ok: true }) }; },
    document: { querySelector: (s) => el(s), querySelectorAll: () => [], addEventListener: (t, f) => { ouvintes[t] = f; }, documentElement: { dataset: {} }, body: { appendChild() {} } },
    addEventListener: (t, f) => { ouvintes['w:' + t] = f; }
  };
  ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8'), ctx);
  const ir = async (rota) => { ctx.location.hash = `#${rota}`; await ouvintes['w:hashchange'](); await new Promise((r) => setImmediate(r)); return els['#app'].innerHTML; };
  return { ir, ouvintes, chamadas };
}
const leilane = { id: 10, nome: 'Leilane', login: 'leilane', papel: 'funcionario', funcionario_id: 1 };
const gestor = { id: 1, nome: 'Eric Filipe', login: 'eric', papel: 'master', funcionario_id: null };

test('funcionário vê as folgas do próximo mês com previsão e pode escolher', async () => {
  const { ir } = rodar(estado(leilane, []));
  const html = await ir('feriados');
  assert.match(html, /Folgas e feriados/);
  assert.match(html, /Folga da semana/);
  assert.match(html, /previsão do revezamento/);
  assert.match(html, /data-folga="1" data-v="1"/);
  assert.match(html, /Vésperas de Natal e Ano Novo/);
  assert.match(html, /Colocar meu nome|Você já está de folga/);
  assert.doesNotMatch(html, /data-vesp=/);
  assert.match(html, /v0\.7\.0/);
  const ini = await ir('inicio');
  assert.match(ini, /Escolha o dia até o penúltimo dia do mês/);
});

test('mês completo trava a escolha do funcionário', async () => {
  const folgas = [[1, 2], [2, 3], [3, 4], [4, 1]].map(([id, dia]) => ({ mes: mesProx, funcionario_id: id, dia, origem: 'escolha' }));
  const { ir } = rodar(estado(leilane, folgas));
  const html = await ir('feriados');
  assert.match(html, /Completo · marcado na escala/);
  assert.doesNotMatch(html, /data-folga=/);
});

test('gestão vê o seletor para mudar o dia e as outras telas abrem', async () => {
  const { ir } = rodar(estado(gestor, []));
  const html = await ir('feriados');
  assert.match(html, /data-gfolga="1"/);
  assert.match(html, /Deixar para o revezamento|Mudar o dia de alguém/);
  for (const r of ['inicio', 'escala', 'trocas', 'equipe', 'usuarios', 'conta']) {
    const h = await ir(r);
    assert.ok(h.length > 500, r);
    assert.doesNotMatch(h, /undefined|NaN/, r);
  }
  assert.match(await ir('equipe'), /Revezar as folgas todo mês/);
});

test('escolher um dia chama a API com o mês e o dia', async () => {
  const { ir, ouvintes, chamadas } = rodar(estado(leilane, []));
  await ir('feriados');
  const botao = { dataset: { folga: '3', v: '1' }, disabled: false, closest() { return this; } };
  await ouvintes.click({ target: botao });
  await new Promise((r) => setImmediate(r));
  const c = chamadas.find(([m, u]) => m === 'POST' && u === '/api/folgas');
  assert.ok(c);
  assert.deepEqual(JSON.parse(c[2]), { mes: mesProx, dia: 3 });
});
