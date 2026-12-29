'use strict';
// Smoke test das telas: roda public/app.js num DOM mínimo, com a API simulada, e confere o HTML de cada rota.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Escala = require('../lib/escala');
const Folha = require('../lib/folha');
const Ponto = require('../lib/ponto');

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
    config: Object.assign({}, Escala.CONFIG_PADRAO, { sorteio_desde: null, folgas_inicio: mesAtual }),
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
    Escala, Folha, Ponto, console, print() { chamadas.push(['PRINT']); }, setTimeout: (f) => 0, clearTimeout() {}, setInterval() {}, requestAnimationFrame() {}, cancelAnimationFrame() {}, performance: { now: () => 0 },
    location: { hash: '#inicio' }, navigator: {}, localStorage: { getItem() {}, setItem() {} },
    matchMedia: () => ({ matches: true }), scrollTo() {}, confirm: () => true,
    VERSAO: 'v0.7.0',
    fetch: async (url, opt = {}) => {
      chamadas.push([opt.method, url, opt.body]);
      if (est.respostas && url in est.respostas) { const x = est.respostas[url]; return { ok: !x.erro, status: x.erro ? 400 : 200, json: async () => x }; }
      if (est.trocar && url !== '/api/me/senha' && url !== '/api/login' && url !== '/api/logout') return { ok: false, status: 403, json: async () => ({ erro: 'Crie sua nova senha para continuar.', trocar_senha: true }) };
      if (String(url).startsWith('/api/ponto?')) return { ok: true, status: 200, json: async () => est.ponto || { agora: { ms: Date.now(), data: Ponto.dataBR(Date.now()), hora: Ponto.horaBR(Date.now()) }, batidas: [], ajustes: [] } };
      return { ok: true, status: 200, json: async () => (url === '/api/estado' ? est : url === '/api/usuarios' ? (est.usuarios || []) : url === '/api/login' ? { ok: true, trocar_senha: !!est.trocar } : { ok: true }) };
    },
    document: { getElementById: () => null, querySelector: (s) => el(s), querySelectorAll: () => [], addEventListener: (t, f) => { ouvintes[t] = f; }, documentElement: { dataset: {} }, body: { appendChild() {} } },
    addEventListener: (t, f) => { ouvintes['w:' + t] = f; }
  };
  ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8'), ctx);
  const ir = async (rota) => { ctx.location.hash = `#${rota}`; await ouvintes['w:hashchange'](); await new Promise((r) => setImmediate(r)); return els['#app'].innerHTML; };
  return { ir, ouvintes, chamadas, ctx, els };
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

// Formulário simulado: FormData lê os campos de form._dados.
function formulario(id, dados) {
  return { id, _dados: dados, querySelector: () => ({ disabled: false }) };
}
function comFormData(ctx) {
  ctx.FormData = class { constructor(f) { this.f = f; } *[Symbol.iterator]() { yield* Object.entries(this.f._dados); } get(k) { return this.f._dados[k]; } };
  ctx.Object = Object;
}

test('com a senha provisória, qualquer tela leva para a nova senha', async () => {
  const est = Object.assign(estado(leilane, []), { trocar: true });
  const { ctx, ouvintes, els } = rodar(est);
  ctx.location.hash = '#inicio';
  await ouvintes['w:hashchange']();
  await new Promise((r) => setImmediate(r));
  assert.equal(ctx.location.hash.replace('#', ''), 'novasenha');
  ctx.location.hash = '#novasenha'; // o navegador grava com #
  await ouvintes['w:hashchange']();
  const html = els['#app'].innerHTML;
  assert.match(html, /Nova senha/);
  assert.match(html, /name="confirmar"/);
  assert.match(html, /id="fNovaSenha"/);
  assert.match(html, /diferente de 123mudar/);
  assert.match(html, /by: efcsys/);
  assert.match(html, /v0\.7\.0/);
  assert.doesNotMatch(html, /undefined|NaN/);
});

