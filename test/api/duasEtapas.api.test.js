'use strict';
// Duas etapas pela API, num Postgres de teste (nunca o de produção). Regras R1 a R8 de docs/projetos/duas-etapas.md.
// Uso: TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5439/escala npm run test:api
// Cada execução usa um schema próprio e apaga no fim. Leva ~1 a 2 min: o mesmo código não vale duas vezes, então às vezes espera o próximo.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawn } = require('child_process');
const { Pool } = require('pg');
const D = require('../../lib/duasEtapas');

const URL_BANCO = process.env.TEST_DATABASE_URL;
const SCHEMA = `teste2fa_${process.pid}`;
const JWT = 'segredo-de-teste-com-mais-de-32-caracteres!!';
const SENHA_MASTER = 'senha-master-1';
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
let porta = 5600 + (process.pid % 300);
const alvo = { base: '' }; // servidor da vez: os clientes seguem com os mesmos cookies quando ele reinicia em outro modo

/* ---------- servidor ---------- */
function subir(modo, extra = {}) {
  const p = ++porta;
  const env = { ...process.env, PORT: String(p), DATABASE_URL: URL_BANCO, JWT_SECRET: JWT, DB_SCHEMA: SCHEMA, NODE_ENV: 'test', MASTER_LOGIN: 'eric', MASTER_SENHA: SENHA_MASTER, MASTER_NOME: 'Eric Filipe', ...extra };
  if (modo === undefined) delete env.DUAS_ETAPAS; else env.DUAS_ETAPAS = modo;
  const filho = spawn(process.execPath, [path.join(__dirname, '..', '..', 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const s = { base: `http://127.0.0.1:${p}`, log: '', filho, saiu: null };
  alvo.base = s.base;
  filho.stdout.on('data', (b) => { s.log += b; });
  filho.stderr.on('data', (b) => { s.log += b; });
  filho.on('exit', (c, sinal) => { s.saiu = c ?? sinal; });
  s.pronto = (async () => {
    for (let i = 0; i < 100; i++) {
      if (s.saiu !== null) return false;
      try { if ((await fetch(`${s.base}/health`)).ok) return true; } catch { /* ainda subindo */ }
      await espera(100);
    }
    throw new Error(`servidor não subiu:\n${s.log}`);
  })();
  s.parar = () => new Promise((ok) => { if (s.saiu !== null) return ok(); filho.on('exit', ok); filho.kill(); });
  return s;
}

/* ---------- navegador de mentira: guarda os cookies ---------- */
function cliente() {
  const jar = new Map();
  const c = {
    jar,
    async pedir(method, url, body) {
      const r = await fetch(alvo.base + url, {
        method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}) },
        body: body ? JSON.stringify(body) : undefined, redirect: 'manual'
      });
      for (const sc of r.headers.getSetCookie()) {
        const [par, ...attrs] = sc.split(';'); const i = par.indexOf('=');
        const k = par.slice(0, i).trim(), v = par.slice(i + 1).trim();
        const apaga = !v || attrs.some((a) => /^\s*expires=.*1970/i.test(a) || /^\s*max-age=0\s*$/i.test(a));
        if (apaga) jar.delete(k); else jar.set(k, v);
      }
      return { status: r.status, data: await r.json().catch(() => ({})) };
    },
    entrar: (login, senha, etapas = true) => c.pedir('POST', '/api/login', { login, senha, ...(etapas ? { etapas: true } : {}) })
  };
  return c;
}

