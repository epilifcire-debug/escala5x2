'use strict';
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const Escala = require('./lib/escala');
const Senha = require('./lib/senha');
const Ponto = require('./lib/ponto');
const D2 = require('./lib/duasEtapas');
const { renderSVG } = require('uqr');
const pkg = require('./package.json');

const VERSAO = `v${pkg.version}`;
const { novosHorarios } = require('./lib/config');
const PORT = Number(process.env.PORT) || 80;
const PROD = process.env.NODE_ENV === 'production';
const JWT_SECRET = process.env.JWT_SECRET || '';
const COOKIE = 'escala_sessao';
const PUB = path.join(__dirname, 'public');

if (!process.env.DATABASE_URL) { console.error('Falta DATABASE_URL.'); process.exit(1); }
if (JWT_SECRET.length < 32) { console.error('JWT_SECRET precisa ter pelo menos 32 caracteres.'); process.exit(1); }
// Duas etapas para gestão e Admin Master: opcional (padrão), obrigatoria ou desligada (saída de emergência).
const DUAS_ETAPAS = D2.lerModo(process.env.DUAS_ETAPAS);
if (!DUAS_ETAPAS) { console.error('DUAS_ETAPAS aceita só: opcional, obrigatoria ou desligada.'); process.exit(1); }
const COOKIE_ETAPA = 'escala_etapa';

// SSL: aceita ?ssl=true ou ?sslmode=require na URL (ou DATABASE_SSL=true) sem exigir certificado verificado.
function conexao(url) {
  let u;
  try { u = new URL(url); } catch { return { connectionString: url, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false }; }
  const pedeSsl = ['true', 'require', 'verify-ca', 'verify-full', 'prefer'].includes(String(u.searchParams.get('ssl') || u.searchParams.get('sslmode') || '').toLowerCase()) || process.env.DATABASE_SSL === 'true';
  ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey'].forEach((k) => u.searchParams.delete(k));
  return { connectionString: u.toString(), ssl: pedeSsl ? { rejectUnauthorized: false } : false };
}
// As tabelas ficam num schema próprio, para dividir o mesmo banco com outros apps sem misturar.
const SCHEMA = (process.env.DB_SCHEMA || 'escala5x2').replace(/[^a-z0-9_]/gi, '');
const pool = new Pool({ ...conexao(process.env.DATABASE_URL), max: 5, options: `-c search_path=${SCHEMA},public` });
const q = (sql, params) => pool.query(sql, params);
// O servidor roda em UTC; "hoje" da escala é sempre a data de Aracaju (senão, depois das 21h o dia já conta como passado).
// v0.10.0: fuso America/Maceio (Sergipe), UTC-3 o ano todo, sem horário de verão.
const hojeBR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Maceio', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/* ---------- banco: esquema e Admin Master ---------- */
async function prepararBanco() {
  await q(`CREATE SCHEMA IF NOT EXISTS "${SCHEMA}"`);
  await q(fs.readFileSync(path.join(__dirname, 'db', 'schema.sql'), 'utf8'));
  // Primeiro mês das folgas por mês: o mês em que esta versão subiu. Esse mês fica com a folga fixa de cada um
  // (não gira um mês que já começou); o revezamento começa no mês seguinte.
  await q(`UPDATE config SET valor = jsonb_set(valor, '{folgas_inicio}', to_jsonb($1::text))
    WHERE chave='escala' AND NOT (valor ? 'folgas_inicio')`, [hojeBR().slice(0, 7)]);
  await marcarMes();
  const { MASTER_LOGIN, MASTER_SENHA, MASTER_EMAIL, MASTER_NOME } = process.env;
  const { rows } = await q("SELECT 1 FROM usuarios WHERE papel='master' AND ativo LIMIT 1");
  if (!rows.length && MASTER_LOGIN && MASTER_SENHA) {
    await q(
      `INSERT INTO usuarios (nome, login, email, senha_hash, papel) VALUES ($1,$2,$3,$4,'master')
       ON CONFLICT ((lower(login))) DO UPDATE SET papel='master', ativo=TRUE`,
      [MASTER_NOME || 'Administrador Master', MASTER_LOGIN.trim(), (MASTER_EMAIL || '').trim() || null, await bcrypt.hash(MASTER_SENHA, 10)]
    );
    console.log(`Admin Master "${MASTER_LOGIN}" criado.`);
  }
}

/* ---------- app ---------- */
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));
app.use((err, req, res, next) => (err && err.type === 'entity.parse.failed' ? res.status(400).json({ erro: 'Dados inválidos.' }) : next(err)));
app.use(cookieParser());
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  res.set('X-Frame-Options', 'DENY');
  next();
});

const lerPagina = (nome) => fs.readFileSync(path.join(PUB, nome), 'utf8').replaceAll('{{VERSAO}}', VERSAO);
const pagina = (res, nome, status = 200) => res.status(status).type('html').set('Cache-Control', 'no-cache').send(lerPagina(nome));

app.get('/health', async (req, res) => {
  try { await q('SELECT 1'); res.json({ ok: true, versao: VERSAO }); }
  catch { res.status(503).json({ ok: false, versao: VERSAO }); }
});
app.get('/api/versao', (req, res) => res.json({ versao: VERSAO }));

app.get('/', (req, res) => pagina(res, 'index.html'));
app.get(['/index.html', '/offline.html', '/404.html'], (req, res) => pagina(res, req.path.slice(1)));
app.get('/erro.html', (req, res) => res.type('html').set('Cache-Control', 'no-cache').send(lerPagina('erro.html').replaceAll('{{REF}}', '—')));
app.get('/sw.js', (req, res) => {
  res.type('application/javascript').set('Cache-Control', 'no-cache').set('Service-Worker-Allowed', '/');
  res.send(fs.readFileSync(path.join(PUB, 'sw.js'), 'utf8').replaceAll('{{VERSAO}}', VERSAO));
});
app.get('/escala.js', (req, res) => res.type('application/javascript').set('Cache-Control', 'no-cache').sendFile(path.join(__dirname, 'lib', 'escala.js')));
app.get('/folha.js', (req, res) => res.type('application/javascript').set('Cache-Control', 'no-cache').sendFile(path.join(__dirname, 'lib', 'folha.js')));
app.get('/ponto.js', (req, res) => res.type('application/javascript').set('Cache-Control', 'no-cache').sendFile(path.join(__dirname, 'lib', 'ponto.js')));
app.use(express.static(PUB, { index: false, setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));

/* ---------- parâmetros de rota ---------- */
// id numérico e data AAAA-MM-DD; o que vier fora disso para aqui com 404, sem chegar no banco.
app.param('id', (req, res, next, v) => (/^\d{1,9}$/.test(v) ? next() : res.status(404).json({ erro: 'Não encontrado.' })));
app.param('data', (req, res, next, v) => (Escala.isIso(v) ? next() : res.status(404).json({ erro: 'Data inválida.' })));
app.param('mes', (req, res, next, v) => (Escala.isMes(v) ? next() : res.status(404).json({ erro: 'Mês inválido.' })));

/* ---------- sessão ---------- */
// de: a sessão nasceu com a segunda etapa (duas etapas). Vai assinada dentro do JWT, não dá para forjar.
function abrirSessao(res, u, de = false) {
  const token = jwt.sign({ uid: u.id, v: u.sessao_v || 0, ...(de ? { de: 1 } : {}) }, JWT_SECRET, { expiresIn: '30d' });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge: 30 * 864e5, path: '/' });
}
// Colunas { cadastrado } de uma consulta com usuarios u.
const CADASTRADO = 'EXISTS (SELECT 1 FROM duas_etapas d WHERE d.usuario_id = u.id AND d.ativo_em IS NOT NULL) AS cadastrado';
// Admin cobrado: gestão ou master que já cadastrou, ou qualquer um deles com a exigência ligada.
const cobrado = (u) => (u.papel === 'gestor' || u.papel === 'master') && DUAS_ETAPAS !== 'desligada' && (u.cadastrado || DUAS_ETAPAS === 'obrigatoria');
async function usuarioDaSessao(req) {
  const t = req.cookies[COOKIE];
  if (!t) return null;
  try {
    const { uid, v, de } = jwt.verify(t, JWT_SECRET);
    const { rows } = await q(`SELECT u.id, u.nome, u.login, u.email, u.papel, u.funcionario_id, u.sessao_v, u.trocar_senha, ${CADASTRADO} FROM usuarios u
      LEFT JOIN funcionarios f ON f.id = u.funcionario_id
      WHERE u.id=$1 AND u.ativo AND (u.papel <> 'funcionario' OR f.ativo IS NOT FALSE)`, [uid]);
    const u = rows[0];
    if (!u || (v || 0) !== u.sessao_v) return null;
    // Toda rota passa por aqui: admin cobrado sem a segunda etapa não tem sessão (ligar "obrigatoria" derruba as antigas).
    if (cobrado(u) && de !== 1) return null;
    u.de = de === 1;
    delete u.sessao_v;
    return u;
  } catch { return null; }
}
const exigir = (...papeis) => async (req, res, next) => {
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ erro: 'Entre de novo para continuar.' });
    // Senha provisória: até trocar, só a troca de senha passa (vale para qualquer papel).
    if (u.trocar_senha && !Senha.liberadaNaTroca(req.method, req.path)) return res.status(403).json({ erro: 'Crie sua nova senha para continuar.', trocar_senha: true });
    if (papeis.length && !papeis.includes(u.papel)) return res.status(403).json({ erro: 'Você não tem acesso a isso.' });
    req.u = u; next();
  } catch (e) { next(e); }
};
const gestao = exigir('gestor', 'master');
const ehGestao = (u) => u.papel === 'gestor' || u.papel === 'master';