test('login com a senha provisória abre a nova senha e a troca manda nova e confirmação', async () => {
  const est = Object.assign(estado(leilane, []), { trocar: true });
  const { ctx, ouvintes, chamadas } = rodar(est);
  comFormData(ctx);
  ctx.location.hash = '#login';
  await ouvintes['w:hashchange']();
  await ouvintes.submit({ target: formulario('fLogin', { login: 'leilane', senha: '123mudar' }), preventDefault() {} });
  assert.equal(ctx.location.hash.replace('#', ''), 'novasenha');
  // senhas diferentes: avisa e não chama a API
  await ouvintes.submit({ target: formulario('fNovaSenha', { nova: 'segredo1', confirmar: 'segredo2' }), preventDefault() {} });
  assert.ok(!chamadas.some(([m, u]) => m === 'PUT' && u === '/api/me/senha'));
  // provisória de novo: também não
  await ouvintes.submit({ target: formulario('fNovaSenha', { nova: '123mudar', confirmar: '123mudar' }), preventDefault() {} });
  assert.ok(!chamadas.some(([m, u]) => m === 'PUT' && u === '/api/me/senha'));
  await ouvintes.submit({ target: formulario('fNovaSenha', { nova: 'segredo1', confirmar: 'segredo1' }), preventDefault() {} });
  const c = chamadas.find(([m, u]) => m === 'PUT' && u === '/api/me/senha');
  assert.ok(c);
  assert.deepEqual(JSON.parse(c[2]), { nova: 'segredo1', confirmar: 'segredo1' });
});

test('sem senha provisória, a tela de nova senha não abre', async () => {
  const { ctx, ouvintes } = rodar(estado(leilane, []));
  ctx.location.hash = '#novasenha';
  await ouvintes['w:hashchange']();
  assert.equal(ctx.location.hash.replace('#', ''), 'inicio');
});

test('Folgas mostra o 24 e o 31 uma vez só e trava a outra véspera de quem já pegou uma', async () => {
  const ano = Number(hojeIso.slice(0, 4));
  const est = estado(leilane, []);
  est.vesperas = [ano, ano + 1].flatMap((a) => [{ data: `${a}-12-24`, nome: 'Véspera de Natal' }, { data: `${a}-12-31`, nome: 'Véspera de Ano Novo' }]);
  est.escolhas = [{ funcionario_id: 1, data: `${ano}-12-31`, vai: true }];
  const { ir } = rodar(est);
  const html = await ir('feriados');
  const ontem = Escala.iso(Escala.addD(new Date(), -1));
  const daVez = Escala.vesperasDaVez(est.vesperas, ontem);
  const conta = (nome) => (html.match(new RegExp(`<b>${nome}</b>`, 'g')) || []).length;
  assert.equal(conta('Véspera de Natal'), daVez.filter((v) => v.data.endsWith('12-24')).length);
  assert.equal(conta('Véspera de Ano Novo'), daVez.filter((v) => v.data.endsWith('12-31')).length);
  assert.ok(conta('Véspera de Natal') <= 1 && conta('Véspera de Ano Novo') <= 1);
  const e = Escala.criar(est), d24 = `${ano}-12-24`;
  if (d24 >= hojeIso && e.semFeriado(1, d24) === 'T' && e.semFeriado(1, `${ano}-12-31`) === 'T') {
    assert.match(html, /Você já está na véspera de <span class="mono">31\/12<\/span>/);
    assert.doesNotMatch(html, new RegExp(`data-hol="${d24}" data-v="1"`));
  }
  assert.doesNotMatch(html, /undefined|NaN/);
});