/* ---------- autenticador de mentira ---------- */
function deBase32(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = 0, v = 0; const out = [];
  for (const ch of s) { v = (v << 5) | A.indexOf(ch); bits += 5; if (bits >= 8) { bits -= 8; out.push((v >> bits) & 255); } }
  return Buffer.from(out);
}
// Guarda o último passo usado (o servidor recusa o mesmo passo de novo). Usa o passo atual ou o seguinte; se os dois já foram, espera.
function autenticador(chave) {
  const a = { segredo: deBase32(chave), ultimo: 0 };
  a.codigo = async () => {
    for (;;) {
      const atual = Math.floor(Date.now() / 30000);
      const p = [atual, atual + 1].find((x) => x > a.ultimo);
      if (p !== undefined) { a.ultimo = p; return D.codigoTotp(a.segredo, p); }
      await espera((atual + 1) * 30000 - Date.now() + 300);
    }
  };
  a.errado = () => D.codigoTotp(a.segredo, Math.floor(Date.now() / 30000) + 9);
  return a;
}

test('duas etapas pela API (R1 a R8)', { skip: !URL_BANCO && 'sem TEST_DATABASE_URL' }, async (t) => {
  const pool = new Pool({ connectionString: URL_BANCO });
  const servidores = [];
  const novo = async (modo, extra) => { const s = subir(modo, extra); servidores.push(s); assert.equal(await s.pronto, true, s.log); return s; };
  t.after(async () => { for (const s of servidores) await s.parar(); await pool.query(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`); await pool.end(); });

  await t.test('valor errado em DUAS_ETAPAS: o app não sobe e diz por quê', async () => {
    const s = subir('sim'); servidores.push(s);
    assert.equal(await s.pronto, false);
    assert.equal(s.saiu, 1);
    assert.match(s.log, /DUAS_ETAPAS aceita só: opcional, obrigatoria ou desligada/);
  });

  // ---------- modo padrão (variável ausente = opcional) ----------
  let srv = await novo(undefined);
  const master = cliente();
  let r = await master.entrar('eric', SENHA_MASTER);
  assert.equal(r.status, 200, 'opcional: admin sem cadastro entra só com a senha (ninguém trancado ao publicar)');
  assert.equal(r.data.etapa, undefined);
  assert.equal((await master.pedir('GET', '/api/estado')).status, 200);
  for (const [nome, login, papel] of [['Gil Gestor', 'gil', 'gestor'], ['Fabi Func', 'fabi', 'funcionario'], ['Pedro Promovido', 'pedro', 'funcionario']]) {
    assert.equal((await master.pedir('POST', '/api/usuarios', { nome, login, senha: 'senha-123', papel })).status, 200);
  }
  const ids = Object.fromEntries((await master.pedir('GET', '/api/usuarios')).data.map((u) => [u.login, u.id]));
  const st0 = await master.pedir('GET', '/api/duas-etapas');
  assert.deepEqual(st0.data, { ativo: false, reserva: 0, modo: 'opcional' });
  const fabi = cliente();
  assert.equal((await fabi.entrar('fabi', 'senha-123')).status, 200);
  assert.equal((await fabi.pedir('GET', '/api/duas-etapas')).status, 403, 'funcionário não usa duas etapas');

  let autMaster, reservaMaster;
  await t.test('cadastro pela Conta (R4, R5): senha, QR, primeiro código, 8 reservas; derruba as outras sessões', async () => {
    const outro = cliente();
    assert.equal((await outro.entrar('eric', SENHA_MASTER)).status, 200);
    assert.equal((await master.pedir('POST', '/api/duas-etapas/iniciar', { senha: 'errada' })).data.erro, 'Senha incorreta.');
    r = await master.pedir('POST', '/api/duas-etapas/iniciar', { senha: SENHA_MASTER });
    assert.equal(r.status, 200);
    assert.match(r.data.endereco, /^otpauth:\/\/totp\/Escala%205x2%3Aeric\?secret=[A-Z2-7]{32}&issuer=Escala%205x2$/);
    assert.match(r.data.qr_svg, /^<svg[\s\S]*<\/svg>\s*$/);
    autMaster = autenticador(r.data.chave);
    const linha = (await pool.query(`SELECT segredo, segredo_novo FROM "${SCHEMA}".duas_etapas WHERE usuario_id=$1`, [ids.eric])).rows[0];
    assert.equal(linha.segredo, null);
    assert.ok(!linha.segredo_novo.includes(r.data.chave), 'segredo cifrado no banco');
    assert.equal((await master.pedir('POST', '/api/duas-etapas/ativar', { codigo: autMaster.errado() })).status, 400);
    r = await master.pedir('POST', '/api/duas-etapas/ativar', { codigo: await autMaster.codigo() });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    reservaMaster = r.data.reserva;
    assert.equal(reservaMaster.length, 8);
    reservaMaster.forEach((c) => assert.match(c, /^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/));
    const hashes = (await pool.query(`SELECT codigo_hash FROM "${SCHEMA}".codigos_reserva WHERE usuario_id=$1`, [ids.eric])).rows.map((x) => x.codigo_hash);
    assert.equal(hashes.length, 8);
    assert.ok(!hashes.some((h) => reservaMaster.some((c) => h.includes(c.replace('-', '')))), 'só o hash no banco');
    assert.equal((await master.pedir('GET', '/api/estado')).status, 200, 'quem ativou continua dentro');
    assert.equal((await outro.pedir('GET', '/api/estado')).status, 401, 'as outras sessões caem');
    assert.deepEqual((await master.pedir('GET', '/api/duas-etapas')).data, { ativo: true, reserva: 8, modo: 'opcional' });
  });

  await t.test('R1: senha certa de admin cobrado não abre sessão; app antigo recebe aviso para atualizar', async () => {
    const c = cliente();
    r = await c.entrar('eric', SENHA_MASTER, false);
    assert.equal(r.status, 400);
    assert.match(r.data.erro, /Feche e abra o app para atualizar/);
    r = await c.entrar('eric', SENHA_MASTER);
    assert.deepEqual(r.data, { ok: true, etapa: 'codigo' });
    assert.ok(!c.jar.has('escala_sessao'), 'sem cookie de sessão');
    assert.ok(c.jar.has('escala_etapa'));
    assert.equal((await c.pedir('GET', '/api/estado')).status, 401);
    assert.deepEqual((await c.pedir('GET', '/api/etapa')).data, { etapa: 'codigo' });
    // sessão válida em tudo, menos na marca da segunda etapa: não vale para admin cobrado
    const v = (await pool.query(`SELECT sessao_v FROM "${SCHEMA}".usuarios WHERE id=$1`, [ids.eric])).rows[0].sessao_v;
    const semMarca = cliente(); semMarca.jar.set('escala_sessao', require('jsonwebtoken').sign({ uid: ids.eric, v }, JWT));
    assert.equal((await semMarca.pedir('GET', '/api/estado')).status, 401);
    const comMarca = cliente(); comMarca.jar.set('escala_sessao', require('jsonwebtoken').sign({ uid: ids.eric, v, de: 1 }, JWT));
    assert.equal((await comMarca.pedir('GET', '/api/estado')).status, 200, 'controle: só a marca muda o resultado');
  });

  await t.test('R2: código certo entra; o mesmo código não vale duas vezes', async () => {
    const c = cliente();
    await c.entrar('eric', SENHA_MASTER);
    const cod = await autMaster.codigo();
    r = await c.pedir('POST', '/api/etapa/confirmar', { codigo: cod });
    assert.deepEqual(r.data, { ok: true, trocar_senha: false });
    assert.ok(!c.jar.has('escala_etapa'));
    assert.equal((await c.pedir('GET', '/api/estado')).status, 200);
    const c2 = cliente();
    await c2.entrar('eric', SENHA_MASTER);
    r = await c2.pedir('POST', '/api/etapa/confirmar', { codigo: cod });
    assert.equal(r.status, 400);
    assert.match(r.data.erro, /já usado/);
    assert.equal((await c2.pedir('POST', '/api/etapa/confirmar', { codigo: await autMaster.codigo() })).status, 200);
  });

  await t.test('dois pedidos ao mesmo tempo com o mesmo código: só um entra', async () => {
    const a = cliente(), b = cliente();
    await a.entrar('eric', SENHA_MASTER); await b.entrar('eric', SENHA_MASTER);
    const cod = await autMaster.codigo();
    const [ra, rb] = await Promise.all([a.pedir('POST', '/api/etapa/confirmar', { codigo: cod }), b.pedir('POST', '/api/etapa/confirmar', { codigo: cod })]);
    assert.deepEqual([ra.status, rb.status].sort(), [200, 400]);
  });

  await t.test('R4: código de reserva entra uma vez só (com ou sem traço, minúsculo)', async () => {
    const c = cliente();
    await c.entrar('eric', SENHA_MASTER);
    r = await c.pedir('POST', '/api/etapa/confirmar', { codigo: reservaMaster[0].toLowerCase() });
    assert.equal(r.status, 200);
    const c2 = cliente();
    await c2.entrar('eric', SENHA_MASTER);
    assert.equal((await c2.pedir('POST', '/api/etapa/confirmar', { codigo: reservaMaster[0].replace('-', '') })).status, 400);
    assert.equal((await master.pedir('GET', '/api/duas-etapas')).data.reserva, 7);
  });

  // gestor cadastra (pela Conta) para os testes de limite
  const gil = cliente();
  assert.equal((await gil.entrar('gil', 'senha-123')).status, 200);
  r = await gil.pedir('POST', '/api/duas-etapas/iniciar', { senha: 'senha-123' });
  const autGil = autenticador(r.data.chave);
  r = await gil.pedir('POST', '/api/duas-etapas/ativar', { codigo: await autGil.codigo() });
  assert.equal(r.status, 200);
  const reservaGil = r.data.reserva;

  await t.test('R3: 5 erros matam a etapa; 10 erros em 15 min bloqueiam o autenticador (no banco); reserva continua valendo', async () => {
    const c = cliente();
    await c.entrar('gil', 'senha-123');
    for (let i = 0; i < 5; i++) assert.equal((await c.pedir('POST', '/api/etapa/confirmar', { codigo: autGil.errado() })).status, 400);
    r = await c.pedir('POST', '/api/etapa/confirmar', { codigo: await autGil.codigo() });
    assert.match(r.data.erro, /Entre de novo com a sua senha/, 'a etapa morreu no 5º erro');
    assert.deepEqual((await c.pedir('GET', '/api/etapa')).data, { etapa: null });
    await c.entrar('gil', 'senha-123');
    for (let i = 0; i < 5; i++) await c.pedir('POST', '/api/etapa/confirmar', { codigo: autGil.errado() });
    const n = (await pool.query(`SELECT count(*)::int n FROM "${SCHEMA}".tentativas_2fa WHERE usuario_id=$1`, [ids.gil])).rows[0].n;
    assert.equal(n, 10, 'os erros ficam gravados mesmo com o pedido recusado');
    await c.entrar('gil', 'senha-123');
    r = await c.pedir('POST', '/api/etapa/confirmar', { codigo: await autGil.codigo() });
    assert.equal(r.status, 429);
    assert.match(r.data.erro, /código de reserva/);
    r = await c.pedir('POST', '/api/etapa/confirmar', { codigo: reservaGil[0] });
    assert.equal(r.status, 200, 'reserva entra mesmo com o autenticador bloqueado');
  });

  let gilProv;
  await t.test('R6: senha provisória passa pelo código; a troca de senha mantém a segunda etapa', async () => {
    assert.equal((await master.pedir('PUT', `/api/usuarios/${ids.gil}`, { redefinir: true })).status, 200);
    gilProv = cliente();
    r = await gilProv.entrar('gil', '123mudar');
    assert.deepEqual(r.data, { ok: true, etapa: 'codigo' });
    r = await gilProv.pedir('POST', '/api/etapa/confirmar', { codigo: reservaGil[1] });
    assert.deepEqual(r.data, { ok: true, trocar_senha: true });
    r = await gilProv.pedir('GET', '/api/estado');
    assert.equal(r.status, 403); assert.equal(r.data.trocar_senha, true);
    assert.equal((await gilProv.pedir('PUT', '/api/me/senha', { nova: 'nova-senha-gil', confirmar: 'nova-senha-gil' })).status, 200);
    assert.equal((await gilProv.pedir('GET', '/api/estado')).status, 200, 'cookie novo com a marca');
  });

  await t.test('R7: trocar de celular pede senha e código; o antigo vale até o novo ser confirmado', async () => {
    assert.equal((await master.pedir('POST', '/api/duas-etapas/iniciar', { senha: SENHA_MASTER })).status, 400, 'sem o código atual');
    r = await master.pedir('POST', '/api/duas-etapas/iniciar', { senha: SENHA_MASTER, codigo: reservaMaster[1] });
    assert.equal(r.status, 200);
    const novoAut = autenticador(r.data.chave);
    const c = cliente();
    await c.entrar('eric', SENHA_MASTER);
    assert.equal((await c.pedir('POST', '/api/etapa/confirmar', { codigo: await autMaster.codigo() })).status, 200, 'antigo ainda vale');
    r = await master.pedir('POST', '/api/duas-etapas/ativar', { codigo: await novoAut.codigo() });
    assert.equal(r.status, 200);
    assert.notDeepEqual(r.data.reserva, reservaMaster, 'reservas novas');
    const c2 = cliente();
    await c2.entrar('eric', SENHA_MASTER);
    assert.equal((await c2.pedir('POST', '/api/etapa/confirmar', { codigo: reservaMaster[2] })).status, 400, 'reserva antiga caiu');
    assert.equal((await c2.pedir('POST', '/api/etapa/confirmar', { codigo: await autMaster.codigo() })).status, 400, 'celular antigo caiu');
    assert.equal((await c2.pedir('POST', '/api/etapa/confirmar', { codigo: await novoAut.codigo() })).status, 200);
    autMaster = novoAut; reservaMaster = r.data.reserva;
  });

  await t.test('R8: ninguém zera as próprias; o Master zera outro admin e derruba as sessões dele', async () => {
    assert.equal((await master.pedir('PUT', `/api/usuarios/${ids.eric}`, { zerar_duas_etapas: true })).status, 403);
    assert.equal((await master.pedir('PUT', `/api/usuarios/${ids.fabi}`, { zerar_duas_etapas: true })).status, 400);
    assert.equal((await gilProv.pedir('PUT', `/api/usuarios/${ids.eric}`, { zerar_duas_etapas: true })).status, 403, 'gestor não zera ninguém');
    assert.equal((await master.pedir('GET', '/api/usuarios')).data.find((u) => u.id === ids.gil).duas_etapas, true);
    assert.equal((await master.pedir('PUT', `/api/usuarios/${ids.gil}`, { zerar_duas_etapas: true })).status, 200);
    assert.equal((await gilProv.pedir('GET', '/api/estado')).status, 401);
    const c = cliente();
    assert.deepEqual((await c.entrar('gil', 'nova-senha-gil')).data, { ok: true, trocar_senha: false }, 'opcional e sem cadastro: entra só com a senha');
  });

  // sessões abertas em "opcional" para conferir a troca de modo
  const gilAntes = cliente(); await gilAntes.entrar('gil', 'nova-senha-gil');
  const pedro = cliente(); await pedro.entrar('pedro', 'senha-123');
  assert.equal((await pedro.pedir('GET', '/api/estado')).status, 200);
  await srv.parar();

  // ---------- obrigatoria ----------
  srv = await novo('obrigatoria');

  await t.test('R1: ligar "obrigatoria" derruba a sessão antiga do admin; funcionário segue igual', async () => {
    assert.equal((await gilAntes.pedir('GET', '/api/estado')).status, 401);
    assert.equal((await fabi.pedir('GET', '/api/estado')).status, 200);
  });

  await t.test('obrigatoria: admin sem cadastro cadastra logo depois da senha; recarregar mostra o mesmo QR', async () => {
    const c = cliente();
    r = await c.entrar('gil', 'nova-senha-gil');
    assert.deepEqual(r.data, { ok: true, etapa: 'cadastrar' });
    assert.ok(!c.jar.has('escala_sessao'));
    assert.deepEqual((await c.pedir('GET', '/api/etapa')).data, { etapa: 'cadastrar' });
    assert.equal((await c.pedir('POST', '/api/etapa/confirmar', { codigo: '123456' })).status, 400, 'etapa de cadastro não confirma código');
    const a = await c.pedir('POST', '/api/duas-etapas/iniciar', {});
    const b = await c.pedir('POST', '/api/duas-etapas/iniciar', {});
    assert.equal(a.data.chave, b.data.chave, 'mesma etapa, mesmo QR');
    const aut = autenticador(a.data.chave);
    // outro login abre outra etapa: o QR da primeira não serve nela
    const d = cliente();
    await d.entrar('gil', 'nova-senha-gil');
    assert.equal((await d.pedir('POST', '/api/duas-etapas/ativar', { codigo: await aut.codigo() })).status, 400);
    r = await c.pedir('POST', '/api/duas-etapas/ativar', { codigo: await aut.codigo() });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.reserva.length, 8);
    assert.equal(r.data.trocar_senha, false);
    assert.equal((await c.pedir('GET', '/api/estado')).status, 200);
    assert.match((await d.pedir('POST', '/api/duas-etapas/iniciar', {})).data.erro || '', /Entre de novo|sessão|Entre/, 'a outra etapa morreu com o cadastro');
  });

  await t.test('obrigatoria: sessão do master nascida com a segunda etapa continua; promoção derruba a sessão sem ela; app antigo recebe aviso', async () => {
    assert.equal((await master.pedir('GET', '/api/estado')).status, 200);
    assert.equal((await master.pedir('PUT', `/api/usuarios/${ids.pedro}`, { papel: 'gestor' })).status, 200);
    assert.equal((await pedro.pedir('GET', '/api/estado')).status, 401);
    assert.match((await cliente().entrar('pedro', 'senha-123', false)).data.erro, /Feche e abra o app/);
    assert.equal((await cliente().entrar('fabi', 'senha-123', false)).status, 200, 'funcionário com app antigo entra normal');
  });
  await srv.parar();

  // ---------- desligada ----------
  srv = await novo('desligada');
  await t.test('desligada: ninguém é cobrado; cadastrar outro celular pede só a senha (saída de quem perdeu tudo)', async () => {
    const c = cliente();
    assert.deepEqual((await c.entrar('eric', SENHA_MASTER)).data, { ok: true, trocar_senha: false });
    assert.equal((await c.pedir('GET', '/api/estado')).status, 200);
    r = await c.pedir('POST', '/api/duas-etapas/iniciar', { senha: SENHA_MASTER });
    assert.equal(r.status, 200);
    const aut = autenticador(r.data.chave);
    assert.equal((await c.pedir('POST', '/api/duas-etapas/ativar', { codigo: await aut.codigo() })).status, 200);
  });

  await t.test('R5: segredo e códigos nunca no log', async () => {
    const todo = servidores.map((s) => s.log).join('\n');
    assert.ok(!reservaMaster.some((x) => todo.includes(x) || todo.includes(x.replace('-', ''))));
    assert.ok(!todo.includes(deB32Texto(autMaster)));
    assert.match(todo, /Duas etapas ligadas: usuário \d+/);
  });
});
const deB32Texto = (aut) => D.base32(aut.segredo);