// Limite simples de tentativas de login por IP
const tentativas = new Map();
function bloqueado(ip) {
  const t = tentativas.get(ip);
  return t && t.n >= 8 && Date.now() < t.ate;
}
function falhou(ip) {
  const t = tentativas.get(ip) || { n: 0, ate: 0 };
  t.n += 1; t.ate = Date.now() + 10 * 60e3; tentativas.set(ip, t);
}
setInterval(() => { const agora = Date.now(); for (const [ip, t] of tentativas) if (t.ate < agora) tentativas.delete(ip); }, 10 * 60e3).unref();
const HASH_FALSO = bcrypt.hashSync('senha-que-nao-existe', 10);

app.post('/api/login', async (req, res, next) => {
  try {
    const ip = req.ip;
    if (bloqueado(ip)) return res.status(429).json({ erro: 'Muitas tentativas. Espere alguns minutos e tente de novo.' });
    const login = String(req.body.login || '').trim();
    const senha = String(req.body.senha || '');
    if (!login || !senha) return res.status(400).json({ erro: 'Informe usuário ou e-mail e a senha.' });
    const { rows } = await q(`SELECT u.* FROM usuarios u LEFT JOIN funcionarios f ON f.id = u.funcionario_id
      WHERE u.ativo AND (u.papel <> 'funcionario' OR f.ativo IS NOT FALSE) AND (lower(u.login)=lower($1) OR lower(u.email)=lower($1))
      ORDER BY (lower(u.login)=lower($1)) DESC LIMIT 1`, [login]);
    const u = rows[0];
    const confere = await bcrypt.compare(senha, u ? u.senha_hash : HASH_FALSO);
    if (!u || !confere) { falhou(ip); return res.status(401).json({ erro: 'Usuário ou senha não conferem.' }); }
    tentativas.delete(ip);
    const st = (await q(`SELECT ${CADASTRADO} FROM usuarios u WHERE u.id=$1`, [u.id])).rows[0];
    if (cobrado({ ...u, ...st })) {
      // Senha certa de admin cobrado não abre sessão: abre a etapa do código (ou do cadastro).
      if (req.body.etapas !== true) return res.status(400).json({ erro: 'Feche e abra o app para atualizar antes de entrar.' }); // app antigo, sem a tela do código
      const etapa = st.cadastrado ? 'codigo' : 'cadastrar';
      await novaEtapa(res, u, etapa);
      return res.json({ ok: true, etapa });
    }
    abrirSessao(res, u);
    res.json({ ok: true, trocar_senha: !!u.trocar_senha });
  } catch (e) { next(e); }
});
app.post('/api/logout', (req, res) => { res.clearCookie(COOKIE, { path: '/' }); res.clearCookie(COOKIE_ETAPA, { path: '/' }); res.json({ ok: true }); });