test('semana do Início: dias tocáveis com resumo embaixo, sem texto solto', async () => {
  const { ir, ouvintes, els } = rodar(estado(leilane, []));
  const html = await ir('inicio');
  assert.match(html, /class="semana"/);
  assert.equal((html.match(/class="day /g) || []).length, 14);
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 2); // um dia escolhido por semana
  assert.match(html, /class="day-info"/);
  assert.match(html, /<wbr>–/);
  assert.doesNotMatch(html, /undefined|NaN/);
  // tocar num dia troca o resumo sem recarregar a tela
  const info = { innerHTML: '', classList: { add() {}, remove() {} }, offsetWidth: 0 };
  const irmaos = [];
  const box = { dataset: { fid: '1' }, querySelectorAll: () => irmaos, querySelector: () => info };
  const amanha = Escala.iso(Escala.addD(new Date(), 1));
  const botao = { dataset: { dia: amanha, sem: 'x' }, closest(s) { return s === '.semana' ? box : this; }, setAttribute() {} };
  irmaos.push(botao);
  await ouvintes.click({ target: botao });
  assert.match(info.innerHTML, /di-s/);
  assert.doesNotMatch(info.innerHTML, /undefined|NaN/);
});

test('Escala tem o botão Imprimir e ele monta a folha do mês e abre a impressão', async () => {
  const { ir, ouvintes, chamadas, els } = rodar(estado(leilane, []));
  const html = await ir('escala');
  assert.match(html, /data-act="imprimir"/);
  assert.match(html, /Imprimir (janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)/);
  await ouvintes.click({ target: { dataset: { act: 'imprimir' }, closest() { return this; } } });
  await new Promise((r) => setImmediate(r));
  assert.ok(chamadas.some(([m]) => m === 'PRINT'));
  const f = els['#folha'].innerHTML;
  assert.match(f, /class="fl"/);
  assert.match(f, /Impresso por Leilane/);
  assert.match(f, /v0\.7\.0/);
  assert.doesNotMatch(f, /undefined|NaN/);
  const g = rodar(estado(gestor, []));
  assert.match(await g.ir('escala'), /data-act="imprimir"/);
});

test('aviso da mudança de horário aparece no Início, no Painel e na Escala, e Equipe agenda a mudança', async () => {
  const amanha = Escala.iso(Escala.addD(new Date(), 1));
  const est = estado(leilane, []);
  est.config.periodos_horario = [{ desde: amanha, A: ['10:00', '17:12'], B: ['14:48', '22:00'] }];
  const { ir } = rodar(est);
  const ini = await ir('inicio');
  assert.match(ini, /class="aviso"/);
  assert.match(ini, /a escala passa a ser 5x2: turma A das <span class="mono">10:00<\/span> às <span class="mono">17:12<\/span> e turma B das <span class="mono">14:48<\/span> às <span class="mono">22:00<\/span>/);
  assert.match(await ir('escala'), /class="aviso"/);
  const est2 = estado(gestor, []);
  est2.config.periodos_horario = est.config.periodos_horario;
  const g = rodar(est2);
  comFormData(g.ctx);
  assert.match(await g.ir('inicio'), /class="aviso"/);
  const eq = await g.ir('equipe');
  assert.match(eq, /Mudança de horário com data/);
  assert.match(eq, new RegExp(`data-delmud="${amanha}"`));
  assert.doesNotMatch(eq, /undefined|NaN/);
  await g.ouvintes.submit({ target: formulario('fMud', { desde: amanha, A_ini: '10:00', A_fim: '18:12', B_ini: '13:48', B_fim: '22:00', motivo: 'Intervalo de 1 hora' }), preventDefault() {} });
  const c = g.chamadas.find(([m, u]) => m === 'PUT' && u === '/api/config');
  assert.ok(c);
  assert.deepEqual(JSON.parse(c[2]), { mudanca: { desde: amanha, motivo: 'Intervalo de 1 hora', A: ['10:00', '18:12'], B: ['13:48', '22:00'] } });
});

test('sem mudança marcada, nada de aviso', async () => {
  const { ir } = rodar(estado(leilane, []));
  assert.doesNotMatch(await ir('inicio'), /class="aviso"/);
});

test('quadro do mês: classes próprias, nenhum dia escondido pelo tema nem virando grade de feriado', async () => {
  const est = estado(gestor, []);
  const ano = Number(hojeIso.slice(0, 4));
  est.vesperas = [{ data: `${ano}-12-24`, nome: 'Véspera de Natal' }, { data: `${ano}-12-31`, nome: 'Véspera de Ano Novo' }];
  const { ir, ouvintes } = rodar(est);
  await ir('escala');
  await ouvintes.click({ target: { dataset: { view: 'mes' }, closest() { return this; } } });
  await new Promise((r) => setImmediate(r));
  const html = await ir('escala');
  const ths = html.match(/<th class="bd[^"]*"/g) || [];
  const dias = new Date(Number(hojeIso.slice(0, 4)), Number(hojeIso.slice(5, 7)), 0).getDate();
  assert.equal(ths.length, dias);
  // .td esconde no tema claro e .hol é a linha da lista de feriados: o quadro não pode usar essas classes
  assert.doesNotMatch(html, /<th class="[^"]*\b(td|hol|sun)\b/);
  assert.equal((html.match(/b-hoje/g) || []).length, 1);
  assert.match(html, /<span class="wd">/);
});

test('v0.8.3: troca de folga lista só quem é da outra turma', async () => {
  const shirley = { id: 14, nome: 'Shirley', login: 'shirley', papel: 'funcionario', funcionario_id: 4 };
  const { ir } = rodar(estado(shirley, []));
  const html = await ir('trocas');
  const sel = html.match(/<select name="para_id"[^>]*>([\s\S]*?)<\/select>/)[1];
  assert.match(sel, /Leilane · turma A/);
  assert.match(sel, /Rafael · turma A/);
  assert.doesNotMatch(sel, /Eric Filipe/);
  assert.match(html, /Com quem \(da outra turma\)/);
});

test('v0.9.0: Escala tem Folha de ponto, Equipe tem o painel de férias e o quadro mostra férias e cobertura', async () => {
  // Férias do Rafael cobrindo a semana que vem inteira (segunda é a folga da Leilane: alguém da turma B cobre).
  const seg = Escala.iso(Escala.addD(Escala.monday(new Date()), 7)), sab = Escala.iso(Escala.addD(Escala.fromIso(seg), 5));
  const est = estado(gestor, FUNCS.map((f) => ({ mes: Escala.mesDe(seg), funcionario_id: f.id, dia: f.folga_fixa, origem: 'gestao' })).filter((x) => x.mes !== mesAtual));
  est.ferias = [{ id: 9, funcionario_id: 2, inicio: seg, fim: sab, cobrir: true }];
  const g = rodar(est);
  assert.match(await g.ir('escala'), /data-act="ponto"/);
  const eq = await g.ir('equipe');
  assert.match(eq, /id="fFerias"/);
  assert.match(eq, /Rafael, de /);
  assert.match(eq, /data-delferias="9"/);
  assert.match(eq, /cobre <span class="mono">1<\/span> dia no horário da turma A/);
  assert.match(eq, /<td class="V"[^>]*>Fé<\/td>/);
  assert.match(eq, /<sup class="cob">A<\/sup>/);
  assert.doesNotMatch(eq, /undefined|NaN/);
  assert.match(await g.ir('inicio'), /Rafael sai de férias em/);
  // Funcionário também imprime a folha de ponto dele.
  const l = rodar(estado(leilane, []));
  assert.match(await l.ir('escala'), /data-act="ponto"/);
});

test('v0.10.0: Ponto do funcionário: relógio, quatro batidas em ordem, contagem do intervalo e histórico', async () => {
  const est = estado(leilane, []);
  const e = Escala.criar(est), hojeP = Ponto.dataBR(Date.now());
  const f = FUNCS.find((x) => Escala.works(e.status(x.id, hojeP)));
  if (!f) return; // dia sem ninguém trabalhando (ex.: feriado fechado): nada para conferir
  est.me = { id: 20, nome: f.nome, login: 'x', papel: 'funcionario', funcionario_id: f.id };
  const saiu = Date.now() - 10 * 60e3;
  est.ponto = { agora: { ms: Date.now(), data: hojeP, hora: Ponto.horaBR(Date.now()) }, ajustes: [],
    batidas: [{ id: 1, funcionario_id: f.id, data: hojeP, tipo: 0, hora: '10:00', origem: 'app', lat: -10.9, lng: -37.07, precisao: 20, ajustado: false },
      { id: 2, funcionario_id: f.id, data: hojeP, tipo: 1, hora: Ponto.horaBR(saiu), origem: 'app', registrado_em: new Date(saiu).toISOString(), lat: null, lng: null, ajustado: false }] };
  const { ir, ouvintes, chamadas } = rodar(est);
  const html = await ir('ponto');
  assert.match(html, /<h1>Ponto<\/h1>/);
  assert.match(html, /id="relogio"/);
  assert.match(html, /Hora de Aracaju \(servidor\)/);
  assert.match(html, /data-bater="2" (?!disabled)/);              // volta do intervalo é a próxima
  assert.match(html, /data-bater="3" disabled/);
  assert.match(html, /id="descanso"/);
  assert.match(html, /Intervalo: faltam/);
  assert.match(html, /(49|50):\d\d/);
  assert.match(html, /Últimos dias/);
  assert.match(html, /href="#ponto" aria-current="page"/);
  assert.doesNotMatch(html, /undefined|NaN/);
  await ouvintes.click({ target: { dataset: { bater: '2' }, disabled: false, closest() { return this; } } });
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
  const post = chamadas.find(([m, u]) => m === 'POST' && u === '/api/ponto/bater');
  assert.ok(post);
  assert.equal(JSON.parse(post[2]).tipo, 2);
});

test('v0.10.0: Ponto da equipe para a gestão: situação, ajustes registrados e Ajustar; Início do funcionário com o atalho', async () => {
  const est = estado(gestor, []), hojeP = Ponto.dataBR(Date.now());
  est.ponto = { agora: { ms: Date.now(), data: hojeP, hora: '15:00' },
    batidas: [{ id: 5, funcionario_id: 2, data: hojeP, tipo: 0, hora: '10:00', origem: 'app', lat: -10.9, lng: -37.07, precisao: 15, ajustado: true, hora_original: '10:09' }],
    ajustes: [{ id: 1, funcionario_id: 2, data: hojeP, tipo: 0, de: '10:09', para: '10:00', justificativa: 'esqueceu de <bater>', feito_por_nome: 'Eric Filipe', feito_em: new Date().toISOString() }] };
  const { ir } = rodar(est);
  const html = await ir('ponto');
  assert.match(html, /Ponto da equipe/);
  assert.match(html, /<span class="mono">10:00\*<\/span>/);
  assert.match(html, /google\.com\/maps\?q=-10\.9,-37\.07/);
  assert.match(html, /data-ajustar="2"/);
  assert.match(html, /esqueceu de &lt;bater&gt;/);
  assert.match(html, /Feito por Eric/);
  assert.match(html, /data-pdia="-1"/);
  assert.match(html, /data-act="ponto"/);
  assert.match(html, /class="tabbar t6"/);
  assert.doesNotMatch(html, /undefined|NaN/);
  const eq = rodar(estado(gestor, []));
  assert.match(await eq.ir('equipe'), /name="ponto_intervalo"[^>]*value="60"/);
});

test('v0.10.0: motivo da mudança de horário aparece no aviso e nas folhas; Equipe guarda o motivo', async () => {
  const { novosHorarios } = require('../lib/config');
  const motivo = 'Pela CLT, intervalo de no mínimo 1 hora acima de 6 horas.';
  const a = { horarios: Escala.CONFIG_PADRAO.horarios, periodos_horario: [{ desde: '2026-12-21', A: ['10:00', '18:12'], B: ['13:48', '22:00'], motivo }] };
  assert.equal(novosHorarios(a, { mudanca: { desde: '2026-12-21', A: ['10:00', '18:12'], B: ['13:48', '22:00'] } }, '2026-12-20').config.periodos_horario[0].motivo, motivo);
  assert.equal(novosHorarios(a, { mudanca: { desde: '2026-12-21', A: ['10:00', '18:12'], motivo: '' } }, '2026-12-20').config.periodos_horario[0].motivo, undefined);
  const est = estado(gestor, []);
  est.config.periodos_horario = [{ desde: Escala.iso(Escala.addD(new Date(), 1)), A: ['10:00', '18:12'], B: ['13:48', '22:00'], motivo: 'Motivo <x>' }];
  const g = rodar(est);
  assert.match(await g.ir('inicio'), /<span class="aviso-mot">Motivo &lt;x&gt;<\/span>/);
  assert.match(await g.ir('equipe'), /Motivo: Motivo &lt;x&gt;/);
  const E = Escala.criar({ config: Object.assign({}, Escala.CONFIG_PADRAO, { sorteio_desde: null, folgas_inicio: '2026-12', periodos_horario: [{ desde: '2026-12-21', A: ['10:00', '18:12'], B: ['13:48', '22:00'], motivo }] }), funcionarios: FUNCS, folgas: [], feriados: [], vesperas: [], ajustes: [], escolhas: [] });
  const o = { ano: 2026, mes: 11, agora: new Date(2026, 11, 20), versao: 'v0.10.0' };
  assert.match(Folha.montar(E, o), /turma A das <span class="m">10:00<\/span> às <span class="m">18:12<\/span>.*<span class="fl-mot">Pela CLT/s);
  assert.match(Folha.ponto(E, { ...o, ids: ['2'] }), /Horário novo a partir de 21\/12:<\/b> turma A das <span class="m">10:00<\/span> às <span class="m">18:12<\/span>\. Pela CLT/);
});

test('v0.11.0: com folgas sorteadas a partir do mês que vem, as telas mostram as semanas e não pedem escolha', async () => {
  const comSorteio = (me) => { const e = estado(me, []); e.config.sorteio_desde = Escala.iso(Escala.monday(Escala.addD(Escala.fromIso(`${mesProx}-01`), 6))); e.config.folgas_semana = {}; return e; };
  const f = rodar(comSorteio(leilane));
  const ini = await f.ir('inicio');
  assert.doesNotMatch(ini, /Escolha o dia até o penúltimo/);
  const fol = await f.ir('feriados');
  assert.match(fol, /As folgas da semana são sorteadas pelo sistema/);
  const g = rodar(comSorteio(gestor));
  await g.ir('feriados');
  const h = await g.ir('feriados');
  assert.match(h, /Sorteadas pelo sistema/);
  assert.match(h, /Semana de \d\d\/\d\d a \d\d\/\d\d/);
  assert.doesNotMatch(h, /undefined|NaN/);
  const eq = await g.ir('equipe');
  assert.doesNotMatch(eq, /Revezar as folgas todo mês/);
  const esc = await g.ir('escala');
  assert.doesNotMatch(esc, /undefined|NaN/);
  assert.match(esc, /Folgas em [a-zç]+<\/h3>/);
  assert.match(esc, /<span class="mono">\d+<\/span> folgas?: <span class="mono">\d+<\/span> na semana e <span class="mono">\d+<\/span> no domingo/);
  assert.match(h, /na semana e <span class="mono">\d+<\/span> no domingo/);
  assert.match(eq, /Folga de [a-zç]+: [a-zç]+ · \d+ no mês|Folgas em [a-zç]+: \d+/);
  assert.match(ini, /Em [a-zç]+: <span class="mono">\d+<\/span> folga/);
});

test('v0.13.0: duas etapas no login: depois da senha, o mesmo card pede o código; o pedido avisa que o app tem a tela', async () => {
  const est = Object.assign(estado(gestor, []), { respostas: { '/api/login': { ok: true, etapa: 'codigo' }, '/api/etapa/confirmar': { ok: true, trocar_senha: true } } });
  const { ctx, ouvintes, chamadas, els } = rodar(est);
  comFormData(ctx);
  ctx.location.hash = '#login';
  await ouvintes['w:hashchange']();
  await ouvintes.submit({ target: formulario('fLogin', { login: 'eric', senha: 'x123456' }), preventDefault() {} });
  const login = chamadas.find(([m, u]) => m === 'POST' && u === '/api/login');
  assert.equal(JSON.parse(login[2]).etapas, true, 'app novo avisa o servidor que tem a tela do código');
  const h = els['#app'].innerHTML;
  assert.match(h, /Confirme que é você/);
  assert.match(h, /class="otp-campo mono" inputmode="numeric" autocomplete="one-time-code"/);
  assert.match(h, /Usar código de reserva/);
  assert.match(h, /auth-card/, 'mesmo card do login');
  assert.match(h, /v0\.7\.0/, 'versão continua no card');
  // código com menos de 6 números: avisa e não chama a API
  await ouvintes.submit({ target: formulario('fCodigo', { codigo: '123' }), preventDefault() {} });
  assert.ok(!chamadas.some(([, u]) => u === '/api/etapa/confirmar'));
  await ouvintes.submit({ target: formulario('fCodigo', { codigo: '123456' }), preventDefault() {} });
  const c = chamadas.find(([m, u]) => m === 'POST' && u === '/api/etapa/confirmar');
  assert.deepEqual(JSON.parse(c[2]), { codigo: '123456' });
  assert.equal(ctx.location.hash.replace('#', ''), 'novasenha', 'senha provisória: depois do código, a tela de nova senha');
});

test('v0.13.0: cadastro logo depois da senha mostra QR, botão do autenticador, chave e depois os códigos de reserva', async () => {
  const est = Object.assign(estado(gestor, []), { respostas: {
    '/api/login': { ok: true, etapa: 'cadastrar' },
    '/api/duas-etapas/iniciar': { endereco: 'otpauth://totp/Escala%205x2%3Aeric?secret=ABCDEFGHIJKLMNOP&issuer=Escala%205x2', chave: 'ABCDEFGHIJKLMNOP', qr_svg: '<svg id="qrteste"></svg>' },
    '/api/duas-etapas/ativar': { ok: true, reserva: ['ABCDE-23456', 'FGHJK-78923'], trocar_senha: false }
  } });
  const { ctx, ouvintes, chamadas, els } = rodar(est);
  comFormData(ctx);
  ctx.location.hash = '#login';
  await ouvintes['w:hashchange']();
  await ouvintes.submit({ target: formulario('fLogin', { login: 'eric', senha: 'x123456' }), preventDefault() {} });
  await new Promise((r) => setImmediate(r));
  assert.ok(chamadas.some(([m, u]) => m === 'POST' && u === '/api/duas-etapas/iniciar'));
  const box = els['#cadBox'].innerHTML;
  assert.match(box, /<svg id="qrteste">/);
  assert.match(box, /href="otpauth:\/\/totp\/Escala%205x2%3Aeric\?secret=ABCDEFGHIJKLMNOP&amp;issuer=Escala%205x2">Abrir no autenticador/);
  assert.match(box, /ABCD EFGH IJKL MNOP/);
  await ouvintes.submit({ target: formulario('fAtivar', { codigo: '654321' }), preventDefault() {} });
  const h = els['#app'].innerHTML;
  assert.match(h, /Guarde os códigos de reserva/);
  assert.match(h, /ABCDE-23456/);
  assert.match(h, /Já guardei, entrar/);
  assert.doesNotMatch(h, /Voltar para a senha/, 'com os códigos na tela, não dá para voltar e perder');
});

test('v0.13.0: Conta da gestão tem o cartão das duas etapas; Usuários tem Zerar só para admin que cadastrou', async () => {
  const est = Object.assign(estado(Object.assign({ cadastrado: true }, gestor), []), {
    respostas: { '/api/duas-etapas': { ativo: true, reserva: 5, modo: 'opcional' } },
    usuarios: [
      { id: 1, nome: 'Eric Filipe', login: 'eric', papel: 'master', ativo: true, duas_etapas: true },
      { id: 2, nome: 'Gil Gestor', login: 'gil', papel: 'gestor', ativo: true, duas_etapas: true },
      { id: 3, nome: 'Ana Gestora', login: 'ana', papel: 'gestor', ativo: true, duas_etapas: false },
      { id: 10, nome: 'Leilane', login: 'leilane', papel: 'funcionario', funcionario_id: 1, ativo: true, duas_etapas: false }
    ]
  });
  const { ir, els } = rodar(est);
  const conta = await ir('conta');
  assert.match(conta, /Duas etapas/);
  await new Promise((r) => setImmediate(r));
  assert.match(els['#deInfo'].innerHTML, /Restam 5 códigos de reserva/);
  assert.match(els['#deInfo'].innerHTML, /Trocar celular ou códigos/);
  const us = await ir('usuarios');
  assert.match(us, /data-zerar="2"/);
  assert.doesNotMatch(us, /data-zerar="1"/, 'nas próprias não');
  assert.doesNotMatch(us, /data-zerar="3"/);
  assert.doesNotMatch(us, /data-zerar="10"/);
  const func = rodar(estado(leilane, []));
  assert.doesNotMatch(await func.ir('conta'), /Duas etapas/, 'funcionário não muda');
});