app.put('/api/me/senha', exigir(), async (req, res, next) => {
  try {
    const { atual, nova, confirmar } = req.body;
    // Troca da senha provisória: a pessoa acabou de entrar com ela, então não pede a atual, mas pede a confirmação.
    const provisoria = !!req.u.trocar_senha;
    const erro = Senha.validarNova(nova, confirmar, provisoria);
    if (erro) return res.status(400).json({ erro });
    if (!provisoria) {
      const { rows } = await q('SELECT senha_hash FROM usuarios WHERE id=$1', [req.u.id]);
      if (!(await bcrypt.compare(String(atual || ''), rows[0].senha_hash))) return res.status(400).json({ erro: 'A senha atual não confere.' });
    }
    // sessao_v+1 encerra as outras sessões; esta ganha um cookie novo.
    const r = await q('UPDATE usuarios SET senha_hash=$1, trocar_senha=FALSE, sessao_v=sessao_v+1 WHERE id=$2 RETURNING id, sessao_v', [await bcrypt.hash(String(nova), 10), req.u.id]);
    abrirSessao(res, r.rows[0], req.u.de); // a sessão nova mantém a segunda etapa: trocar a senha não derruba o admin
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- duas etapas (Google Authenticator) para gestão e Admin Master ----------
 * Ver docs/projetos/duas-etapas.md. Segredo e códigos nunca vão para o log. */
class ErroHttp extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const ENTRE_DE_NOVO = () => new ErroHttp(400, 'O tempo acabou. Entre de novo com a sua senha.');
const ERRADO = () => new ErroHttp(400, 'Código incorreto ou já usado. Espere o próximo código.');
const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const hashReserva = (uid, codigo) => crypto.createHmac('sha256', JWT_SECRET).update(`reserva:${uid}:${codigo}`).digest('base64url');
const cookieEtapa = (res, token, maxAge) => res.cookie(COOKIE_ETAPA, token, { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge, path: '/' });
// Rota que pode lançar ErroHttp: a mensagem vai para a tela com o status certo.
const rota = (fn) => async (req, res, next) => {
  try { await fn(req, res); } catch (e) { if (e instanceof ErroHttp) return res.status(e.status).json({ erro: e.message }); next(e); }
};
// Transação: confirma o que fn gravou, mesmo quando fn devolve "errou" (a contagem de erros fica no banco). Só desfaz se lançar.
async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await fn((sql, p) => client.query(sql, p));
    await client.query('COMMIT');
    return r;
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; }
  finally { client.release(); }
}
async function novaEtapa(res, u, tipo) {
  const token = crypto.randomBytes(32).toString('base64url');
  await q('DELETE FROM etapas_pendentes WHERE expira_em < now()');
  await q(`INSERT INTO etapas_pendentes (token_hash, usuario_id, sessao_v, tipo, expira_em) VALUES ($1,$2,$3,$4, now() + interval '10 minutes')`, [sha(token), u.id, u.sessao_v, tipo]);
  cookieEtapa(res, token, 10 * 60e3);
}
// Etapa aberta por este navegador depois da senha certa, travada até o fim da transação.
async function lerEtapa(cq, req, tipo) {
  const t = req.cookies[COOKIE_ETAPA];
  if (!t || t.length > 100) return null;
  return (await cq(`SELECT e.token_hash, u.id, u.login, u.sessao_v, u.trocar_senha FROM etapas_pendentes e JOIN usuarios u ON u.id = e.usuario_id
    WHERE e.token_hash=$1 AND e.tipo=$2 AND e.expira_em > now() AND e.tentativas < 5 AND e.sessao_v = u.sessao_v AND u.ativo
      AND u.papel IN ('gestor','master') FOR UPDATE OF e`, [sha(t), tipo])).rows[0] || null;
}
const errouEtapa = (cq, e) => cq('UPDATE etapas_pendentes SET tentativas = tentativas + 1 WHERE token_hash=$1', [e.token_hash]);
// Trava a pessoa (pedidos ao mesmo tempo não passam do limite nem usam o mesmo código) e devolve o cadastro dela.
async function travarCadastro(cq, uid) {
  await cq('SELECT pg_advisory_xact_lock(hashtext($1))', [`2fa:${uid}`]);
  return (await cq('SELECT segredo, segredo_novo, novo_de, ativo_em, ultimo_passo FROM duas_etapas WHERE usuario_id=$1', [uid])).rows[0] || null;
}
// Confere o código do autenticador e conta o erro no banco. Quem chama devolve sem lançar, para a contagem ficar gravada.
async function conferirAutenticador(cq, uid, cifrado, codigo, ultimo) {
  const n = (await cq(`SELECT count(*) FILTER (WHERE criado_em > now() - interval '15 minutes')::int AS curto, count(*)::int AS longo
    FROM tentativas_2fa WHERE usuario_id=$1 AND criado_em > now() - interval '24 hours'`, [uid])).rows[0];
  if (n.curto >= 10 || n.longo >= 30) throw new ErroHttp(429, 'Muitos códigos errados. Use um código de reserva ou tente mais tarde.');
  let segredo;
  try { segredo = D2.decifrar(cifrado, uid, JWT_SECRET); }
  catch { throw new ErroHttp(409, 'O cadastro do autenticador não abre mais porque a chave do servidor mudou. Peça para o Admin Master zerar as suas duas etapas.'); } // JWT_SECRET trocado
  const passo = D2.conferirTotp(segredo, codigo, Number(ultimo));
  if (passo === null) {
    await cq("DELETE FROM tentativas_2fa WHERE usuario_id=$1 AND criado_em < now() - interval '24 hours'", [uid]);
    await cq('INSERT INTO tentativas_2fa (usuario_id) VALUES ($1)', [uid]);
  }
  return passo;
}
const usarReserva = async (cq, uid, codigo) => (await cq('UPDATE codigos_reserva SET usado_em=now() WHERE usuario_id=$1 AND codigo_hash=$2 AND usado_em IS NULL',
  [uid, hashReserva(uid, D2.limparReserva(codigo))])).rowCount === 1;
async function usarAutenticador(cq, uid, codigo) {
  const d = await travarCadastro(cq, uid);
  if (!d || !d.ativo_em) return false;
  const passo = await conferirAutenticador(cq, uid, d.segredo, codigo, d.ultimo_passo);
  if (passo === null) return false;
  await cq('UPDATE duas_etapas SET ultimo_passo=$2 WHERE usuario_id=$1', [uid, passo]);
  return true;
}
// 6 números: autenticador. Qualquer outra coisa: código de reserva.
function segundaEtapa(cq, uid, codigo) {
  const v = D2.limparReserva(codigo);
  return /^\d{6}$/.test(v) ? usarAutenticador(cq, uid, v) : usarReserva(cq, uid, v);
}
async function gerarReserva(cq, uid) {
  const lista = Array.from({ length: 8 }, D2.novaReserva);
  await cq('DELETE FROM codigos_reserva WHERE usuario_id=$1', [uid]);
  await cq('INSERT INTO codigos_reserva (usuario_id, codigo_hash) SELECT $1, unnest($2::text[])', [uid, lista.map((x) => hashReserva(uid, x))]);
  return lista.map((x) => `${x.slice(0, 5)}-${x.slice(5)}`);
}
// Sessão de gestão ou master (para o cadastro pela Conta). A senha provisória para aqui, como no resto do app.
async function sessaoAdmin(req) {
  const u = await usuarioDaSessao(req);
  if (!u) throw new ErroHttp(401, 'Entre de novo para continuar.');
  if (u.trocar_senha) throw new ErroHttp(403, 'Crie sua nova senha para continuar.');
  if (!ehGestao(u)) throw new ErroHttp(403, 'Só a gestão e o Admin Master usam as duas etapas.');
  return u;
}

// Página recarregada entre a senha e o código: a tela volta para o passo certo.
app.get('/api/etapa', rota(async (req, res) => {
  const etapa = await tx(async (cq) => ((await lerEtapa(cq, req, 'codigo')) ? 'codigo' : (await lerEtapa(cq, req, 'cadastrar')) ? 'cadastrar' : null));
  res.set('Cache-Control', 'no-store').json({ etapa });
}));
app.post('/api/etapa/confirmar', rota(async (req, res) => {
  const codigo = String((req.body && req.body.codigo) || '').slice(0, 40);
  const r = await tx(async (cq) => {
    const e = await lerEtapa(cq, req, 'codigo');
    if (!e) throw ENTRE_DE_NOVO();
    if (!(await segundaEtapa(cq, e.id, codigo))) { await errouEtapa(cq, e); return null; }
    await cq('DELETE FROM etapas_pendentes WHERE token_hash=$1', [e.token_hash]);
    return e;
  });
  if (!r) throw ERRADO();
  abrirSessao(res, r, true);
  res.clearCookie(COOKIE_ETAPA, { path: '/' });
  res.json({ ok: true, trocar_senha: !!r.trocar_senha });
}));
// Começa o cadastro: logo depois da senha (etapa "cadastrar") ou pela Conta, com a senha e, se já houver, o código atual.
app.post('/api/duas-etapas/iniciar', rota(async (req, res) => {
  const b = req.body || {};
  const pendente = await tx((cq) => lerEtapa(cq, req, 'cadastrar'));
  const quem = pendente || await sessaoAdmin(req);
  if (!pendente) {
    if (bloqueado(req.ip)) throw new ErroHttp(429, 'Muitas tentativas. Espere alguns minutos e tente de novo.');
    const { rows } = await q('SELECT senha_hash FROM usuarios WHERE id=$1', [quem.id]);
    if (!(await bcrypt.compare(String(b.senha || ''), rows[0].senha_hash))) { falhou(req.ip); throw new ErroHttp(400, 'Senha incorreta.'); }
  }
  const de = pendente ? pendente.token_hash : null;
  const segredo = await tx(async (cq) => {
    const d = await travarCadastro(cq, quem.id);
    if (d && d.ativo_em) {
      if (pendente) throw ENTRE_DE_NOVO(); // cadastrou por outro aparelho enquanto isto estava aberto
      // desligada: saída de quem perdeu o celular e a reserva; a senha basta para cadastrar outro
      if (DUAS_ETAPAS !== 'desligada' && !(await segundaEtapa(cq, quem.id, String(b.codigo || '').slice(0, 40)))) return null;
    }
    // a página recarregou no meio (ida ao autenticador): mesma etapa, mesmo QR
    if (de && d && d.segredo_novo && d.novo_de === de) return D2.decifrar(d.segredo_novo, quem.id, JWT_SECRET);
    const novo = D2.novoSegredo();
    await cq(`INSERT INTO duas_etapas (usuario_id, segredo_novo, novo_de) VALUES ($1,$2,$3)
      ON CONFLICT (usuario_id) DO UPDATE SET segredo_novo=EXCLUDED.segredo_novo, novo_de=EXCLUDED.novo_de`, [quem.id, D2.cifrar(novo, quem.id, JWT_SECRET), de]);
    return novo;
  });
  if (!segredo) throw ERRADO();
  const endereco = D2.enderecoOtp(segredo, quem.login);
  res.set('Cache-Control', 'no-store').json({ endereco, chave: D2.base32(segredo), qr_svg: renderSVG(endereco, { border: 2 }) });
}));
app.post('/api/duas-etapas/ativar', rota(async (req, res) => {
  const codigo = D2.limparReserva(req.body && req.body.codigo);
  const r = await tx(async (cq) => {
    const pendente = await lerEtapa(cq, req, 'cadastrar');
    const quem = pendente || await sessaoAdmin(req);
    const d = await travarCadastro(cq, quem.id);
    if (!d || !d.segredo_novo || d.novo_de !== (pendente ? pendente.token_hash : null) || (pendente && d.ativo_em)) throw ENTRE_DE_NOVO();
    const passo = await conferirAutenticador(cq, quem.id, d.segredo_novo, codigo, 0);
    if (passo === null) { if (pendente) await errouEtapa(cq, pendente); return null; }
    await cq('UPDATE duas_etapas SET segredo=segredo_novo, segredo_novo=NULL, novo_de=NULL, ativo_em=now(), ultimo_passo=$2 WHERE usuario_id=$1', [quem.id, passo]);
    // sessao_v+1 derruba as outras sessões e etapas; esta ganha um cookie novo, já com a segunda etapa.
    const u = (await cq('UPDATE usuarios SET sessao_v=sessao_v+1 WHERE id=$1 RETURNING id, sessao_v, trocar_senha', [quem.id])).rows[0];
    await cq('DELETE FROM etapas_pendentes WHERE usuario_id=$1', [quem.id]);
    return { u, reserva: await gerarReserva(cq, quem.id) };
  });
  if (!r) throw ERRADO();
  console.log(`Duas etapas ligadas: usuário ${r.u.id}.`);
  abrirSessao(res, r.u, true);
  res.clearCookie(COOKIE_ETAPA, { path: '/' });
  res.set('Cache-Control', 'no-store').json({ ok: true, reserva: r.reserva, trocar_senha: !!r.u.trocar_senha });
}));
app.get('/api/duas-etapas', rota(async (req, res) => {
  const u = await sessaoAdmin(req);
  const n = (await q('SELECT count(*)::int AS n FROM codigos_reserva WHERE usuario_id=$1 AND usado_em IS NULL', [u.id])).rows[0].n;
  res.json({ ativo: !!u.cadastrado, reserva: u.cadastrado ? n : 0, modo: DUAS_ETAPAS });
}));

/* ---------- estado da escala ---------- */
// qq: pool (padrão) ou o client de uma transação, para ler com a trava já tomada.
const CARREGAR_SQL = [
  "SELECT valor FROM config WHERE chave='escala'",
  'SELECT id, nome, turma, folga_fixa, ativo FROM funcionarios ORDER BY turma, nome',
  "SELECT to_char(data,'YYYY-MM-DD') AS data, nome, tipo, fechado FROM feriados ORDER BY data",
  "SELECT to_char(data,'YYYY-MM-DD') AS data, nome FROM vesperas ORDER BY data",
  "SELECT funcionario_id, to_char(data,'YYYY-MM-DD') AS data, status, ini, fim FROM ajustes",
  "SELECT funcionario_id, to_char(data,'YYYY-MM-DD') AS data, vai FROM feriado_escolhas",
  'SELECT mes, funcionario_id, dia, origem FROM folgas_mes ORDER BY mes, dia',
  "SELECT id, funcionario_id, to_char(inicio,'YYYY-MM-DD') AS inicio, to_char(fim,'YYYY-MM-DD') AS fim, cobrir, obs, intermediario_id, inter_ini, inter_fim FROM ferias ORDER BY inicio, id"
];
async function carregar(qq = q) {
  // Com o pool, as leituras vão juntas. Dentro de uma transação (um client só), uma de cada vez:
  // o pg avisa que várias ao mesmo tempo no mesmo client deixam de funcionar na próxima versão.
  let r;
  if (qq === q) r = await Promise.all(CARREGAR_SQL.map((s) => qq(s)));
  else { r = []; for (const s of CARREGAR_SQL) r.push(await qq(s)); }
  const [cfg, funcs, fer, vesp, aj, esc, folgas, ferias] = r;
  return {
    config: (cfg.rows[0] && cfg.rows[0].valor) || Escala.CONFIG_PADRAO,
    funcionarios: funcs.rows, feriados: fer.rows, vesperas: vesp.rows, ajustes: aj.rows, escolhas: esc.rows, folgas: folgas.rows, ferias: ferias.rows
  };
}
/* ---------- folgas do mês ---------- */
const mesAtualBR = () => hojeBR().slice(0, 7);
const MESES_A_FRENTE = 3;                     // dá para escolher a folga dos próximos 3 meses
const sairDaEscalaLibera = (cq, mes, ids) => cq('DELETE FROM folgas_mes WHERE mes=$1 AND NOT (funcionario_id = ANY($2::int[]))', [mes, ids]);
async function comTravaFolgas(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('folgas'))");
    const cq = (sql, p) => client.query(sql, p);
    const r = await fn(cq);
    await client.query(r && r.erro ? 'ROLLBACK' : 'COMMIT');
    return r;
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; }
  finally { client.release(); }
}
// No último dia do mês, o sistema grava as folgas do mês seguinte de quem ainda não escolheu (pelo revezamento),
// para cada um saber com antecedência. O mês fica marcado e não muda mais se alguém entrar ou sair depois.
// Também confere o mês atual e o anterior (caso o app tenha ficado parado na virada).
const ultimoDiaBR = () => { const h = hojeBR(); return Escala.mesDe(Escala.addD(Escala.fromIso(h), 1)) !== h.slice(0, 7); };
const mesesParaMarcar = () => { const a = mesAtualBR(); return [Escala.mesMais(a, -1), a, ...(ultimoDiaBR() ? [Escala.mesMais(a, 1)] : [])]; };
function marcarMes() {
  return comTravaFolgas(async (cq) => {
    const e = Escala.criar(await carregar(cq));
    let gravou = 0;
    for (const m of mesesParaMarcar()) {
      if (!e.inicio || m < e.inicio || !e.funcs.length || e.completo(m) || e.mesSorteado(m)) continue;
      await sairDaEscalaLibera(cq, m, e.funcs.map((f) => f.id));
      const dias = e.folgasDoMes(m), g = e.gravadas.get(m) || new Map();
      for (const f of e.funcs) {
        const dia = dias.get(String(f.id));
        if (g.has(String(f.id)) || !dia) continue;
        const r = await cq("INSERT INTO folgas_mes (mes, funcionario_id, dia, origem) VALUES ($1,$2,$3,'revezamento') ON CONFLICT DO NOTHING", [m, f.id, dia]);
        gravou += r.rowCount;
      }
    }
    return { gravou };
  });
}
setInterval(() => marcarMes().catch((e) => console.error('Folgas do mês:', e.message)), 60 * 60e3).unref();

const TROCA_SQL = `SELECT id, tipo, de_id, para_id, to_char(dia_folga,'YYYY-MM-DD') AS dia_folga, to_char(dia_cobre,'YYYY-MM-DD') AS dia_cobre,
  to_char(dia,'YYYY-MM-DD') AS dia, ini, fim, obs, etapa, recusada_por, criada_em FROM trocas`;

app.get('/api/estado', exigir(), async (req, res, next) => {
  try {
    let est = await carregar();
    const e = Escala.criar(est);
    // Último dia do mês, virada ou alguém novo na escala: marca as folgas antes de mostrar.
    if (e.inicio && e.funcs.length && mesesParaMarcar().some((m) => m >= e.inicio && !e.completo(m) && !e.mesSorteado(m))) { await marcarMes(); est = await carregar(); }
    const u = req.u;
    const trocas = ehGestao(u)
      ? (await q(`${TROCA_SQL} WHERE etapa IN ('colega','gestor') OR atualizada_em > now() - interval '60 days' ORDER BY criada_em DESC LIMIT 200`)).rows
      : (await q(`${TROCA_SQL} WHERE (de_id=$1 OR para_id=$1) AND (etapa IN ('colega','gestor') OR atualizada_em > now() - interval '60 days') ORDER BY criada_em DESC LIMIT 100`, [u.funcionario_id || 0])).rows;
    if (!ehGestao(u)) est.funcionarios = est.funcionarios.filter((f) => f.ativo);
    // Logins de funcionário que ainda não estão em nenhuma turma: aparecem nos cards da Equipe para a gestão marcar.
    const contas = ehGestao(u) ? (await q("SELECT id, nome FROM usuarios WHERE papel='funcionario' AND ativo AND funcionario_id IS NULL ORDER BY nome")).rows : [];
    res.json({ versao: VERSAO, me: u, ...est, trocas, contas });
  } catch (e) { next(e); }
});

/* ---------- integração: folgas do mês para o bot de WhatsApp ----------
 * Só leitura, protegida por um token próprio (INTEGRACAO_TOKEN, mínimo 32 caracteres). Sem o token configurado, a rota não existe. */
const INTEGRACAO_TOKEN = process.env.INTEGRACAO_TOKEN || '';
const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest();
app.get('/api/integracao/folgas', async (req, res, next) => {
  try {
    if (INTEGRACAO_TOKEN.length < 32) return res.status(404).json({ erro: 'Não encontrado.' });
    const enviado = String(req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!crypto.timingSafeEqual(hashToken(enviado), hashToken(INTEGRACAO_TOKEN))) return res.status(401).json({ erro: 'Token inválido.' });
    const mes = String(req.query.mes || '');
    if (!Escala.isMes(mes)) return res.status(400).json({ erro: 'Mês inválido.' });
    let e = Escala.criar(await carregar());
    // Mês do revezamento antigo ainda sem marcar: marca antes, como a tela faz.
    if (e.inicio && e.funcs.length && mesesParaMarcar().some((m) => m >= e.inicio && !e.completo(m) && !e.mesSorteado(m))) { await marcarMes(); e = Escala.criar(await carregar()); }
    res.set('Cache-Control', 'no-store').json({ versao: VERSAO, ...Escala.resumoMes(e, mes) });
  } catch (err) { next(err); }
});

/* ---------- feriados ---------- */
app.post('/api/escolhas', exigir('funcionario'), async (req, res, next) => {
  const { data, vai } = req.body;
  const fid = req.u.funcionario_id;
  if (!fid) return res.status(400).json({ erro: 'Seu login não está ligado a um funcionário.' });
  if (!Escala.isIso(data) || typeof vai !== 'boolean') return res.status(400).json({ erro: 'Dados inválidos.' });
  if (data < hojeBR()) return res.status(400).json({ erro: 'Esse feriado já passou.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Uma pessoa por vez na lista da mesma data, para não passar das vagas.
    // E uma escolha por vez da mesma pessoa, para a regra de uma véspera só valer mesmo com dois cliques juntos.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('escolha-func:' || $1))", [String(fid)]);
    await client.query("SELECT pg_advisory_xact_lock(hashtext('escolha:' || $1))", [data]);
    const e = Escala.criar(await carregar());
    let erro = null;
    if (!e.especial(data)) erro = 'Essa data não é feriado nem véspera.';
    else if (e.fechado(data)) erro = 'Nesse feriado a empresa fecha, ninguém trabalha.';
    else if (e.feriasEm(fid, data)) erro = 'Nesse dia você está de férias.';
    else if (e.semFeriado(fid, data) !== 'T') erro = 'Nesse feriado você já está de folga.';
    else if (vai && e.outraVespera(fid, data)) erro = `Você já colocou o nome na véspera de ${e.outraVespera(fid, data).slice(8, 10)}/12. Cada pessoa trabalha em só uma das vésperas.`;
    else if (vai && e.nomesFeriado(data).filter((f) => String(f.id) !== String(fid)).length >= e.vagas()) erro = 'As vagas desse feriado já foram preenchidas.';
    if (erro) { await client.query('ROLLBACK'); return res.status(erro.startsWith('As vagas') || erro.startsWith('Você já colocou') ? 409 : 400).json({ erro }); }
    if (vai) await client.query(`INSERT INTO feriado_escolhas (funcionario_id, data, vai) VALUES ($1,$2,TRUE)
      ON CONFLICT (funcionario_id, data) DO UPDATE SET vai=TRUE, atualizado_em=now()`, [fid, data]);
    else await client.query('DELETE FROM feriado_escolhas WHERE funcionario_id=$1 AND data=$2', [fid, data]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); next(err); }
  finally { client.release(); }
});
app.post('/api/feriados', gestao, async (req, res, next) => {
  try {
    const { data, nome, tipo } = req.body;
    const fechado = req.body.fechado === undefined ? Escala.categoria({ tipo }) === 'nacional'
      : req.body.fechado === true || req.body.fechado === 'on' || req.body.fechado === '1';
    if (!Escala.isIso(data) || !String(nome || '').trim()) return res.status(400).json({ erro: 'Informe a data e o nome do feriado.' });
    await q(`INSERT INTO feriados (data, nome, tipo, fechado) VALUES ($1,$2,$3,$4)
      ON CONFLICT (data) DO UPDATE SET nome=EXCLUDED.nome, tipo=EXCLUDED.tipo, fechado=EXCLUDED.fechado`,
      [data, String(nome).trim().slice(0, 80), String(tipo || 'nacional').trim().slice(0, 40), fechado]);
    if (fechado) await q('DELETE FROM feriado_escolhas WHERE data=$1', [data]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
app.put('/api/feriados/:data/fechado', gestao, async (req, res, next) => {
  try {
    const fechado = req.body.fechado === true;
    const r = await q('UPDATE feriados SET fechado=$1 WHERE data=$2', [fechado, req.params.data]);
    if (!r.rowCount) return res.status(404).json({ erro: 'Feriado não encontrado.' });
    if (fechado) await q('DELETE FROM feriado_escolhas WHERE data=$1', [req.params.data]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
app.delete('/api/feriados/:data', gestao, async (req, res, next) => {
  try {
    await q('DELETE FROM feriado_escolhas WHERE data=$1', [req.params.data]);
    await q('DELETE FROM feriados WHERE data=$1', [req.params.data]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
/* ---------- folgas do mês: candidatura e ajuste da gestão ---------- */
// Funcionário escolhe o dia de folga (1=segunda … 4=quinta) de um dos próximos meses; dia null tira o nome.
const FOLGA_SORTEADA = 'Nesse mês as folgas são sorteadas pelo sistema toda semana. Para mudar um dia, peça uma troca de folga.';
// Quando todos da escala têm o dia, o mês está completo e só a gestão muda.
app.post('/api/folgas', exigir('funcionario'), async (req, res, next) => {
  try {
    const fid = req.u.funcionario_id;
    const mes = String(req.body.mes || '');
    const dia = req.body.dia === null ? null : Number(req.body.dia);
    if (!fid) return res.status(400).json({ erro: 'Seu login não está ligado a um funcionário.' });
    const atual = mesAtualBR();
    if (!Escala.isMes(mes) || mes <= atual || mes > Escala.mesMais(atual, MESES_A_FRENTE)) return res.status(400).json({ erro: `Dá para escolher a folga dos próximos ${MESES_A_FRENTE} meses.` });
    if (dia !== null && !Escala.DIAS_FOLGA.includes(dia)) return res.status(400).json({ erro: 'Escolha um dia de segunda a quinta.' });
    const r = await comTravaFolgas(async (cq) => {
      const e = Escala.criar(await carregar(cq));
      if (!e.funcs.some((f) => String(f.id) === String(fid))) return { erro: 'Você não está na escala.', status: 400 };
      if (e.mesSorteado(mes)) return { erro: FOLGA_SORTEADA, status: 409 };
      if (e.completo(mes)) return { erro: 'Esse mês já está completo. Para mudar, fale com a gestão.', status: 409 };
      const g = e.gravadas.get(mes) || new Map();
      const dono = dia !== null && [...g].find(([id, x]) => x.dia === dia && id !== String(fid));
      if (dono) {
        const f = e.funcs.find((x) => String(x.id) === dono[0]);
        return { erro: `Esse dia já foi escolhido por ${String(f.nome).split(' ')[0]}.`, status: 409 };
      }
      await sairDaEscalaLibera(cq, mes, e.funcs.map((f) => f.id));
      if (dia === null) await cq('DELETE FROM folgas_mes WHERE mes=$1 AND funcionario_id=$2', [mes, fid]);
      else await cq(`INSERT INTO folgas_mes (mes, funcionario_id, dia, origem) VALUES ($1,$2,$3,'escolha')
        ON CONFLICT (mes, funcionario_id) DO UPDATE SET dia=EXCLUDED.dia, origem='escolha', atualizado_em=now()`, [mes, fid, dia]);
      return { ok: true };
    });
    if (r.erro) return res.status(r.status).json({ erro: r.erro });
    res.json({ ok: true, completo: Escala.criar(await carregar()).completo(mes) });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ erro: 'Esse dia acabou de ser escolhido por outra pessoa. Atualize e escolha outro.' });
    next(e);
  }
});
// Gestão muda o dia de alguém no mês atual ou num dos próximos. Se o dia já for de outra pessoa, as duas trocam.
// dia null (só em mês que ainda não começou) devolve a pessoa para a escolha ou para o revezamento.
app.put('/api/folgas/:mes/:id', gestao, async (req, res, next) => {
  try {
    const mes = req.params.mes, id = Number(req.params.id);
    const dia = req.body.dia === null ? null : Number(req.body.dia);
    const atual = mesAtualBR();
    if (!Escala.isMes(mes) || mes < atual || mes > Escala.mesMais(atual, MESES_A_FRENTE)) return res.status(400).json({ erro: `Dá para mudar o mês atual e os próximos ${MESES_A_FRENTE}.` });
    if (dia !== null && !Escala.DIAS_FOLGA.includes(dia)) return res.status(400).json({ erro: 'Escolha um dia de segunda a quinta.' });
    if (dia === null && mes === atual) return res.status(400).json({ erro: 'No mês atual cada pessoa precisa ter um dia de folga.' });
    const r = await comTravaFolgas(async (cq) => {
      const e = Escala.criar(await carregar(cq));
      if (!e.funcs.some((f) => f.id === id)) return { erro: 'Funcionário não está na escala.', status: 404 };
      if (e.mesSorteado(mes)) return { erro: FOLGA_SORTEADA, status: 409 };
      await sairDaEscalaLibera(cq, mes, e.funcs.map((f) => f.id));
      if (dia === null) { await cq('DELETE FROM folgas_mes WHERE mes=$1 AND funcionario_id=$2', [mes, id]); return { ok: true }; }
      const dias = e.folgasDoMes(mes), antigo = dias.get(String(id));
      const outro = e.funcs.find((f) => f.id !== id && dias.get(String(f.id)) === dia);
      await cq('DELETE FROM folgas_mes WHERE mes=$1 AND funcionario_id = ANY($2::int[])', [mes, [id, outro ? outro.id : id]]);
      await cq("INSERT INTO folgas_mes (mes, funcionario_id, dia, origem) VALUES ($1,$2,$3,'gestao')", [mes, id, dia]);
      if (outro && antigo) await cq("INSERT INTO folgas_mes (mes, funcionario_id, dia, origem) VALUES ($1,$2,$3,'gestao')", [mes, outro.id, antigo]);
      return { ok: true, trocou: outro ? outro.nome : null };
    });
    if (r.erro) return res.status(r.status).json({ erro: r.erro });
    res.json(r);
  } catch (e) { next(e); }
});
/* ---------- trocas ---------- */
app.post('/api/trocas', exigir('funcionario'), async (req, res, next) => {
  try {
    const fid = req.u.funcionario_id;
    if (!fid) return res.status(400).json({ erro: 'Seu login não está ligado a um funcionário.' });
    const b = req.body;
    const t = { tipo: b.tipo, de_id: fid, para_id: b.para_id || null, dia_folga: b.dia_folga || null, dia_cobre: b.dia_cobre || null, dia: b.dia || null, ini: b.ini || null, fim: b.fim || null };
    const hoje = hojeBR();
    for (const k of ['dia_folga', 'dia_cobre', 'dia']) if (t[k] && t[k] < hoje) return res.status(400).json({ erro: 'Escolha datas de hoje em diante.' });
    const erro = Escala.criar(await carregar()).validarTroca(t);
    if (erro) return res.status(400).json({ erro });
    const etapa = t.tipo === 'horario' ? 'gestor' : 'colega';
    const { rows } = await q(`INSERT INTO trocas (tipo, de_id, para_id, dia_folga, dia_cobre, dia, ini, fim, obs, etapa)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [t.tipo, fid, t.tipo === 'horario' ? null : t.para_id, t.dia_folga, t.dia_cobre, t.dia, t.ini, t.fim, String(b.obs || '').slice(0, 200) || null, etapa]);
    res.json({ ok: true, id: rows[0].id });
  } catch (e) { next(e); }
});
app.post('/api/trocas/:id/:acao', exigir(), async (req, res, next) => {
  if (!['aceitar', 'aprovar', 'recusar', 'cancelar'].includes(req.params.acao)) return res.status(404).json({ erro: 'Ação desconhecida.' });
  const client = await pool.connect();
  const sair = async (status, erro) => { await client.query('ROLLBACK'); return res.status(status).json({ erro }); };
  try {
    await client.query('BEGIN');
    // Uma decisão de troca por vez: dois cliques ao mesmo tempo não aprovam o mesmo pedido duas vezes.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('trocas'))");
    const t = (await client.query(`${TROCA_SQL} WHERE id=$1`, [req.params.id])).rows[0];
    if (!t) return sair(404, 'Pedido não encontrado.');
    const u = req.u, acao = req.params.acao;
    const souPara = u.funcionario_id && t.para_id === u.funcionario_id;
    const souDe = u.funcionario_id && t.de_id === u.funcionario_id;
    let nova, recusadaPor = null;
    if (acao === 'aceitar') { if (!souPara || t.etapa !== 'colega') return sair(403, 'Esse pedido não está esperando você.'); nova = 'gestor'; }
    else if (acao === 'aprovar') { if (!ehGestao(u) || t.etapa !== 'gestor') return sair(403, 'Esse pedido não está esperando aprovação.'); nova = 'ok'; }
    else if (acao === 'recusar') {
      if (!((souPara && t.etapa === 'colega') || (ehGestao(u) && ['colega', 'gestor'].includes(t.etapa)))) return sair(403, 'Você não pode recusar esse pedido.');
      nova = 'recusada'; recusadaPor = ehGestao(u) ? 'gestão' : 'colega';
    } else if (acao === 'cancelar') { if (!souDe || !['colega', 'gestor'].includes(t.etapa)) return sair(403, 'Esse pedido não pode mais ser cancelado.'); nova = 'cancelada'; }

    const datas = [t.dia_folga, t.dia_cobre, t.dia].filter(Boolean);
    if ((nova === 'gestor' || nova === 'ok') && datas.some((d) => d < hojeBR())) return sair(409, 'A data desse pedido já passou. Ele pode ser recusado.');
    if (nova === 'ok') {
      const e = Escala.criar(await carregar());
      const erro = e.validarTroca(t);
      if (erro) return sair(409, `A escala mudou e a troca não fecha mais: ${erro}`);
      for (const a of e.ajustesDaTroca(t)) {
        await client.query(`INSERT INTO ajustes (funcionario_id, data, status, ini, fim, troca_id) VALUES ($1,$2,$3,$4,$5,$6)
          ON CONFLICT (funcionario_id, data) DO UPDATE SET
            status = COALESCE(EXCLUDED.status, ajustes.status),
            ini = CASE WHEN EXCLUDED.ini IS NOT NULL THEN EXCLUDED.ini ELSE ajustes.ini END,
            fim = CASE WHEN EXCLUDED.fim IS NOT NULL THEN EXCLUDED.fim ELSE ajustes.fim END,
            troca_id = EXCLUDED.troca_id`,
        [a.funcionario_id, a.data, a.status || null, a.ini || null, a.fim || null, t.id]);
      }
    }
    await client.query('UPDATE trocas SET etapa=$1, recusada_por=$2, atualizada_em=now() WHERE id=$3', [nova, recusadaPor, t.id]);
    await client.query('COMMIT');
    res.json({ ok: true, etapa: nova });
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); next(e); }
  finally { client.release(); }
});

/* ---------- ponto digital (v0.10.0): controle interno ---------- */
// A hora de cada batida é sempre a do servidor, no fuso de Aracaju (America/Maceio). O funcionário só bate o próprio ponto, em ordem;
// a gestão vê a equipe e ajusta com justificativa, e a hora original fica guardada (ponto_batidas.hora_original + ponto_ajustes).
const BATIDA_SQL = `SELECT id, funcionario_id, to_char(data,'YYYY-MM-DD') AS data, tipo, hora, origem, registrado_em, lat, lng, precisao, ajustado, hora_original FROM ponto_batidas`;
const AJUSTE_SQL = `SELECT id, funcionario_id, to_char(data,'YYYY-MM-DD') AS data, tipo, de, para, justificativa, feito_por_nome, feito_em FROM ponto_ajustes`;
const PONTO_MAX_DIAS = 62;
const agoraBR = () => { const ms = Date.now(); return { ms, data: Ponto.dataBR(ms), hora: Ponto.horaBR(ms) }; };
async function comTravaPonto(fid, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Uma batida ou ajuste por vez da mesma pessoa: dois toques juntos não viram duas batidas iguais.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('ponto:' || $1))", [String(fid)]);
    const cq = (sql, p) => client.query(sql, p);
    const r = await fn(cq);
    await client.query(r && r.erro ? 'ROLLBACK' : 'COMMIT');
    return r;
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; }
  finally { client.release(); }
}
// Batidas e ajustes de um período (de/ate, até 62 dias). Funcionário recebe só as dele; gestão, de todos (ou de um, com funcionario_id).
app.get('/api/ponto', exigir(), async (req, res, next) => {
  try {
    const hoje = hojeBR();
    const de = String(req.query.de || hoje), ate = String(req.query.ate || de);
    if (!Escala.isIso(de) || !Escala.isIso(ate) || ate < de) return res.status(400).json({ erro: 'Período inválido.' });
    if ((Escala.fromIso(ate) - Escala.fromIso(de)) / 864e5 + 1 > PONTO_MAX_DIAS) return res.status(400).json({ erro: `Peça no máximo ${PONTO_MAX_DIAS} dias de ponto por vez.` });
    let fid = null;
    if (!ehGestao(req.u)) {
      fid = req.u.funcionario_id;
      if (!fid) return res.json({ agora: agoraBR(), batidas: [], ajustes: [] });
    } else if (req.query.funcionario_id !== undefined) {
      fid = Number(req.query.funcionario_id);
      if (!Number.isInteger(fid) || fid <= 0) return res.status(400).json({ erro: 'Funcionário inválido.' });
    }
    const p = fid ? [de, ate, fid] : [de, ate], f = fid ? ' AND funcionario_id=$3' : '';
    const [b, a] = await Promise.all([
      q(`${BATIDA_SQL} WHERE data BETWEEN $1 AND $2${f} ORDER BY data, funcionario_id, tipo`, p),
      q(`${AJUSTE_SQL} WHERE data BETWEEN $1 AND $2${f} ORDER BY feito_em, id`, p)
    ]);
    res.json({ agora: agoraBR(), batidas: b.rows, ajustes: a.rows });
  } catch (e) { next(e); }
});
// Quem está na escala (login ligado a um funcionário) bate o próprio ponto. Corpo: { tipo (a batida que a tela mostrou, 0 a 3), lat, lng, precisao (opcionais) }.
app.post('/api/ponto/bater', exigir(), async (req, res, next) => {
  try {
    const fid = req.u.funcionario_id;
    if (!fid) return res.status(400).json({ erro: 'Seu login não está ligado a um funcionário.' });
    const tipo = Number(req.body && req.body.tipo), loc = Ponto.localizacao(req.body);
    const r = await comTravaPonto(fid, async (cq) => {
      const agora = agoraBR(), data = agora.data;
      const E = Escala.criar(await carregar(cq));
      if (!E.funcs.some((x) => String(x.id) === String(fid))) return { erro: 'Você não está na escala.', status: 400 };
      const v = Ponto.doDia((await cq(`${BATIDA_SQL} WHERE funcionario_id=$1 AND data=$2`, [fid, data])).rows, fid, data);
      const erro = Ponto.validarBatida({ status: E.status(fid, data), v, tipo, agoraMs: agora.ms });
      if (erro) return { erro, status: erro.startsWith('Essa batida já') || erro.startsWith('Você acabou') ? 409 : 400 };
      const ins = await cq(`INSERT INTO ponto_batidas (funcionario_id, data, tipo, hora, origem, registrado_em, lat, lng, precisao)
        VALUES ($1,$2,$3,$4,'app',$5,$6,$7,$8) RETURNING id`, [fid, data, tipo, agora.hora, new Date(agora.ms), loc.lat, loc.lng, loc.precisao]);
      return { ok: true, id: ins.rows[0].id, tipo, hora: agora.hora, data, local: loc.lat != null };
    });
    if (r.erro) return res.status(r.status).json({ erro: r.erro });
    res.json(r);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ erro: 'Essa batida já foi registrada. Atualize a tela para ver a próxima.' });
    next(e);
  }
});
// Gestão ajusta (ou lança) uma batida. Corpo: { funcionario_id, data, tipo, hora, justificativa }. Justificativa obrigatória.
app.post('/api/ponto/ajuste', gestao, async (req, res, next) => {
  try {
    const b = req.body || {};
    const fid = Number(b.funcionario_id), data = String(b.data || ''), tipo = Number(b.tipo), hora = String(b.hora || ''), just = String(b.justificativa || '').trim();
    if (!Number.isInteger(fid) || fid <= 0) return res.status(400).json({ erro: 'Escolha o funcionário.' });
    if (!Escala.isIso(data)) return res.status(400).json({ erro: 'Data inválida.' });
    const r = await comTravaPonto(fid, async (cq) => {
      const E = Escala.criar(await carregar(cq));
      if (!E.funcs.some((x) => String(x.id) === String(fid))) return { erro: 'Funcionário não está na escala.', status: 404 };
      const v = Ponto.doDia((await cq(`${BATIDA_SQL} WHERE funcionario_id=$1 AND data=$2`, [fid, data])).rows, fid, data);
      const erro = Ponto.validarAjuste({ v, tipo, hora, justificativa: just, data, hoje: hojeBR(), status: E.status(fid, data) });
      if (erro) return { erro, status: 400 };
      const de = v[tipo] ? v[tipo].hora : null;
      if (v[tipo]) await cq('UPDATE ponto_batidas SET hora_original = COALESCE(hora_original, hora), hora=$1, ajustado=TRUE WHERE id=$2', [hora, v[tipo].id]);
      else await cq("INSERT INTO ponto_batidas (funcionario_id, data, tipo, hora, origem, ajustado) VALUES ($1,$2,$3,$4,'gestao',TRUE)", [fid, data, tipo, hora]);
      await cq('INSERT INTO ponto_ajustes (funcionario_id, data, tipo, de, para, justificativa, feito_por, feito_por_nome) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [fid, data, tipo, de, hora, just.slice(0, Ponto.JUST_MAX), req.u.id, req.u.nome]);
      return { ok: true, de, para: hora };
    });
    if (r.erro) return res.status(r.status).json({ erro: r.erro });
    res.json(r);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ erro: 'Essa batida acabou de ser registrada. Atualize e tente de novo.' });
    next(e);
  }
});

/* ---------- férias (gestão e Admin Master) ---------- */
// Corpo: { funcionario_id, inicio, fim, cobrir }. Um período por vez por pessoa: não pode encostar em outro já lançado.
// Não apaga nada da escala (ajustes, listas de feriado, folgas do mês): nos dias de férias a regra ignora, e tirar as férias devolve tudo.
const FERIAS_MAX_DIAS = 60;
app.post('/api/ferias', gestao, async (req, res, next) => {
  try {
    const b = req.body || {};
    const fid = Number(b.funcionario_id), inicio = String(b.inicio || ''), fim = String(b.fim || '');
    if (!Number.isInteger(fid) || fid <= 0) return res.status(400).json({ erro: 'Escolha o funcionário.' });
    if (!Escala.isIso(inicio) || !Escala.isIso(fim)) return res.status(400).json({ erro: 'Informe o primeiro e o último dia das férias.' });
    if (fim < inicio) return res.status(400).json({ erro: 'O último dia precisa ser igual ou depois do primeiro.' });
    const dias = Math.round((Escala.fromIso(fim) - Escala.fromIso(inicio)) / 864e5) + 1;
    if (dias > FERIAS_MAX_DIAS) return res.status(400).json({ erro: `Lance no máximo ${FERIAS_MAX_DIAS} dias por vez. Para mais, lance outro período.` });
    if (fim < hojeBR()) return res.status(400).json({ erro: 'Essas férias já terminaram. Lance de hoje em diante.' });
    const iid = b.intermediario_id ? Number(b.intermediario_id) : null;
    const ii = String(b.inter_ini || '13:00'), ifm = String(b.inter_fim || '19:00');
    const comInter = iid !== null && b.inter === true;
    if (iid !== null && (!Number.isInteger(iid) || iid <= 0 || iid === fid)) return res.status(400).json({ erro: 'Escolha quem substitui na folga.' });
    if (comInter && (!Escala.isHora(ii) || !Escala.isHora(ifm) || ii >= ifm)) return res.status(400).json({ erro: 'Confira a entrada e a saída do horário intermediário.' });
    const r = await comTravaFolgas(async (cq) => {
      const f = (await cq('SELECT id, nome, ativo FROM funcionarios WHERE id=$1', [fid])).rows[0];
      if (!f || !f.ativo) return { erro: 'Esse funcionário não está na escala.', status: 404 };
      if (iid !== null) {
        const im = (await cq('SELECT turma, ativo FROM funcionarios WHERE id=$1', [iid])).rows[0];
        const eu = (await cq('SELECT turma FROM funcionarios WHERE id=$1', [fid])).rows[0];
        if (!im || !im.ativo) return { erro: 'Quem substitui precisa estar na escala.', status: 400 };
        if (im.turma === eu.turma) return { erro: 'Quem substitui é alguém da outra turma.', status: 400 };
      }
      const choca = (await cq(`SELECT to_char(inicio,'DD/MM') AS i, to_char(fim,'DD/MM') AS f FROM ferias
        WHERE funcionario_id=$1 AND inicio <= $3::date AND fim >= $2::date LIMIT 1`, [fid, inicio, fim])).rows[0];
      if (choca) return { erro: `${String(f.nome).split(' ')[0]} já tem férias de ${choca.i} a ${choca.f}. Tire esse período antes ou escolha outras datas.`, status: 409 };
      const { rows } = await cq(`INSERT INTO ferias (funcionario_id, inicio, fim, cobrir, obs, criado_por, intermediario_id, inter_ini, inter_fim)
        VALUES ($1,$2,$3,FALSE,$4,$5,$6,$7,$8) RETURNING id`,
        [fid, inicio, fim, String(b.obs || '').trim().slice(0, 200) || null, req.u.id, iid, comInter ? ii : null, comInter ? ifm : null]);
      return { ok: true, id: rows[0].id, dias };
    });
    if (r.erro) return res.status(r.status).json({ erro: r.erro });
    res.json(r);
  } catch (e) { next(e); }
});
app.delete('/api/ferias/:id', gestao, async (req, res, next) => {
  try {
    const r = await q('DELETE FROM ferias WHERE id=$1', [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ erro: 'Férias não encontradas.' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- turmas: a gestão marca quem fica em cada horário ---------- */
// Corpo: { A: ['f12','u7'], B: [...] }. f = funcionário já cadastrado, u = login de funcionário ainda sem turma.
// Quem estava ativo e não foi marcado em nenhum card sai da escala.
app.put('/api/turmas', gestao, async (req, res, next) => {
  const chave = /^[fu]\d{1,9}$/;
  const A = req.body.A, B = req.body.B;
  if (!Array.isArray(A) || !Array.isArray(B) || ![...A, ...B].every((k) => chave.test(String(k)))) return res.status(400).json({ erro: 'Dados inválidos.' });
  const todos = [...A, ...B].map(String);
  if (new Set(todos).size !== todos.length) return res.status(400).json({ erro: 'Cada pessoa fica em um horário só.' });
  const client = await pool.connect();
  const sair = async (status, erro) => { await client.query('ROLLBACK'); return res.status(status).json({ erro }); };
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('turmas'))");
    // Primeiro sai quem não foi marcado, para liberar o dia de folga dessas pessoas.
    const fIds = todos.filter((k) => k[0] === 'f').map((k) => Number(k.slice(1)));
    await client.query('UPDATE funcionarios SET ativo=FALSE WHERE ativo AND NOT (id = ANY($1::int[]))', [fIds]);
    // Folga fixa de quem entra: o primeiro dia de segunda a quinta sem ninguém de folga.
    const folgaLivre = async (semId) => {
      const { rows } = await client.query('SELECT folga_fixa FROM funcionarios WHERE ativo AND id <> $1', [semId || 0]);
      const usados = new Set(rows.map((r) => Number(r.folga_fixa)));
      return [1, 2, 3, 4].find((d) => !usados.has(d)) || null;
    };
    const semDia = () => sair(409, 'Já tem uma pessoa de folga em cada dia de segunda a quinta. Tire alguém da escala para entrar outra pessoa.');
    for (const [turma, lista] of [['A', A], ['B', B]]) {
      for (const k of lista.map(String)) {
        const id = Number(k.slice(1));
        if (k[0] === 'f') {
          const f = (await client.query('SELECT folga_fixa, ativo FROM funcionarios WHERE id=$1 FOR UPDATE', [id])).rows[0];
          if (!f) return sair(404, 'Funcionário não encontrado. Atualize a página.');
          let folga = Number(f.folga_fixa);
          if (!f.ativo || folga > 4) {
            // Quem volta para a escala, ou tinha folga fora de segunda a quinta, mantém o dia se estiver livre.
            const ocupado = (await client.query('SELECT 1 FROM funcionarios WHERE ativo AND folga_fixa=$1 AND id<>$2', [folga, id])).rowCount;
            if (ocupado || folga > 4) folga = await folgaLivre(id);
            if (!folga) return semDia();
          }
          await client.query('UPDATE funcionarios SET turma=$1, folga_fixa=$2, ativo=TRUE WHERE id=$3', [turma, folga, id]);
        } else {
          const u = (await client.query("SELECT nome FROM usuarios WHERE id=$1 AND papel='funcionario' AND funcionario_id IS NULL FOR UPDATE", [id])).rows[0];
          if (!u) return sair(404, 'Login não encontrado ou já está numa turma. Atualize a página.');
          const folga = await folgaLivre();
          if (!folga) return semDia();
          const f = await client.query('INSERT INTO funcionarios (nome, turma, folga_fixa) VALUES ($1,$2,$3) RETURNING id', [u.nome, turma, folga]);
          await client.query('UPDATE usuarios SET funcionario_id=$1 WHERE id=$2', [f.rows[0].id, id]);
        }
      }
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (e.code === '23505' && e.constraint === 'funcionarios_folga_uq') return res.status(409).json({ erro: FOLGA_OCUPADA });
    next(e);
  } finally { client.release(); }
});
/* ---------- equipe e regras ---------- */
const turmaOk = (t) => t === 'A' || t === 'B';
// Folga fixa só de segunda (1) a quinta (4).
const folgaOk = (n) => Number.isInteger(Number(n)) && Number(n) >= 1 && Number(n) <= 4;
const FOLGA_OCUPADA = 'Já tem alguém de folga nesse dia. Cada pessoa folga num dia diferente, de segunda a quinta.';
const loginOk = (l) => /^[a-z0-9._-]{3,30}$/i.test(String(l || ''));
const emailOk = (e) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e));

app.post('/api/funcionarios', gestao, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { nome, turma, login, email, senha } = req.body;
    let { folga_fixa } = req.body;
    // Folga padrão opcional: sem ela, fica com o primeiro dia de segunda a quinta sem ninguém. A folga de cada mês sai das folgas do mês.
    if (folga_fixa === undefined || folga_fixa === null || folga_fixa === '') {
      const usados = new Set((await client.query('SELECT folga_fixa FROM funcionarios WHERE ativo')).rows.map((r) => Number(r.folga_fixa)));
      folga_fixa = [1, 2, 3, 4].find((d) => !usados.has(d));
      if (!folga_fixa) return res.status(409).json({ erro: 'Já tem uma pessoa de folga em cada dia de segunda a quinta. Tire alguém da escala para entrar outra pessoa.' });
    }
    if (!String(nome || '').trim() || !turmaOk(turma) || !folgaOk(folga_fixa)) return res.status(400).json({ erro: 'Informe nome e turma.' });
    if (login && (!loginOk(login) || String(senha || '').length < 6)) return res.status(400).json({ erro: 'O usuário precisa de 3 a 30 letras ou números, e a senha de pelo menos 6 caracteres.' });
    if (!emailOk(email)) return res.status(400).json({ erro: 'Confira o e-mail.' });
    await client.query('BEGIN');
    const { rows } = await client.query('INSERT INTO funcionarios (nome, turma, folga_fixa) VALUES ($1,$2,$3) RETURNING id', [String(nome).trim(), turma, Number(folga_fixa)]);
    if (login) {
      await client.query(`INSERT INTO usuarios (nome, login, email, senha_hash, papel, funcionario_id) VALUES ($1,$2,$3,$4,'funcionario',$5)`,
        [String(nome).trim(), String(login).trim(), String(email || '').trim() || null, await bcrypt.hash(String(senha), 10), rows[0].id]);
    }
    await client.query('COMMIT');
    res.json({ ok: true, id: rows[0].id });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (e.code === '23505' && e.constraint === 'funcionarios_folga_uq') return res.status(409).json({ erro: FOLGA_OCUPADA });
    if (e.code === '23505') return res.status(409).json({ erro: 'Esse usuário ou e-mail já existe.' });
    next(e);
  } finally { client.release(); }
});
app.put('/api/funcionarios/:id', gestao, async (req, res, next) => {
  try {
    const { nome, turma, folga_fixa, ativo } = req.body;
    if (!String(nome || '').trim() || !turmaOk(turma) || !folgaOk(folga_fixa)) return res.status(400).json({ erro: 'Informe nome, turma e folga fixa (de segunda a quinta).' });
    const r = await q('UPDATE funcionarios SET nome=$1, turma=$2, folga_fixa=$3, ativo=$4 WHERE id=$5',
      [String(nome).trim(), turma, Number(folga_fixa), ativo !== false, req.params.id]);
    if (!r.rowCount) return res.status(404).json({ erro: 'Funcionário não encontrado.' });
    res.json({ ok: true });
  } catch (e) {
    if (e.code === '23505' && e.constraint === 'funcionarios_folga_uq') return res.status(409).json({ erro: FOLGA_OCUPADA });
    next(e);
  }
});
app.put('/api/config', gestao, async (req, res, next) => {
  try {
    const est = await carregar(), atual = est.config;
    const b = req.body || {};
    const r = novosHorarios(atual, b, hojeBR());
    if (r.erro) return res.status(400).json({ erro: r.erro });
    const nova = r.config;
    if (b.revezar !== undefined) nova.revezar = b.revezar === true;
    if (b.ponto_intervalo !== undefined) {
      const n = Number(b.ponto_intervalo);
      if (!Number.isInteger(n) || n < 15 || n > 180) return res.status(400).json({ erro: 'O intervalo do ponto vai de 15 a 180 minutos.' });
      nova.ponto_intervalo = n;
    }
    // Intermediário na folga (v0.10.2): { de, quem, ini, fim } ou null para tirar a regra.
    // Intermediário na folga (v0.10.4): lista de regras { de: [ids], quem, ini, fim } (null ou [] tira todas).
    if (b.inter_folga !== undefined) {
      const lista = b.inter_folga === null ? [] : Array.isArray(b.inter_folga) ? b.inter_folga : [b.inter_folga];
      if (lista.length > 10) return res.status(400).json({ erro: 'Regras demais no horário intermediário.' });
      const ids = new Set(est.funcionarios.map((f) => String(f.id)));
      const antes = Array.isArray(atual.inter_folga) ? atual.inter_folga : atual.inter_folga ? [atual.inter_folga] : [];
      const sig = (x) => (Array.isArray(x) ? x : [x]).map(String).sort().join(',');
      const novas = [];
      for (const g of lista) {
        const des = g && (Array.isArray(g.de) ? g.de : [g.de]).map(String).filter((x, i, a) => a.indexOf(x) === i);
        if (!g || !des.length || des.length > 20 || !des.every((x) => ids.has(x)) || !ids.has(String(g.quem)) || des.includes(String(g.quem))) return res.status(400).json({ erro: 'No horário intermediário, escolha quem folga e quem fica no lugar.' });
        if (!Escala.isHora(g.ini) || !Escala.isHora(g.fim) || g.ini >= g.fim) return res.status(400).json({ erro: 'Confira o horário intermediário.' });
        // "desde": a regra vale de hoje em diante (os dias que já passaram não mudam); mantém a data se a regra não mudou.
        const ant = antes.find((r) => r && String(r.quem) === String(g.quem) && sig(r.de) === sig(des) && r.ini === g.ini && r.fim === g.fim);
        novas.push({ de: des.map(Number), quem: Number(g.quem), ini: g.ini, fim: g.fim, desde: ant && Escala.isIso(ant.desde) ? ant.desde : hojeBR() });
      }
      if (novas.length) nova.inter_folga = novas; else delete nova.inter_folga;
    }
    if (b.turma_domingo_par !== undefined) { if (!turmaOk(b.turma_domingo_par)) return res.status(400).json({ erro: 'Turma inválida.' }); nova.turma_domingo_par = b.turma_domingo_par; }
    await q("INSERT INTO config (chave, valor) VALUES ('escala',$1) ON CONFLICT (chave) DO UPDATE SET valor=EXCLUDED.valor", [nova]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- usuários (só Admin Master) ---------- */
const master = exigir('master');
app.get('/api/usuarios', master, async (req, res, next) => {
  try { res.json((await q(`SELECT u.id, u.nome, u.login, u.email, u.papel, u.funcionario_id, u.ativo, ${CADASTRADO.replace('AS cadastrado', 'AS duas_etapas')} FROM usuarios u ORDER BY u.papel, u.nome`)).rows); } catch (e) { next(e); }
});
app.post('/api/usuarios', master, async (req, res, next) => {
  try {
    const { nome, login, email, senha, papel, funcionario_id } = req.body;
    if (!String(nome || '').trim() || !loginOk(login) || String(senha || '').length < 6) return res.status(400).json({ erro: 'Informe nome, usuário (3 a 30 letras ou números) e senha com pelo menos 6 caracteres.' });
    if (!['master', 'gestor', 'funcionario'].includes(papel)) return res.status(400).json({ erro: 'Papel inválido.' });
    if (!emailOk(email)) return res.status(400).json({ erro: 'Confira o e-mail.' });
    await q('INSERT INTO usuarios (nome, login, email, senha_hash, papel, funcionario_id) VALUES ($1,$2,$3,$4,$5,$6)',
      [String(nome).trim(), String(login).trim(), String(email || '').trim() || null, await bcrypt.hash(String(senha), 10), papel, papel === 'funcionario' ? (funcionario_id || null) : null]);
    res.json({ ok: true });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ erro: 'Esse usuário ou e-mail já existe.' });
    if (e.code === '23503') return res.status(400).json({ erro: 'Funcionário não encontrado.' });
    next(e);
  }
});
app.put('/api/usuarios/:id', master, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { ativo, senha, papel, redefinir } = req.body;
    const alvo = (await q('SELECT papel FROM usuarios WHERE id=$1', [id])).rows[0];
    if (!alvo) return res.status(404).json({ erro: 'Usuário não encontrado.' });
    // Zerar as duas etapas de outro admin (perdeu o celular e os códigos): apaga o cadastro e derruba as sessões dele.
    if (req.body.zerar_duas_etapas === true) {
      if (id === req.u.id) return res.status(403).json({ erro: 'Para trocar o seu autenticador, use a sua Conta.' });
      if (alvo.papel !== 'gestor' && alvo.papel !== 'master') return res.status(400).json({ erro: 'Só a gestão e o Admin Master usam as duas etapas.' });
      await tx(async (cq) => {
        await cq('DELETE FROM duas_etapas WHERE usuario_id=$1', [id]);
        await cq('DELETE FROM codigos_reserva WHERE usuario_id=$1', [id]);
        await cq('DELETE FROM tentativas_2fa WHERE usuario_id=$1', [id]); // os erros eram do celular antigo: o cadastro novo começa do zero
        await cq('UPDATE usuarios SET sessao_v=sessao_v+1 WHERE id=$1', [id]);
      });
      console.log(`Duas etapas zeradas: usuário ${id} por ${req.u.id}.`);
      return res.json({ ok: true });
    }
    if (id === req.u.id && (ativo === false || (papel && papel !== 'master'))) return res.status(400).json({ erro: 'Você não pode tirar o seu próprio acesso de Admin Master.' });
    // Redefinir: a senha vira a provisória (123mudar), as sessões abertas caem e a pessoa troca no próximo login.
    // (senha vem do app antigo, ainda em cache durante a atualização; também vira a provisória.)
    if (redefinir === true || senha !== undefined) {
      await q('UPDATE usuarios SET senha_hash=$1, trocar_senha=TRUE, sessao_v=sessao_v+1 WHERE id=$2', [await bcrypt.hash(Senha.PROVISORIA, 10), id]);
    }
    if (typeof ativo === 'boolean') await q('UPDATE usuarios SET ativo=$1, sessao_v=sessao_v+CASE WHEN $1 THEN 0 ELSE 1 END WHERE id=$2', [ativo, id]);
    if (papel && ['master', 'gestor', 'funcionario'].includes(papel)) await q('UPDATE usuarios SET papel=$1 WHERE id=$2', [papel, id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- 404 e erro ---------- */
app.use('/api', (req, res) => res.status(404).json({ erro: 'Não encontrado.' }));
app.use((req, res) => pagina(res, '404.html', 404));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const ref = crypto.randomBytes(3).toString('hex');
  console.error(`[erro ${ref}]`, err);
  if (req.path.startsWith('/api')) return res.status(500).json({ erro: `Algo deu errado do nosso lado. Tente de novo. (ref ${ref})` });
  res.status(500).type('html').send(lerPagina('erro.html').replaceAll('{{REF}}', ref));
});

prepararBanco()
  .then(() => app.listen(PORT, () => console.log(`Escala 5x2 ${VERSAO} na porta ${PORT}`)))
  .catch((e) => { console.error('Não consegui preparar o banco:', e); process.exit(1); });
