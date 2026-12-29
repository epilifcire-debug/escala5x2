/* Escala 5x2 · app (SPA com rotas por hash). by: efcsys */
(() => {
'use strict';
const { iso, fromIso, addD, monday, works, WD, WDL, MES, MESL } = Escala;
/* global Ponto */
const VER = window.VERSAO || '';
const SIG = `<a href="https://www.efcsys.com" target="_blank" rel="noopener">by: efcsys</a>`;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const first = (s) => String(s || '').split(' ')[0];
const fmt = (d) => { d = typeof d === 'string' ? fromIso(d) : d; return `${WD[d.getDay()]}, ${d.getDate()} ${MES[d.getMonth()]}`; };
const fmtCurto = (d) => { d = typeof d === 'string' ? fromIso(d) : d; return `${d.getDate()} ${MES[d.getMonth()]}`; };
const hoje = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

const ic = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  star: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
  swap: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
  team: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 11a3 3 0 1 0 0-6M21 20c0-2.6-1.6-4.8-4-5.6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  print: '<path d="M7 9V3h10v6M7 17H4v-7a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v7h-3"/><rect x="7" y="14" width="10" height="7" rx="1"/>'
};
const svg = (k) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ic[k]}</svg>`;
const logo = `<img class="logo tl" src="/icons/simbolo-claro.webp" width="34" height="34" alt=""><img class="logo td" src="/icons/simbolo-escuro.webp" width="34" height="34" alt="">`;
/* ---------- switch de tema (pixel sol ↔ lua, efcsys-skills/efeitos-site, igual ao Port Saint John) ---------- */
const TS_GRID = 16, TS_C = 7.5;
const TS_COR_CLARO = [31, 78, 140];   // #1F4E8C, azul-marinho da logo
const TS_COR_ESCURO = [141, 176, 236]; // #8DB0EC
const tsBitmap = (fn) => { const p = []; for (let y = 0; y < TS_GRID; y++) for (let x = 0; x < TS_GRID; x++) if (fn(x, y)) p.push([x, y]); return p; };
const TS_SOL = tsBitmap((x, y) => {
  const dx = x - TS_C, dy = y - TS_C, d = Math.hypot(dx, dy);
  if (d <= 3.2) return true;
  const raio = Math.abs(dx) < 0.6 || Math.abs(dy) < 0.6 || Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.6;
  return raio && d >= 5 && d <= 7;
});
const TS_LUA = tsBitmap((x, y) => {
  const crescente = Math.hypot(x - 6.5, y - 8.5) <= 5.2 && Math.hypot(x - 9.5, y - 6) > 4.3;
  const estrela = (x === 13 && y >= 1 && y <= 5) || (y === 3 && x >= 11 && x <= 15);
  return crescente || estrela || (x === 11 && y === 7);
});
const tsEase = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const tsLerp = (a, b, t) => a + (b - a) * t;
let tsRaf = 0;
const temaAtual = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
const btnTema = () => { const e = temaAtual() === 'dark'; return `<button type="button" class="tswitch" role="switch" aria-checked="${e}" aria-label="Modo noturno" title="${e ? 'Mudar para o modo claro' : 'Mudar para o modo noturno'}" data-act="tema" data-escuro="${e}"><span class="tswitch-knob"><canvas aria-hidden="true"></canvas></span></button>`; };
function tsDesenhar(cv, pts, cor) {
  const ctx = cv.getContext && cv.getContext('2d'); if (!ctx) return;
  const cel = cv.width / TS_GRID;
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = `rgb(${cor.join(',')})`;
  for (const [x, y, a] of pts) { ctx.globalAlpha = a; ctx.fillRect(x * cel, y * cel, cel * 0.9, cel * 0.9); }
  ctx.globalAlpha = 1;
}
function tsPintar() {
  const e = temaAtual() === 'dark';
  document.querySelectorAll('.tswitch canvas').forEach((cv) => {
    cv.width = cv.height = Math.round(22 * Math.min(window.devicePixelRatio || 1, 3));
    tsDesenhar(cv, (e ? TS_LUA : TS_SOL).map(([x, y]) => [x, y, 1]), e ? TS_COR_ESCURO : TS_COR_CLARO);
  });
}
function tsAnimar(paraEscuro) {
  cancelAnimationFrame(tsRaf);
  const de = paraEscuro ? TS_SOL : TS_LUA, para = paraEscuro ? TS_LUA : TS_SOL;
  const c0 = paraEscuro ? TS_COR_CLARO : TS_COR_ESCURO, c1 = paraEscuro ? TS_COR_ESCURO : TS_COR_CLARO;
  const cvs = [...document.querySelectorAll('.tswitch canvas')];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { tsPintar(); return; }
  const n = Math.max(de.length, para.length);
  const parts = Array.from({ length: n }, (_, i) => {
    const ang = Math.random() * Math.PI * 2, r = 3 + Math.random() * 6;
    return { a: de[i % de.length], b: para[i % para.length], s: [TS_C + Math.cos(ang) * r, TS_C + Math.sin(ang) * r], atraso: Math.random() * 0.25, some: i >= para.length, surge: i >= de.length };
  });
  const inicio = performance.now(), DUR = 900;
  const frame = (agora) => {
    const T = Math.min(1, (agora - inicio) / DUR);
    const cor = c0.map((v, i) => Math.round(tsLerp(v, c1[i], tsEase(T))));
    const pts = parts.map((p) => {
      const t = Math.min(1, Math.max(0, (T - p.atraso) / 0.75));
      const ida = t < 0.5, k = tsEase(ida ? t * 2 : (t - 0.5) * 2);
      const [o, d] = ida ? [p.a, p.s] : [p.s, p.b];
      return [tsLerp(o[0], d[0], k), tsLerp(o[1], d[1], k), p.some ? 1 - t : p.surge ? t : 1];
    });
    cvs.forEach((cv) => tsDesenhar(cv, pts, cor));
    if (T < 1) tsRaf = requestAnimationFrame(frame);
  };
  tsRaf = requestAnimationFrame(frame);
}
function setTema(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('escala_tema', t); } catch (e) {}
  document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.removeAttribute('media'); m.content = t === 'dark' ? '#0E1524' : '#1677C0'; });
  const e = t === 'dark';
  document.querySelectorAll('.tswitch').forEach((b) => { b.dataset.escuro = e; b.setAttribute('aria-checked', e); b.title = e ? 'Mudar para o modo claro' : 'Mudar para o modo noturno'; });
}

/* ---------- estado ---------- */
let ST = null;      // resposta de /api/estado
let E = null;       // motor da escala
let USERS = null;   // lista de usuários (master)
let TROCAR = false; // entrou com a senha provisória: só a tela de nova senha até trocar
// Duas etapas (v0.13.0): passo do login depois da senha certa de gestão ou master ('codigo' | 'cadastrar').
let ETAPA = null, ETAPA_VISTA = false;
let CAD = null;     // cadastro do autenticador: { ctx: 'login' | 'conta', dados: { endereco, chave, qr_svg }, reserva, trocar }
let RESERVA = false; // passo do código: usar código de reserva
const PROVISORIA = '123mudar';
const UI = { view: 'semana', anchor: monday(hoje()), tipo: 'folga' };

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2600); }

async function api(method, url, body) {
  let r;
  try {
    r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  } catch {
    throw Object.assign(new Error('Sem conexão. Confira a internet e tente de novo.'), { offline: true });
  }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== '/api/login') { ST = null; TROCAR = false; ETAPA = null; CAD = null; go('login'); throw new Error(data.erro || 'Entre de novo.'); }
  if (r.status === 403 && data.trocar_senha) { ST = null; TROCAR = true; go('novasenha'); throw Object.assign(new Error(data.erro || 'Crie sua nova senha para continuar.'), { trocar: true }); }
  if (!r.ok) throw Object.assign(new Error(data.erro || 'Algo deu errado. Tente de novo.'), { status: r.status });
  return data;
}
async function carregar() {
  ST = await api('GET', '/api/estado');
  E = Escala.criar(ST);
  if (ST.me.papel === 'master') USERS = await api('GET', '/api/usuarios').catch(() => USERS);
}
const papel = () => ST && ST.me.papel;
const gestao = () => papel() === 'gestor' || papel() === 'master';
const meFid = () => ST && ST.me.funcionario_id;
const func = (id) => ST.funcionarios.find((f) => f.id === Number(id));
const ativos = () => ST.funcionarios.filter((f) => f.ativo);

function go(r) { if (location.hash !== `#${r}`) location.hash = r; else render(); }

/* ---------- casca ---------- */
const NAV = {
  funcionario: [['inicio', 'Início', 'home'], ['ponto', 'Ponto', 'clock'], ['escala', 'Escala', 'cal'], ['feriados', 'Folgas', 'star'], ['trocas', 'Trocas', 'swap'], ['conta', 'Conta', 'user']],
  gestor: [['inicio', 'Painel', 'home'], ['ponto', 'Ponto', 'clock'], ['escala', 'Escala', 'cal'], ['feriados', 'Folgas', 'star'], ['trocas', 'Aprovações', 'swap'], ['equipe', 'Equipe', 'team'], ['conta', 'Conta', 'user']],
  master: [['inicio', 'Painel', 'home'], ['ponto', 'Ponto', 'clock'], ['escala', 'Escala', 'cal'], ['feriados', 'Folgas', 'star'], ['trocas', 'Aprovações', 'swap'], ['equipe', 'Equipe', 'team'], ['usuarios', 'Usuários', 'key'], ['conta', 'Conta', 'user']]
};
const PAPEL = { master: 'Administrador Master', gestor: 'Gestão', funcionario: 'Funcionário' };

function pendencias() {
  if (!ST) return 0;
  if (gestao()) return ST.trocas.filter((t) => t.etapa === 'gestor').length;
  const id = meFid(); if (!id) return 0;
  return ST.trocas.filter((t) => t.etapa === 'colega' && t.para_id === id).length;
}
function shell(route, body) {
  const items = NAV[papel()] || NAV.funcionario, p = pendencias(), badgeOn = gestao() ? 'trocas' : 'inicio';
  const link = ([r, l, k]) => `<a href="#${r}" ${r === route ? 'aria-current="page"' : ''}>${svg(k)}<span>${l}</span>${r === badgeOn && p ? `<span class="badge">${p}</span>` : ''}</a>`;
  const f = meFid() && func(meFid());
  const sub = f ? `Funcionário · turma ${f.turma}` : PAPEL[papel()];
  // Barra de baixo no celular: até 6 itens (com o Ponto). Usuários fica só no menu do computador.
  const tab = items.filter(([r]) => r !== 'usuarios').slice(0, 6);
  return `<div class="shell">
  <aside class="side"><div class="brand">${logo}<div><strong>Escala 5x2</strong><div class="note">quadro da equipe</div></div></div>
  <nav class="nav" aria-label="Menu">${items.map(link).join('')}</nav>
  <div class="me"><b>${esc(ST.me.nome)}</b><div class="mut">${esc(sub)}</div><div class="row sp" style="margin-top:4px"><button class="btn ghost sm" style="padding:0" data-act="sair">Sair</button>${btnTema()}</div><div class="sig">${SIG} <span class="mono">${VER}</span></div></div></aside>
  <main><div class="mtop"><div class="row">${logo}<strong>Escala 5x2</strong></div><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="sig" style="margin:0">${SIG} <span class="mono">${VER}</span></div>${btnTema()}</div></div>${body}</main>
  <nav class="tabbar${tab.length > 5 ? ' t6' : ''}" aria-label="Menu">${tab.map(link).join('')}</nav></div>`;
}

/* ---------- login ---------- */
function login() {
  return `<div class="auth"><div class="auth-card">
  <section class="auth-painel">
   <div class="logo-full"><img class="tl" src="/icons/logo-claro.webp" width="520" height="612" alt="Escala de Trabalho, gestão de turnos"><img class="td" src="/icons/logo-escuro.webp" width="520" height="612" alt="Escala de Trabalho, gestão de turnos"></div>
   <p class="auth-s">Sua escala, suas folgas e as trocas da equipe num só lugar.</p>
  </section>
  <section class="auth-form">
   ${btnTema()}
   <h1 class="sr">Escala 5x2</h1>
   ${ETAPA === 'codigo' ? etapaCodigo() : ETAPA === 'cadastrar' ? etapaCadastro() : `<h2 class="auth-h">Entrar</h2><p class="mut auth-sub">Entre para ver sua escala.</p>
   <form id="fLogin" class="formg" novalidate>
    <label>Usuário ou e-mail<input name="login" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
    <label>Senha<input name="senha" type="password" autocomplete="current-password" required></label>
    <p class="err" id="loginErr" role="alert"></p>
    <button class="btn pri" type="submit">Entrar</button>
   </form>
   <p class="note" style="margin-top:14px">Esqueceu a senha? Peça para a gestão redefinir.</p>`}
   <div class="ver">${SIG}<br><span class="mono">${VER}</span></div>
  </section></div></div>`;
}

/* ---------- duas etapas: passo do código e cadastro do autenticador ---------- */
const voltarSenha = '<button type="button" class="btn ghost sm voltar" data-act="voltar-senha">‹ Voltar para a senha</button>';
const campoCodigo = (id) => `<label>Código de 6 números<input id="${id}" name="codigo" class="otp-campo mono" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" required></label>`;
function etapaCodigo() {
  return `${voltarSenha}
   <h2 class="auth-h">${RESERVA ? 'Código de reserva' : 'Confirme que é você'}</h2>
   <p class="mut auth-sub">${RESERVA ? 'Digite um dos códigos que você guardou. Cada um vale uma vez.' : 'Abra o Google Authenticator e digite o código da Escala 5x2.'}</p>
   <form id="fCodigo" class="formg" novalidate>
    ${RESERVA ? '<label>Código de reserva<input name="codigo" class="mono" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCDE-23456" maxlength="14" required></label>' : campoCodigo('codigoIn')}
    <p class="err" id="codigoErr" role="alert"></p>
    <button class="btn pri" type="submit">${RESERVA ? 'Entrar' : 'Confirmar'}</button>
   </form>
   <button type="button" class="btn ghost sm" data-act="reserva" style="margin-top:10px;align-self:center">${RESERVA ? 'Usar o Google Authenticator' : 'Usar código de reserva'}</button>`;
}
function etapaCadastro() {
  return `${CAD && CAD.reserva ? '' : voltarSenha}
   <h2 class="auth-h">Cadastre o autenticador</h2>
   <p class="mut auth-sub">Contas da gestão entram com a senha e o código do Google Authenticator. É só desta vez.</p>
   <div id="cadBox">${cadastroHtml()}</div>`;
}
// Mesmo cadastro no login e na Conta: QR, primeiro código e os 8 códigos de reserva (aparecem uma vez só).
function cadastroHtml() {
  if (!CAD || !CAD.dados) return CAD && CAD.falha ? `<p class="err">${esc(CAD.falha)}</p>` : '<div class="skel" role="status" aria-label="Preparando o cadastro"></div>';
  if (CAD.reserva) {
    return `<div class="formg cad-reserva"><h3>Guarde os códigos de reserva</h3>
     <p class="note">Se você perder o celular, cada um serve para entrar uma vez. Eles não aparecem de novo: guarde no papel ou num gerenciador de senhas, fora deste celular.</p>
     <ul class="reserva-lista mono">${CAD.reserva.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
     <button type="button" class="btn" data-act="copiar-reserva">Copiar códigos</button>
     <button type="button" class="btn pri" data-act="guardei">${CAD.ctx === 'login' ? 'Já guardei, entrar' : 'Já guardei'}</button></div>`;
  }
  const d = CAD.dados;
  return `<ol class="passos cad-passos"><li>Instale o <b>Google Authenticator</b> no celular.</li><li>No aplicativo, toque em <b>+</b> e leia este QR. Se estiver neste mesmo celular, use o botão ou a chave abaixo.</li><li>Digite aqui o código de 6 números que aparecer.</li></ol>
   <div class="qr" role="img" aria-label="QR code para cadastrar no Google Authenticator">${d.qr_svg}</div>
   <div class="cad-bts"><a class="btn" href="${esc(d.endereco)}">Abrir no autenticador</a><button type="button" class="btn" data-act="copiar-chave">Copiar chave</button></div>
   <p class="note chave">Chave: <span class="mono">${esc(d.chave.replace(/(.{4})/g, '$1 ').trim())}</span></p>
   <form id="fAtivar" class="formg" novalidate>${campoCodigo('ativarIn')}<p class="err" id="ativarErr" role="alert"></p><button class="btn pri" type="submit">Confirmar</button></form>`;
}
async function iniciarCadastro(ctx, body) {
  CAD = { ctx };
  try { CAD.dados = await api('POST', '/api/duas-etapas/iniciar', body); }
  catch (e) { if (CAD && CAD.ctx === ctx) CAD.falha = e.message; else return; if (ctx === 'conta') { CAD = null; throw e; } }
  const box = $('#cadBox'); if (box) box.innerHTML = cadastroHtml();
  const i = $('#ativarIn'); if (i) i.focus();
}
async function copiar(texto, aviso) {
  try { await navigator.clipboard.writeText(texto); toast(aviso); } catch { toast('Não consegui copiar. Selecione o texto e copie.'); }
}
// Conta: cadastro num diálogo, depois de conferir a senha (e o código atual, se já tiver).
function abrirCadastroConta() {
  const d = $('#dlg');
  d.innerHTML = `<div class="formg"><h2>Google Authenticator</h2><div id="cadBox">${cadastroHtml()}</div>${CAD.reserva ? '' : '<div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-act="cad-fechar">Cancelar</button></div>'}</div>`;
  if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
  const i = $('#ativarIn'); if (i) i.focus();
}
async function preencherDuasEtapas() {
  const box = $('#deInfo'); if (!box) return;
  try {
    const s = await api('GET', '/api/duas-etapas');
    if (!$('#deInfo')) return;
    UI.de = s;
    $('#deInfo').innerHTML = `<p class="note">${s.ativo ? `Para entrar, você usa a senha e o código do Google Authenticator. ${s.reserva === 1 ? 'Resta 1 código' : `Restam ${s.reserva} códigos`} de reserva.` : 'Ligue para entrar com a senha e o código do Google Authenticator. Assim, quem descobrir a sua senha não entra.'}${s.modo === 'desligada' ? ' A exigência está desligada no servidor: agora ninguém é cobrado.' : ''}</p>
     <div><button class="btn" data-act="de-abrir">${s.ativo ? 'Trocar celular ou códigos' : 'Ligar duas etapas'}</button></div>`;
    const tag = $('#deTag'); if (tag) { tag.textContent = s.ativo ? 'Ligadas' : 'Desligadas'; tag.className = `chip ${s.ativo ? 'de-on' : ''}`; }
  } catch (e) { if ($('#deInfo')) $('#deInfo').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}

/* ---------- nova senha (depois de entrar com a senha provisória) ---------- */
function novaSenha() {
  return `<div class="auth"><div class="auth-card">
  <section class="auth-painel">
   <div class="logo-full"><img class="tl" src="/icons/logo-claro.webp" width="520" height="612" alt="Escala de Trabalho, gestão de turnos"><img class="td" src="/icons/logo-escuro.webp" width="520" height="612" alt="Escala de Trabalho, gestão de turnos"></div>
   <p class="auth-s">Sua senha foi redefinida. Crie uma senha só sua para continuar.</p>
  </section>
  <section class="auth-form">
   ${btnTema()}
   <h1 class="sr">Escala 5x2</h1>
   <h2 class="auth-h">Nova senha</h2><p class="mut auth-sub">Você entrou com a senha provisória. Escolha a nova senha para abrir sua escala.</p>
   <form id="fNovaSenha" class="formg" novalidate>
    <label>Nova senha<input name="nova" type="password" autocomplete="new-password" minlength="6" required></label>
    <label>Confirmar nova senha<input name="confirmar" type="password" autocomplete="new-password" minlength="6" required></label>
    <p class="note">Pelo menos 6 caracteres, diferente de ${PROVISORIA}.</p>
    <p class="err" id="novaErr" role="alert"></p>
    <button class="btn pri" type="submit">Salvar e entrar</button>
   </form>
   <button class="btn ghost sm" data-act="sair" style="margin-top:14px;align-self:flex-start">Sair</button>
   <div class="ver">${SIG}<br><span class="mono">${VER}</span></div>
  </section></div></div>`;
}
// Mesmas regras do servidor, para avisar antes de enviar.
function conferirNova(nova, confirmar) {
  if (String(nova || '').length < 6) return 'A nova senha precisa ter pelo menos 6 caracteres.';
  if (String(nova).trim().toLowerCase() === PROVISORIA) return 'Escolha uma senha diferente da provisória.';
  if (nova !== confirmar) return 'As duas senhas não são iguais.';
  return '';
}

/* entrada com onda: ondaTela do efcsys-skills (skills/efeitos-site/login-onda.js), em JS puro.
   A onda cobre a tela, o painel carrega por baixo e ela recua mostrando o painel. */
const ONDA_FAIXAS = 32;
function ondaOffsets() {
  const a = Math.random() * Math.PI * 2;
  const raw = Array.from({ length: ONDA_FAIXAS }, (_, i) => Math.sin(a + i * 0.1));
  const lo = Math.min(...raw), hi = Math.max(...raw);
  return raw.map((v) => (hi === lo ? 0.5 : (v - lo) / (hi - lo)));
}
const ondaClamp = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const ondaEase = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
function ondaForma(ta, tb, oa, ob, spread) {
  const x = (p, off) => 106 - 112 * ondaEase(ondaClamp((p - off * spread) / (1 - spread)));
  const a = ondaClamp(ta * 2), b = ondaClamp(tb * 2 - 1), ida = [], volta = [];
  for (let i = 0; i < ONDA_FAIXAS; i++) {
    const y = ((i / (ONDA_FAIXAS - 1)) * 102 - 1).toFixed(2);
    ida.push(`${x(a, oa[i]).toFixed(2)}% ${y}%`);
    volta.unshift(`${x(b, ob[i]).toFixed(2)}% ${y}%`);
  }
  return `polygon(${ida.concat(volta).join(',')})`;
}
function ondaCamada(box, cor, z) {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `position:absolute;inset:0;z-index:${z};pointer-events:none;background:var(${cor});clip-path:polygon(110% 0,110% 0,110% 100%,110% 100%)`;
  box.appendChild(el);
  return el;
}
function ondaTela(onMeio, cores, { duracao = 1300, spread = 0.38 } = {}) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve(onMeio());
  const tela = document.createElement('div');
  tela.style.cssText = `position:fixed;inset:0;z-index:2147483000;pointer-events:none;overflow:hidden;--onda:${cores.onda};--onda-borda:${cores.borda}`;
  document.body.appendChild(tela);
  const onda = ondaCamada(tela, '--onda', 50), borda = ondaCamada(tela, '--onda-borda', 49);
  const oa = ondaOffsets(), ob = ondaOffsets();
  let t0 = performance.now(), trocou = false;
  return new Promise((fim) => {
    (function quadro(agora) {
      const t = ondaClamp((agora - t0) / duracao);
      onda.style.clipPath = ondaForma(t, t, oa, ob, spread);
      borda.style.clipPath = ondaForma(t + 0.007, t - 0.007, oa, ob, spread);
      if (!trocou && t >= 0.5) {
        trocou = true;
        const r = onMeio();
        if (r instanceof Promise) {
          const pausa = performance.now();
          r.finally(() => { t0 += performance.now() - pausa; requestAnimationFrame(quadro); });
          return;
        }
      }
      if (t < 1) return requestAnimationFrame(quadro);
      tela.remove(); fim(true);
    })(t0);
  });
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
function entrarComOnda() {
  const escuro = temaAtual() === 'dark';
  return ondaTela(async () => {
    ST = null; go('inicio');
    for (let i = 0; i < 80 && !$('#app main'); i++) await esperar(50);
  }, escuro ? { onda: '#142F57', borda: '#45CF97' } : { onda: '#1F4E8C', borda: '#148A5E' });
}

/* ---------- peças ---------- */
function rotulo(s, d, id) {
  if (s === 'V') return 'Férias';
  if (s === 'T' && id !== undefined && E.cobre(id, d)) return `Cobre a turma ${E.cobre(id, d)}`;
  if (s === 'T' && id !== undefined && E.intermediario(id, d)) return 'Horário intermediário';
  if (s === 'T') return d.getDay() === 0 && !E.sorteada(d) ? 'Domingo extra' : 'Trabalho';
  if (s === 'F') return d.getDay() === 0 ? 'Folga domingo' : 'Folga';
  const v = E.vesp.has(iso(d)) ? 'Véspera' : 'Feriado';
  return { Hy: `${v} · trabalho`, Hn: `${v} · folga`, Hq: `${v} · vaga aberta`, X: 'Empresa fechada' }[s] || '';
}
/* Código curto do dia, o mesmo do quadro da Escala (T, D, F✓, ?, ×; folga fica só com as listras). */
const codigo = (s, d) => (s === 'V' ? 'Fé' : s === 'X' ? '×' : s === 'T' ? (d.getDay() === 0 && !E.sorteada(d) ? 'D' : 'T') : s === 'Hy' ? 'F✓' : s === 'Hq' ? '?' : '');
function diaDados(id, d) {
  const k = iso(d), s = E.status(id, d), h = E.fer.get(k) || E.vesp.get(k), [a, b] = E.horario(id, d);
  const cls = s === 'V' ? 'V' : s === 'F' || s === 'Hn' || s === 'X' ? 'F hatch' : s === 'T' ? 'T' : 'H';
  return { d, k, s, h, a, b, cls, trab: works(s) };
}
/* Resumo do dia escolhido na semana (aparece embaixo dos dias, no celular e no computador). */
function diaInfo(id, x) {
  const { d, k, s, h, a, b, trab } = x;
  const outra = s === 'Hn' && E.vesp.has(k) && E.outraVespera(id, k);
  const fr = s === 'V' && E.feriasEm(id, k);
  const extra = trab ? `das <span class="mono">${a}</span> às <span class="mono">${b}</span>${E.cobre(id, d) ? `, no horário da turma ${E.cobre(id, d)}` : E.intermediario(id, d) ? `, horário intermediário ${E.intermediario(id, d).folga ? 'na folga' : 'nas férias'} de ${esc(first(func(E.intermediario(id, d).funcionario_id).nome))}` : ''}`
    : fr ? `até ${fmt(fr.fim)}`
    : s === 'Hq' ? `<a href="#feriados">coloque seu nome em Folgas</a> se quiser trabalhar`
    : outra ? `você já está na véspera de <span class="mono">${outra.slice(8, 10)}/12</span>`
    : s === 'Hn' ? 'as vagas já foram preenchidas' : '';
  return `<span class="di-d mono">${k === iso(hoje()) ? 'Hoje, ' : ''}${fmt(d)}</span><b class="di-s">${rotulo(s, d, id)}</b>${extra ? `<span class="di-x">${extra}</span>` : ''}${h ? `<span class="di-h">${esc(h.nome)}</span>` : ''}`;
}
function weekCards(id, start) {
  const dias = [0, 1, 2, 3, 4, 5, 6].map((i) => diaDados(id, addD(start, i))), hj = iso(hoje()), chave = iso(start);
  UI.dia = UI.dia || {};
  const sel = dias.find((x) => x.k === UI.dia[chave]) || dias.find((x) => x.k === hj) || dias[0];
  const cards = dias.map((x, i) => {
    const sun = x.d.getDay() === 0 ? ` sun" style="--dc:var(--${E.turmaDomingo(x.d).toLowerCase()});--i:${i}` : `" style="--i:${i}`;
    const lbl = `${WDL[x.d.getDay()]}, ${x.d.getDate()} ${MES[x.d.getMonth()]}: ${rotulo(x.s, x.d, id)}${x.h ? `, ${x.h.nome}` : ''}${x.trab ? `, das ${x.a} às ${x.b}` : ''}`;
    return `<button type="button" class="day ${x.cls}${x.k === hj ? ' today' : ''}${sun}" data-dia="${x.k}" data-sem="${chave}" aria-pressed="${x === sel}" aria-label="${esc(lbl)}">`
      + `<span class="wd">${WD[x.d.getDay()]}</span><span class="n mono">${x.d.getDate()}</span>`
      + `<span class="cod mono" aria-hidden="true">${codigo(x.s, x.d)}</span>`
      + `<span class="st">${rotulo(x.s, x.d, id)}</span>`
      + (x.h ? `<span class="hn">${esc(x.h.nome)}</span>` : '')
      + (x.trab ? `<span class="hr mono">${x.a}<wbr>–${x.b}</span>` : '')
      + `</button>`;
  }).join('');
  return `<div class="semana" data-semana="${chave}" data-fid="${id}"><div class="week">${cards}</div><p class="day-info" aria-live="polite">${diaInfo(id, sel)}</p></div>`;
}
function nextOf(id, pred) { const t = hoje(); for (let i = 0; i < 90; i++) { const d = addD(t, i); if (pred(E.status(id, d), d)) return d; } return null; }
function board(start, days, compact) {
  const ds = [...Array(days)].map((_, i) => addD(start, i)), t = iso(hoje());
  // Classes próprias do quadro (b-...): "td" e "hol" batiam com o .td do tema (escondia o dia de hoje) e com o .hol da lista de feriados (virava grade).
  const th = ds.map((d) => { const k = iso(d), h = E.fer.get(k) || E.vesp.get(k); const cl = ['bd', d.getDay() === 0 ? 'b-dom' : '', h ? 'b-fer' : '', k === t ? 'b-hoje' : ''].filter(Boolean).join(' ');
    return `<th class="${cl}" title="${h ? esc(h.nome) : ''}"${k === t ? ' aria-current="date"' : ''}><span class="wd">${WD[d.getDay()]}</span><span class="n mono">${String(d.getDate()).padStart(2, '0')}</span></th>`; }).join('');
  const rows = ativos().map((f) => `<tr><th class="nm"><span class="dot ${f.turma}"></span> ${esc(compact ? first(f.nome) : f.nome)}</th>${ds.map((d) => {
    const s = E.status(f.id, d);
    const c = s === 'T' ? 'T' : s === 'Hy' ? 'Hy' : s === 'Hq' ? 'Hq' : s === 'V' ? 'V' : 'F';
    const cob = s === 'T' && (E.cobre(f.id, d) || (E.intermediario(f.id, d) ? 'I' : ''));
    const txt = s === 'V' ? 'Fé' : s === 'X' ? '×' : s === 'T' ? (d.getDay() === 0 && !E.sorteada(d) ? 'D' : 'T') + (cob ? `<sup class="cob">${cob}</sup>` : '') : s === 'Hy' ? 'F✓' : s === 'Hq' ? '?' : '';
    const desc = s === 'V' ? 'férias' : s === 'X' ? 'empresa fechada' : s === 'T' ? `trabalho${cob === 'I' ? ', horário intermediário' : cob ? `, cobre a turma ${cob}` : ''}` : s === 'Hy' ? 'feriado, trabalha' : s === 'Hq' ? 'feriado, vaga aberta' : 'folga';
    const col = `${d.getDay() === 0 ? ' b-dom' : ''}${E.fer.get(iso(d)) || E.vesp.get(iso(d)) ? ' b-fer' : ''}`;
    const hr = !compact && days <= 7 && works(s) ? E.horario(f.id, d) : null;
    const lbl = `${esc(f.nome)}, ${fmt(d)}: ${desc}${hr ? `, das ${hr[0]} às ${hr[1]}` : ''}`;
    return `<td class="${c}${c === 'F' ? ' hatch' : ''}${col}${hr ? ' bhr' : ''}" aria-label="${lbl}">${txt}${hr ? `<span class="bh mono">${hr[0]}<br>${hr[1]}</span>` : ''}</td>`;
  }).join('')}</tr>`).join('');
  // Precisa de folguista (v0.12.0): dia com menos gente que o mínimo (seg a sáb 3, domingo 2) fica em vermelho e entra na lista embaixo.
  const cov = `<tr class="cov"><th class="nm mut">Na escala</th>${ds.map((d) => { const c = E.cobertura(d); return `<td class="mono ${c.baixa || c.falta ? 'low' : ''}"${c.falta ? ` aria-label="${c.n} na escala, precisa de folguista"` : ''}>${c.n}${c.falta ? '<sup class="fgs">+' + c.falta + '</sup>' : ''}</td>`; }).join('')}</tr>`;
  if (!ativos().length) return `<div class="panel"><p class="mut">Ainda não há funcionários cadastrados.${gestao() ? ' Cadastre a equipe em <a href="#equipe">Equipe</a>.' : ''}</p></div>`;
  const fg = ds.filter((d) => E.cobertura(d).falta);
  const fgTxt = fg.length ? `<p class="fg-lista"><b>Precisa de folguista</b>: ${fg.map((d) => `<span class="mono">${WD[d.getDay()]} ${fmtCurto(d)}</span>`).join(', ')}</p>` : '';
  return `<div class="board"><table style="min-width:${120 + days * 27}px"><thead><tr><th class="nm"></th>${th}</tr></thead><tbody>${rows}${cov}</tbody></table></div>${fgTxt}`;
}
const H = () => E.horariosEm(hoje());
/* Carga do dia (v0.10.4, limite do RH): a maior entre as turmas A e B que valem hoje, em minutos, e o intermediário não passa dela. */
const minutos = (a, b) => { const [h1, m1] = String(a).split(':').map(Number), [h2, m2] = String(b).split(':').map(Number); return h2 * 60 + m2 - (h1 * 60 + m1); };
const cargaMax = () => Math.max(minutos(...H().A), minutos(...H().B));
const cargaTxt = () => { const m = cargaMax(); return `${Math.floor(m / 60)} horas${m % 60 ? ` e ${m % 60} minutos` : ''}`; };   // horários que valem hoje (já com a mudança de horário, se começou)
/* Aviso da mudança de horário: aparece desde que ela é marcada até uma semana depois de começar. */
function mudancaAtiva() {
  const t = iso(hoje());
  return E.periodos.find((p) => (p.A || p.B) && t <= iso(addD(fromIso(p.desde), 6))) || null;
}
function avisoMudanca() {
  const p = mudancaAtiva(); if (!p) return '';
  const d = fromIso(p.desde), ja = iso(hoje()) >= p.desde;
  const quando = `${WDL[d.getDay()]}, ${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  const turmas = ['A', 'B'].filter((t) => p[t]).map((t) => `turma ${t} das <span class="mono">${p[t][0]}</span> às <span class="mono">${p[t][1]}</span>`).join(' e ');
  return `<div class="aviso" role="note">${svg('cal')}<p>${ja ? `Desde ${quando}, a escala é 5x2` : `A partir de ${quando}, a escala passa a ser 5x2`}: ${turmas}.${p.motivo ? `<span class="aviso-mot">${esc(p.motivo)}</span>` : ''}</p></div>`;
}
const hTurma = (t) => H()[t].join('–');
/* Horário de uma turma num período (semana ou mês da tela). Se mudou no meio, mostra o antigo até a véspera e o novo a partir da data. */
function hTurmaEm(t, ini, fim) {
  const a = E.horariosEm(ini)[t].join('–'), b = E.horariosEm(fim)[t].join('–');
  if (a === b) return `<span class="mono">${b}</span>`;
  const p = E.periodos.filter((x) => x[t] && x.desde > iso(ini) && x.desde <= iso(fim)).pop();
  if (!p) return `<span class="mono">${b}</span>`;
  const d = fromIso(p.desde), v = addD(d, -1), dm = (x) => `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`;
  return `<span class="mono">${a}</span> até ${dm(v)} e <span class="mono">${b}</span> a partir de ${dm(d)}`;
}

function trocaDesc(t) {
  const de = func(t.de_id), para = t.para_id ? func(t.para_id) : null;
  const n = (f) => `<b>${esc(first(f ? f.nome : '?'))}</b>`;
  if (t.tipo === 'folga') return `${n(de)} quer folgar <span class="mono">${fmt(t.dia_folga)}</span> e cobrir ${n(para)} em <span class="mono">${fmt(t.dia_cobre)}</span>`;
  if (t.tipo === 'domingo') return `${n(de)} quer folgar no domingo <span class="mono">${fmtCurto(t.dia_folga)}</span>; ${n(para)} cobre, e em troca ${n(de)} trabalha no domingo <span class="mono">${fmtCurto(t.dia_cobre)}</span>`;
  return `${n(de)} quer mudar o horário de <span class="mono">${fmt(t.dia)}</span> para <span class="mono">${esc(t.ini)}–${esc(t.fim)}</span>`;
}
function reqRow(t) {
  const para = t.para_id ? func(t.para_id) : null;
  const passos = t.tipo !== 'horario' ? [['colega', `${esc(para ? first(para.nome) : 'Colega')} aceita`], ['gestor', 'Gestão aprova'], ['ok', 'Na escala']] : [['gestor', 'Gestão aprova'], ['ok', 'Na escala']];
  const ordem = ['colega', 'gestor', 'ok'];
  const fim = t.etapa === 'recusada' || t.etapa === 'cancelada';
  const pos = ordem.indexOf(t.etapa);
  const steps = passos.map(([k, l]) => { const i = ordem.indexOf(k); const c = fim ? '' : i < pos || t.etapa === 'ok' ? 'ok' : i === pos ? 'now' : ''; return `<span class="${c}">${l}</span>`; }).join('') +
    (t.etapa === 'recusada' ? `<span class="no">Recusada${t.recusada_por ? ` pela ${esc(t.recusada_por)}` : ''}</span>` : t.etapa === 'cancelada' ? '<span class="no">Cancelada</span>' : '');
  const id = meFid();
  let btns = '';
  if (t.etapa === 'colega' && id && t.para_id === id) btns = `<button class="btn sm pri" data-tr="aceitar" data-id="${t.id}">Aceitar</button><button class="btn sm" data-tr="recusar" data-id="${t.id}">Recusar</button>`;
  else if (t.etapa === 'gestor' && gestao()) btns = `<button class="btn sm pri" data-tr="aprovar" data-id="${t.id}">Aprovar</button><button class="btn sm" data-tr="recusar" data-id="${t.id}">Recusar</button>`;
  else if (['colega', 'gestor'].includes(t.etapa) && id && t.de_id === id) btns = `<button class="btn sm ghost" data-tr="cancelar" data-id="${t.id}">Cancelar pedido</button>`;
  else if (t.etapa === 'colega' && gestao()) btns = `<button class="btn sm" data-tr="recusar" data-id="${t.id}">Recusar</button>`;
  return `<div><p>${trocaDesc(t)}</p>${t.obs ? `<p class="note">${esc(t.obs)}</p>` : ''}<div class="steps">${steps}</div>${btns ? `<div class="row" style="margin-top:10px">${btns}</div>` : ''}</div>`;
}

/* ---------- telas ---------- */
function inicio() {
  if (gestao() || !meFid()) return painel();
  const id = meFid(), f = func(id), t = hoje(), st = E.status(id, t), [a, b] = E.horario(id, t);
  const colega = ativos().filter((x) => x.turma === f.turma && x.id !== id).map((x) => first(x.nome)).join(' e ');
  const nf = nextOf(id, (s, d) => (s === 'F' || s === 'Hn' || s === 'X') && iso(d) !== iso(t));
  const nd = nextOf(id, (s, d) => d.getDay() === 0 && works(s));
  const hq = [...ST.feriados, ...ST.vesperas].sort((x, y) => (x.data < y.data ? -1 : 1)).filter((h) => h.data >= iso(t) && E.status(id, h.data) === 'Hq');
  const mesProx = Escala.mesMais(Escala.mesDe(t), 1), gProx = E.gravadas.get(mesProx);
  const escolher = !E.mesSorteado(mesProx) && !E.completo(mesProx) && !(gProx && gProx.has(String(id)));
  const pedidos = ST.trocas.filter((x) => x.etapa === 'colega' && x.para_id === id);
  const meus = ST.trocas.filter((x) => x.de_id === id && ['colega', 'gestor'].includes(x.etapa));
  const fMinha = E.ferias.find((r) => r.funcionario_id === String(id) && r.fim >= iso(t));
  const hojeTxt = st === 'V' ? `você está de férias até ${fmt(fMinha.fim)}.` : works(st) ? `você trabalha das <span class="mono">${a}</span> às <span class="mono">${b}</span>.` : st === 'X' ? 'é feriado e a empresa não abre.' : st === 'Hq' ? 'é feriado e ainda tem vaga, se você quiser trabalhar.' : 'é sua folga.';
  return shell('inicio', `<div class="head"><div><h1>Oi, ${esc(first(f.nome))}</h1><p class="mut" style="margin-top:6px">Hoje, ${fmt(t)}: ${hojeTxt}</p></div><a class="btn pri" href="#trocas" style="display:inline-flex;align-items:center;text-decoration:none">Pedir troca</a></div>
  ${pontoHoje(id)}${avisoMudanca()}${fMinha && st !== 'V' ? `<div class="aviso" role="note">${svg('cal')}<p>Suas férias vão de ${fmt(fMinha.inicio)} a ${fmt(fMinha.fim)}. Nesses dias você sai da escala.</p></div>` : ''}<section class="stack">
   <div class="panel"><div class="row sp" style="margin-bottom:14px"><h2>Esta semana</h2><span class="chip"><span class="dot ${f.turma}"></span>Turma ${f.turma} · ${hTurmaEm(f.turma, monday(t), addD(monday(t), 6))}${colega ? ` · com ${esc(colega)}` : ''}</span></div>${weekCards(id, monday(t))}
   <div class="row sp" style="margin:22px 0 14px"><h2>Próxima semana</h2></div>${weekCards(id, addD(monday(t), 7))}</div>
   <div class="grid2">
    <div class="panel"><h3>Próxima folga</h3><p class="mono" style="font-size:22px;margin-top:6px">${nf ? fmt(nf) : '—'}</p><p class="mut" style="margin-top:4px">Em ${MESL[t.getMonth()]}: ${folgasTxt(folgasNoMes(id, t.getFullYear(), t.getMonth()))}.</p><p class="mut" style="margin-top:4px">${nd && E.sorteada(nd) ? `Próximo domingo de trabalho: <span class="mono">${fmt(nd)}</span>, das ${H().especial.join(' às ')}.` : `Próximo domingo extra: <span class="mono">${nd ? fmt(nd) : '—'}</span>, das ${H().especial.join(' às ')}. Neste mês: <span class="mono">${E.extras(id, t.getFullYear(), t.getMonth())}</span>.`}</p></div>
    <div class="panel"><h3>Precisa de você</h3>
     ${hq.length || pedidos.length || escolher ? `<div class="list" style="margin-top:8px">${escolher ? `<div class="row sp"><span><b>Folga de ${nomeMes(mesProx)}</b><br><span class="mut">Escolha o dia até o penúltimo dia do mês. No último dia, quem não escolheu fica com o dia do revezamento.</span></span><a class="btn sm" href="#feriados" style="display:inline-flex;align-items:center;text-decoration:none">Escolher</a></div>` : ''}${hq.slice(0, 2).map((h) => `<div class="row sp"><span><b>${esc(h.nome)}</b> · <span class="mono">${fmt(h.data)}</span><br><span class="mut">Vaga aberta: coloque seu nome se quiser trabalhar</span></span><a class="btn sm" href="#feriados" style="display:inline-flex;align-items:center;text-decoration:none">Marcar</a></div>`).join('')}${pedidos.map(reqRow).join('')}</div>` : '<p class="mut" style="margin-top:6px">Nada pendente.</p>'}
     ${meus.length ? `<p class="note" style="margin-top:10px">Você tem ${meus.length} pedido${meus.length > 1 ? 's' : ''} em andamento em Trocas.</p>` : ''}
    </div>
   </div>
  </section>`);
}
/* Ponto de hoje no Início do funcionário: a próxima batida (ou a contagem do intervalo) e o atalho para bater. */
function pontoHoje(id) {
  if (!PT) return '';
  const ag = agoraPT(), s = E.status(id, ag.data);
  if (!works(s)) return '';
  const v = Ponto.doDia(PT.batidas, id, ag.data), n = Ponto.quantas(v), [ini, fim] = E.horario(id, ag.data), d = descansoDe(id);
  const txt = n >= 4 ? `Dia completo: entrada às <span class="mono">${v[0].hora}</span> e saída às <span class="mono">${v[3].hora}</span>.`
    : d ? `No intervalo até <span class="mono">${d.fimHora}</span>.`
    : n ? `Próxima batida: ${Ponto.NOMES_CURTOS[n]}.` : `Entrada às <span class="mono">${ini}</span>, saída às <span class="mono">${fim}</span>.`;
  return `<div class="panel pt-hoje"><div class="row" style="flex-wrap:nowrap">${svg('clock')}<div><h3>Ponto de hoje</h3><p class="mut">${txt}</p></div></div>${n < 4 ? '<a class="btn pri" href="#ponto" style="display:inline-flex;align-items:center;text-decoration:none">Bater ponto</a>' : '<a class="btn" href="#ponto" style="display:inline-flex;align-items:center;text-decoration:none">Ver ponto</a>'}</div>`;
}
function painel() {
  const t = hoje(), quem = ativos().filter((f) => works(E.status(f.id, t)));
  const ap = ST.trocas.filter((x) => x.etapa === 'gestor');
  const prox = [...ST.feriados, ...ST.vesperas].sort((x, y) => (x.data < y.data ? -1 : 1)).filter((h) => h.data >= iso(t)).slice(0, 4);
  let dom = t; while (dom.getDay() !== 0) dom = addD(dom, 1);
  const ferAgora = E.ferias.filter((r) => r.fim >= iso(t) && r.inicio <= iso(addD(t, 14)) && func(r.funcionario_id) && func(r.funcionario_id).ativo);
  const avisoFerias = ferAgora.length ? `<div class="aviso" role="note">${svg('cal')}<p>${ferAgora.map((r) => `${esc(first(func(r.funcionario_id).nome))} ${r.inicio <= iso(t) ? 'está de férias' : `sai de férias em ${fmt(r.inicio)}`} até ${fmt(r.fim)}`).join('. ')}. <a href="#equipe">Ver em Equipe</a></p></div>` : '';
  return shell('inicio', `<div class="head"><div><h1>Painel da equipe</h1><p class="mut" style="margin-top:6px">${fmt(t)} · ${quem.length} de ${ativos().length} trabalhando hoje${E.fer.get(iso(t)) ? ' (feriado)' : ''}.</p></div></div>
  ${avisoMudanca()}${avisoFerias}<section class="stack">
   <div class="panel"><div class="row sp" style="margin-bottom:12px"><h2>Esta semana</h2><span class="note">Domingo ${dom.getDate()}/${dom.getMonth() + 1}: turma ${E.turmaDomingo(dom)} trabalha, das ${H().especial.join(' às ')}</span></div>${board(monday(t), 7, true)}</div>
   <div class="grid2">
    <div class="panel"><h3>Esperando sua aprovação</h3>${ap.length ? `<div class="list" style="margin-top:8px">${ap.map(reqRow).join('')}</div>` : '<p class="mut" style="margin-top:6px">Nenhum pedido esperando.</p>'}</div>
    <div class="panel"><h3>Próximos feriados</h3>
     <div class="list" style="margin-top:8px">${prox.map((h) => { const n = E.nomesFeriado(h.data).length; return `<div><b>${esc(h.nome)}</b> · <span class="mono">${fmt(h.data)}</span><br><span class="mut">${h.fechado ? 'Empresa fechada' : `${n} de ${E.vagas()} vagas preenchidas`}</span></div>`; }).join('') || '<p class="mut">Nenhum feriado cadastrado à frente.</p>'}</div></div>
   </div>
  </section>`);
}
/* Mês que a folha imprime: o mês aberto na visão Mês; na visão Semana, o mês da quinta-feira da semana (onde cai a maior parte dela). */
function mesImpressao() {
  const a = UI.anchor;
  if (UI.view === 'semana') { const q = addD(monday(a), 3); return new Date(q.getFullYear(), q.getMonth(), 1); }
  return new Date(a.getFullYear(), a.getMonth(), 1);
}
/* Monta a folha do mês no #folha (só aparece na impressão) e abre a impressão do navegador. */
async function imprimir() {
  const m = mesImpressao(), box = $('#folha');
  // Mês atual: de hoje até o fim do mês (os dias que já passaram ficam de fora). Outros meses saem inteiros.
  const h = hoje(), atual = h.getFullYear() === m.getFullYear() && h.getMonth() === m.getMonth();
  box.innerHTML = Folha.montar(E, { ano: m.getFullYear(), mes: m.getMonth(), desde: atual ? iso(h) : null, agora: new Date(), versao: VER, quem: ST.me.nome, logo: '/icons/simbolo-claro.webp' });
  const imgs = [...box.querySelectorAll('img')];
  await Promise.all(imgs.map((i) => (i.decode ? i.decode().catch(() => {}) : null)));
  if (document.fonts && document.fonts.ready) await document.fonts.ready.catch(() => {});
  window.print();
}
/* Folha de ponto: uma página por funcionário. Gestão escolhe a pessoa (ou todas); funcionário imprime a dele. */
async function imprimirPonto(html) {
  const box = $('#folha');
  box.innerHTML = html;
  const imgs = [...box.querySelectorAll('img')];
  await Promise.all(imgs.map((i) => (i.decode ? i.decode().catch(() => {}) : null)));
  if (document.fonts && document.fonts.ready) await document.fonts.ready.catch(() => {});
  window.print();
}
const podePonto = () => gestao() || (meFid() && func(meFid()) && func(meFid()).ativo);
function escala() {
  const a = UI.anchor; let start, days, title;
  if (UI.view === 'semana') { start = monday(a); days = 7; const e = addD(start, 6); const p2 = (n) => String(n).padStart(2, '0'); title = `${p2(start.getDate())} ${MES[start.getMonth()]} a ${p2(e.getDate())} ${MES[e.getMonth()]}`; }
  else { start = new Date(a.getFullYear(), a.getMonth(), 1); days = new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate(); title = `${MESL[a.getMonth()]} de ${a.getFullYear()}`; }
  const fimP = addD(start, days - 1);
  // Controles com largura fixa: trocar de semana ou de mês não muda o tamanho de nada, então os botões não saem do lugar.
  return shell('escala', `<div class="head esc-head"><div class="esc-tit"><h1>Escala</h1><p class="mut mono" style="margin-top:6px">${title}</p></div>
   <div class="esc-ctl">${podePonto() ? `<button class="btn sm imp ponto" data-act="ponto">${svg('cal')}<span>Folha de ponto</span></button>` : ''}<button class="btn sm imp" data-act="imprimir" aria-label="Imprimir a escala de ${MESL[mesImpressao().getMonth()]} de ${mesImpressao().getFullYear()}">${svg('print')}<span>Imprimir ${MESL[mesImpressao().getMonth()]}</span></button>
   <div class="segc" role="group" aria-label="Período"><button data-view="semana" aria-pressed="${UI.view === 'semana'}">Semana</button><button data-view="mes" aria-pressed="${UI.view === 'mes'}">Mês</button></div>
   <div class="esc-nav"><button class="btn sm" data-nav="-1" aria-label="Anterior">‹</button><button class="btn sm" data-nav="0">Hoje</button><button class="btn sm" data-nav="1" aria-label="Próximo">›</button></div></div></div>
  ${avisoMudanca()}${board(start, days, UI.view === 'mes')}
  <div class="legend"><span><i style="background:var(--sf)"></i><b style="color:var(--ac)">T</b> trabalho</span>${E.sorteada(start) ? '' : `<span><i style="background:var(--sf)"></i><b style="color:var(--ac)">D</b> domingo extra, ${H().especial.join('–')}</span>`}<span><i class="hatch"></i>folga, <b>×</b> empresa fechada</span><span><i style="background:var(--acsoft)"></i><b>Fé</b> férias, <b style="color:var(--ac)">T<sup>I</sup></b> horário intermediário</span><span><i style="background:var(--warnsoft)"></i>feriado: <b>F✓</b> trabalha, <b>?</b> vaga aberta (feriados e vésperas de Natal e Ano Novo)</span><span><span class="dot A"></span> turma A, ${hTurmaEm('A', start, fimP)} <span class="dot B" style="margin-left:8px"></span> turma B, ${hTurmaEm('B', start, fimP)}</span></div>
  <div style="margin-top:20px">${painelFolgasMes(mesImpressao().getFullYear(), mesImpressao().getMonth())}</div>
  <div class="panel" style="margin-top:20px"><h3>Como a escala gira</h3><p class="mut" style="margin-top:6px;max-width:70ch">Neste período a turma A trabalha ${hTurmaEm('A', start, fimP)} e a turma B ${hTurmaEm('B', start, fimP)}. ${E.sorteada(start) ? textoSorteio() : `De segunda a sábado cada pessoa trabalha 5 dias e tem uma folga de segunda a quinta, num dia só dela, para nunca faltarem duas pessoas no mesmo dia; o domingo é a segunda folga. O dia da folga vale para o mês, e a semana que vira o mês segue o mês em que começou, para ninguém ficar sem folga ou com duas na mesma semana. Cada pessoa escolhe o seu em Folgas, e quem não escolher fica com o dia do revezamento, que o sistema marca no último dia do mês anterior. Aos domingos uma turma trabalha das ${H().especial.join(' às ')} como dia extra, fora do 5x2, e a outra folga, alternando toda semana. Quem for trabalhar no feriado também faz das ${H().especial.join(' às ')}. O domingo pode ser trocado com alguém da outra turma. Nas vésperas de Natal e Ano Novo (24/12 e 31/12) quem quiser trabalhar coloca o nome, como nos feriados, e o horário é das ${H().vespera.join(' às ')}.`}</p></div>`);
}
/* ---------- ponto digital (v0.10.0): controle interno ---------- */
// PT: batidas e ajustes carregados do servidor. agora/offset: hora do servidor (fuso de Aracaju) para o relógio da tela.
let PT = null;
const agoraMs = () => Date.now() + ((PT && PT.offset) || 0);
async function carregarPonto() {
  const juntar = (a, b) => { const m = new Map(); for (const x of [...a, ...b]) m.set(x.id, x); return [...m.values()]; };
  const t0 = Date.now();
  let r = { agora: null, batidas: [], ajustes: [] };
  // Um dia a mais para cada lado: o dia que vale é o do servidor (Aracaju), mesmo com o relógio do celular errado.
  const meus = meFid() ? await api('GET', `/api/ponto?de=${iso(addD(hoje(), -8))}&ate=${iso(addD(hoje(), 1))}`) : null;
  if (meus) r = meus;
  if (gestao()) {
    const de = UI.pdia || iso(addD(hoje(), -1)), ate = UI.pdia || iso(addD(hoje(), 1));
    const eq = await api('GET', `/api/ponto?de=${de}&ate=${ate}`);
    r = { agora: eq.agora, batidas: juntar(r.batidas, eq.batidas), ajustes: juntar(r.ajustes, eq.ajustes) };
  }
  if (!r.agora) r.agora = { ms: Date.now(), data: iso(hoje()), hora: '' };
  // Metade do tempo da ida e volta: a hora do servidor chegou um pouco antes de a resposta chegar aqui.
  PT = { ...r, offset: r.agora.ms + (Date.now() - t0) / 2 - Date.now(), erro: '' };
}
const pillTom = { mut: 'sit', ok: 'sit ok', warn: 'sit warn', bad: 'sit bad' };
const agoraPT = () => ({ data: Ponto.dataBR(agoraMs()), hora: Ponto.horaBR(agoraMs()) });
/* Contagem do intervalo (ou null). */
function descansoDe(id) {
  const ag = agoraPT(), v = Ponto.doDia(PT.batidas, id, ag.data);
  return Ponto.descanso(v, ag.data, E.cfg, agoraMs());
}
function descansoHtml(id) {
  const d = descansoDe(id);
  if (!d) return '';
  const passou = d.restaMs < 0, pct = Math.min(100, Math.max(0, 100 - (d.restaMs / d.total) * 100));
  return `<div class="desc${passou ? ' passou' : ''}" id="descanso" data-fid="${id}" role="timer" aria-live="off">
   <div><span class="note">${passou ? 'O intervalo passou de' : 'Intervalo: faltam'}</span><b class="mono desc-t" id="descTempo">${Ponto.relogioDe(d.restaMs)}</b></div>
   <div class="desc-bar" aria-hidden="true"><i id="descBarra" style="width:${pct.toFixed(1)}%"></i></div>
   <p class="note">Volta às <b class="mono">${d.fimHora}</b> (${Ponto.intervaloMin(E.cfg)} min). Quando voltar, toque em Volta intervalo.</p></div>`;
}
/* Cartão de bater ponto de quem está na escala. */
function batCard(id) {
  const ag = agoraPT(), data = ag.data, s = E.status(id, data), v = Ponto.doDia(PT.batidas, id, data), n = Ponto.quantas(v);
  const [ini, fim] = E.horario(id, data), trab = works(s);
  const escalaTxt = s === 'V' ? 'férias' : trab ? `das <span class="mono">${ini}</span> às <span class="mono">${fim}</span>` : s === 'X' ? 'empresa fechada' : 'folga';
  let corpo;
  if (s === 'V' || !trab) {
    corpo = `<div class="pt-folga hatch"><b>${s === 'V' ? 'Você está de férias' : s === 'X' ? 'Hoje a empresa não abre' : 'Hoje é sua folga'}</b><p class="note">${s === 'V' ? 'Nos dias de férias não tem batida.' : 'Folga referente à escala 5x2. Se for chamado para trabalhar, a gestão lança as batidas como hora extra.'}</p></div>`;
  } else {
    const at = Ponto.atraso(v, ini);
    const botoes = Ponto.NOMES.map((l, i) => {
      const b = v[i], prox = i === n;
      return `<button type="button" class="bat${prox ? ' prox' : b ? ' feito' : ''}" data-bater="${i}" ${prox ? '' : 'disabled'} aria-label="${prox ? `Bater ${l.toLowerCase()} agora` : `${l}: ${b ? b.hora : 'ainda não'}`}"><span>${l}</span><b class="mono">${b ? b.hora : '--:--'}</b></button>`;
    }).join('');
    const prox = n < 4 ? `Próxima batida: ${Ponto.NOMES[n].toLowerCase()}. Toque no botão azul na hora certa.` : 'Dia completo. Até amanhã.';
    corpo = `<div class="bats">${botoes}</div>${descansoHtml(id)}<p class="note">${prox}${at ? ` Entrada com atraso de <span class="mono">${at}</span> min.` : ''}</p>`;
  }
  const ult = v.filter(Boolean).pop();
  const loc = ult && ult.lat != null ? `Última batida com localização registrada${ult.precisao != null ? ` (cerca de ${ult.precisao} m)` : ''}.` : ult && ult.origem === 'app' ? 'Última batida sem localização: o celular não liberou.' : 'O app pede a localização só no toque do botão e guarda junto da batida, para a gestão conferir.';
  return `<div class="panel ptc"><div class="ptc-top"><div><h2>Bater ponto</h2><p class="mut" style="margin-top:4px">Hoje, ${fmt(fromIso(data))}: ${escalaTxt}</p></div>
   <div class="ptc-rel"><span class="note">Hora de Aracaju (servidor)</span><b class="mono" id="relogio" aria-live="off">${Ponto.horaSegBR(agoraMs())}</b></div></div>
   ${corpo}<p class="ptc-loc">${svg('pin')}<span>${loc} A hora é sempre a do servidor, não a do celular.</span></p></div>`;
}
/* Linhas do dia e dos últimos dias de quem está na escala. */
function batHistorico(id) {
  const ag = agoraPT(), v = Ponto.doDia(PT.batidas, id, ag.data);
  const ajDe = (k, i) => PT.ajustes.filter((a) => String(a.funcionario_id) === String(id) && a.data === k && a.tipo === i).pop();
  const nota = (b, k, i) => (b.ajustado ? (b.origem === 'gestao' ? 'lançada pela gestão' : `ajustada, era ${esc(b.hora_original || (ajDe(k, i) || {}).de || '')}`) : b.lat != null ? 'com localização' : 'sem localização');
  const hojeL = v.map((b, i) => (b ? `<li><span>${Ponto.NOMES[i]}</span><span><b class="mono">${b.hora}</b> <span class="note">${nota(b, ag.data, i)}</span></span></li>` : '')).join('');
  const linhas = [1, 2, 3, 4, 5, 6].map((k) => {
    const d = addD(fromIso(ag.data), -k), kk = iso(d), w = Ponto.doDia(PT.batidas, id, kk), s = Ponto.situacao(E, id, kk, w, ag);
    return `<tr><td class="mono">${WD[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}</td><td class="mono">${w[0] ? w[0].hora : '—'}</td><td class="mono">${w[3] ? w[3].hora : '—'}</td><td><span class="${pillTom[s.tom]}">${esc(s.txt)}</span></td></tr>`;
  }).join('');
  return `<div class="panel"><h2>Hoje</h2>${hojeL ? `<ol class="bat-lista">${hojeL}</ol>` : '<p class="mut" style="margin-top:6px">Nenhuma batida ainda.</p>'}
   <h2 style="margin-top:22px">Últimos dias</h2><div class="tbl-x"><table class="tbl"><thead><tr><th>Dia</th><th>Entrada</th><th>Saída</th><th>Situação</th></tr></thead><tbody>${linhas}</tbody></table></div></div>`;
}
function ponto() {
  if (!PT) return shell('ponto', `<div class="head"><div><h1>Ponto</h1></div></div><div class="panel"><p class="mut">Não deu para carregar o ponto agora. Confira a internet.</p><button class="btn" data-act="recarregar" style="margin-top:12px">Tentar de novo</button></div>`);
  const folhaBtn = podePonto() ? `<button class="btn sm imp" data-act="ponto">${svg('cal')}<span>Folha de ponto</span></button>` : '';
  if (!gestao()) {
    const id = meFid();
    if (!id || !func(id) || !func(id).ativo) return shell('ponto', `<div class="head"><div><h1>Ponto</h1></div></div><div class="panel"><p class="mut">Seu login ainda não está numa turma. Peça para a gestão colocar você na escala.</p></div>`);
    return shell('ponto', `<div class="head"><div><h1>Ponto</h1><p class="mut" style="margin-top:6px">Controle interno das batidas, com a hora do servidor.</p></div>${folhaBtn}</div>
    <div class="pt-grid">${batCard(id)}${batHistorico(id)}</div>`);
  }
  return pontoGestao(folhaBtn);
}
function pontoGestao(folhaBtn) {
  const ag = agoraPT(), dia = UI.pdia || ag.data, ehHoje = dia === ag.data;
  const ajDia = PT.ajustes.filter((a) => a.data === dia);
  const mapa = (b, l) => (b && b.lat != null ? ` <a class="loc" href="https://www.google.com/maps?q=${b.lat},${b.lng}" target="_blank" rel="noopener" aria-label="Ver no mapa onde a ${l} foi batida">${svg('pin')}</a>` : '');
  let trab = 0;
  const linhas = ativos().slice().sort((a, b) => (a.turma === b.turma ? a.nome.localeCompare(b.nome, 'pt-BR') : a.turma < b.turma ? -1 : 1)).map((f) => {
    const v = Ponto.doDia(PT.batidas, f.id, dia), s = E.status(f.id, dia), sit = Ponto.situacao(E, f.id, dia, v, ag);
    if (ehHoje && /^(Trabalhando|No intervalo)/.test(sit.txt)) trab++;
    const [a, b] = E.horario(f.id, dia);
    const esc1 = s === 'V' ? 'férias' : works(s) ? `${a}–${b}` : s === 'X' ? 'fechado' : 'folga';
    const cel = (i) => (v[i] ? `<span class="mono">${v[i].hora}${v[i].ajustado ? '*' : ''}</span>${mapa(v[i], Ponto.NOMES_CURTOS[i])}` : `<span class="mut">${works(s) ? '—' : ''}</span>`);
    const pode = s !== 'V' && dia <= ag.data;
    return `<tr><td class="nm"><span class="dot ${f.turma}"></span> <b>${esc(first(f.nome))}</b></td><td class="mono esc1">${esc1}</td>${[0, 1, 2, 3].map((i) => `<td>${cel(i)}</td>`).join('')}<td><span class="${pillTom[sit.tom]}">${esc(sit.txt)}</span></td><td class="ac">${pode ? `<button class="btn sm" data-ajustar="${f.id}" aria-label="Ajustar o ponto de ${esc(first(f.nome))}">Ajustar</button>` : ''}</td></tr>`;
  }).join('');
  const quando = (x) => Ponto.horaBR(new Date(x));
  const ajLista = ajDia.map((x) => { const f = func(x.funcionario_id); return `<li><b>${esc(first(f ? f.nome : '?'))}</b>, ${Ponto.NOMES_CURTOS[x.tipo]}: <span class="mono">${x.de || 'sem batida'}</span> para <b class="mono">${x.para}</b>. Justificativa: ${esc(x.justificativa)} <span class="note">Feito por ${esc(first(x.feito_por_nome || 'gestão'))} às <span class="mono">${quando(x.feito_em)}</span>${Ponto.dataBR(new Date(x.feito_em)) !== x.data ? ` de ${fmtCurto(fromIso(Ponto.dataBR(new Date(x.feito_em))))}` : ''}.</span></li>`; }).join('');
  const meu = meFid() && func(meFid()) && func(meFid()).ativo ? batCard(meFid()) : '';
  const resumo = ehHoje ? `${trab} ${trab === 1 ? 'pessoa trabalhando' : 'trabalhando'} agora` : 'batidas do dia';
  return shell('ponto', `<div class="head"><div><h1>Ponto da equipe</h1><p class="mut" style="margin-top:6px">${fmt(fromIso(dia))} · ${resumo}</p></div>
   <div class="pt-ctl">${folhaBtn}<div class="pt-nav"><button class="btn sm" data-pdia="-1" aria-label="Dia anterior">‹</button><label class="sr" for="pData">Dia</label><input type="date" id="pData" class="pdata" value="${dia}" max="${ag.data}" data-pdata><button class="btn sm" data-pdia="1" aria-label="Próximo dia" ${ehHoje ? 'disabled' : ''}>›</button><button class="btn sm" data-pdia="0" ${ehHoje ? 'disabled' : ''}>Hoje</button></div></div></div>
  <div class="stack">${meu}
   <div class="panel" style="padding:0"><div class="tbl-x"><table class="tbl pt-eq"><thead><tr><th class="nm">Pessoa</th><th>Escala</th><th>Entrada</th><th>Saída intervalo</th><th>Volta intervalo</th><th>Saída</th><th>Situação</th><th class="ac"><span class="sr">Ação</span></th></tr></thead><tbody>${linhas || '<tr><td colspan="8" class="mut">Ninguém na escala.</td></tr>'}</tbody></table></div>
    <p class="note" style="padding:0 18px 16px">* ajustado pela gestão. O alfinete abre no mapa o lugar da batida, quando o celular liberou a localização.</p></div>
   <div class="panel"><h2>Ajustes registrados</h2>${ajLista ? `<ul class="aj-lista">${ajLista}</ul>` : `<p class="mut" style="margin-top:6px">Nenhum ajuste ${ehHoje ? 'hoje' : 'nesse dia'}. Toque em Ajustar numa linha para corrigir uma batida esquecida ou errada.</p>`}</div>
  </div>`);
}
/* Localização no toque do botão: espera no máximo 8 segundos e segue sem ela se o celular não liberar. */
function pegarLocal() {
  return new Promise((ok) => {
    const geo = navigator.geolocation;
    if (!geo) return ok({});
    let feito = false;
    const fim = (x) => { if (!feito) { feito = true; ok(x); } };
    setTimeout(() => fim({}), 8000);
    try { geo.getCurrentPosition((p) => fim({ lat: p.coords.latitude, lng: p.coords.longitude, precisao: p.coords.accuracy }), () => fim({}), { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }); }
    catch { fim({}); }
  });
}
async function baterPonto(tipo) {
  const loc = await pegarLocal();
  try {
    const r = await api('POST', '/api/ponto/bater', { tipo, ...loc });
    await carregarPonto(); render();
    toast(`${Ponto.NOMES[tipo]} registrada às ${r.hora}${r.local ? '' : ', sem localização'}`);
  } catch (e) {
    if (e.status === 409) await carregarPonto().catch(() => {});
    render(); toast(e.message);
  }
}
/* Relógio da tela e contagem do intervalo: atualiza só o texto, uma vez por segundo. */
function tickPonto() {
  if (!PT) return;
  const r = document.getElementById && document.getElementById('relogio');
  if (r) r.textContent = Ponto.horaSegBR(agoraMs());
  const box = document.getElementById && document.getElementById('descanso');
  if (box) {
    const d = descansoDe(Number(box.dataset.fid));
    if (!d) return;
    const passou = d.restaMs < 0;
    if (passou !== box.classList.contains('passou')) { box.classList.toggle('passou', passou); const l = box.querySelector('.note'); if (l) l.textContent = passou ? 'O intervalo passou de' : 'Intervalo: faltam'; }
    const t = document.getElementById('descTempo'); if (t) t.textContent = Ponto.relogioDe(d.restaMs);
    const b = document.getElementById('descBarra'); if (b) b.style.width = `${Math.min(100, Math.max(0, 100 - (d.restaMs / d.total) * 100)).toFixed(1)}%`;
  }
}
setInterval(tickPonto, 1000);
/* Ajuste da gestão. */
function dialogoAjuste(fid) {
  const f = func(fid), dia = UI.pdia || agoraPT().data, v = Ponto.doDia(PT.batidas, fid, dia), n = Ponto.quantas(v);
  const sel = n < 4 ? n : 3;
  const op = Ponto.NOMES.map((l, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${l} · ${v[i] ? v[i].hora + (v[i].ajustado ? ' (ajustada)' : '') : 'sem batida'}</option>`).join('');
  dialogo(`<h2>Ajustar o ponto de ${esc(first(f.nome))}</h2><p class="mut">${fmt(fromIso(dia))}</p><p class="note">A batida original fica guardada. O ajuste aparece marcado com * na folha de ponto, com a justificativa em Observações.</p>
   <label>Batida<select name="tipo">${op}</select></label><label>Hora certa<input type="time" name="hora" required></label>
   <label>Justificativa (obrigatória)<textarea name="justificativa" rows="3" maxlength="${Ponto.JUST_MAX}" required placeholder="ex.: esqueceu de bater na volta do almoço"></textarea></label>`,
  async (fd) => {
    const b = { funcionario_id: fid, data: dia, tipo: Number(fd.get('tipo')), hora: fd.get('hora'), justificativa: String(fd.get('justificativa') || '').trim() };
    const erro = Ponto.validarAjuste({ v, tipo: b.tipo, hora: b.hora, justificativa: b.justificativa, data: dia, hoje: agoraPT().data, status: E.status(fid, dia) });
    if (erro) throw new Error(erro);
    await api('POST', '/api/ponto/ajuste', b);
    await carregarPonto(); render(); toast(`Ponto de ${first(f.nome)} ajustado`);
  }, 'Salvar ajuste');
}
/* Folha de ponto em PDF (para assinar no gov.br): cada página é uma imagem da folha, em A4. */
const carregarScript = (src) => new Promise((ok, falha) => {
  if (document.querySelector(`script[src="${src}"]`) && (window.jspdf || src.indexOf('jspdf') < 0) && (window.html2canvas || src.indexOf('html2canvas') < 0)) return ok();
  const s = document.createElement('script'); s.src = src; s.onload = () => ok(); s.onerror = () => falha(new Error('Não deu para gerar o PDF agora. Confira a internet e tente de novo.'));
  document.head.appendChild(s);
});
async function folhaPontoHtml(mes, ids, preenchida) {
  const [y, mo] = mes.split('-').map(Number), n = new Date(y, mo, 0).getDate();
  let dados = { batidas: [], ajustes: [] };
  if (preenchida) dados = await api('GET', `/api/ponto?de=${mes}-01&ate=${mes}-${String(n).padStart(2, '0')}${gestao() && ids && ids.length === 1 ? `&funcionario_id=${ids[0]}` : ''}`);
  return Folha.ponto(E, { ano: y, mes: mo - 1, ids, agora: new Date(), versao: VER, quem: ST.me.nome, logo: '/icons/simbolo-claro.webp', preenchida, batidas: dados.batidas, ajustes: dados.ajustes });
}
async function baixarPontoPdf(mes, ids, preenchida) {
  const html = await folhaPontoHtml(mes, ids, preenchida);
  await carregarScript(`/vendor/html2canvas.min.js?v=${VER}`);
  await carregarScript(`/vendor/jspdf.umd.min.js?v=${VER}`);
  const box = document.createElement('div');
  box.className = 'pdf-box'; box.setAttribute('aria-hidden', 'true'); box.innerHTML = html;
  document.body.appendChild(box);
  try {
    await Promise.all([...box.querySelectorAll('img')].map((i) => (i.decode ? i.decode().catch(() => {}) : null)));
    if (document.fonts && document.fonts.ready) await document.fonts.ready.catch(() => {});
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const pags = [...box.querySelectorAll('article.fl')];
    for (let i = 0; i < pags.length; i++) {
      const cv = await window.html2canvas(pags[i], { scale: 2, backgroundColor: '#ffffff', logging: false });
      const r = cv.height / cv.width; let w = 190, h = w * r;
      if (h > 279) { h = 279; w = h / r; }
      if (i) pdf.addPage();
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', (210 - w) / 2, 9, w, h);
    }
    const um = ids && ids.length === 1 && func(ids[0]);
    pdf.save(`folha-de-ponto-${mes}${um ? `-${first(um.nome).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')}` : ''}.pdf`);
  } finally { box.remove(); }
}
/* Depois do PDF: os passos do assinador do gov.br (grátis, sem integração com o app). */
function mostrarAssinador() {
  dialogo(`<h2>PDF da folha baixado</h2><p class="mut">Para assinar de graça pelo gov.br:</p>
   <ol class="passos"><li>Abra o assinador do gov.br e entre com a conta gov.br (nível prata ou ouro).</li><li>Envie o PDF que acabou de baixar.</li><li>Escolha onde a assinatura aparece, na linha do funcionário.</li><li>Confirme com o código que chega no app gov.br.</li><li>Baixe o PDF assinado e mande para a gestão ou para o RH.</li></ol>
   <a class="btn pri" href="https://assinador.iti.br" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none">Abrir o assinador do gov.br</a>`, async () => {}, 'Fechar', { semCancelar: true });
}
function feriadoRow(h, mine, id) {
  const x = fromIso(h.data), cal = `<div class="cal"><span>${MES[x.getMonth()]}</span><b class="mono">${x.getDate()}</b></div>`;
  const rem = `<button class="btn sm ghost" data-delhol="${h.data}" aria-label="Remover ${esc(h.nome)}">Remover</button>`;
  if (h.fechado) {
    const act = mine ? '<span class="note">Empresa fechada</span>' : `<div class="row"><button class="btn sm" data-abrir="${h.data}">Abrir com uma turma</button>${rem}</div>`;
    return `<div class="hol">${cal}<div><b>${esc(h.nome)}</b><br><span class="mut">${WDL[x.getDay()][0].toUpperCase() + WDL[x.getDay()].slice(1)}, feriado ${esc(h.tipo)}. Empresa fechada.</span></div>${act}</div>`;
  }
  const ehVesp = !h.tipo;
  const nomes = E.nomesFeriado(h.data), V = E.vagas();
  const chips = nomes.map((e) => `<span class="chip"><span class="dot ${e.turma}"></span>${esc(first(e.nome))}</span>`).join(' ');
  const quem = `<div class="row who" style="margin-top:6px">${chips || '<span class="note">Ninguém colocou o nome ainda</span>'}</div>`;
  let act;
  if (mine) {
    const s = id ? E.status(id, h.data) : '';
    act = !id ? '' : h.data < iso(hoje()) ? '<span class="note">Esse feriado já passou</span>' : E.semFeriado(id, h.data) !== 'T' ? '<span class="note">Você já está de folga</span>'
      : s === 'Hy' ? `<button class="btn sm ghost" data-hol="${h.data}" data-v="0">Tirar meu nome</button>`
      : E.outraVespera(id, h.data) ? `<span class="trava">${svg('lock')}<span>Você já está na véspera de <span class="mono">${E.outraVespera(id, h.data).slice(8, 10)}/12</span>. Cada pessoa trabalha em uma só.</span></span>`
      : s === 'Hn' ? '<span class="note">Vagas completas</span>'
      : `<button class="btn sm pri" data-hol="${h.data}" data-v="1">Colocar meu nome</button>`;
  } else act = ehVesp ? '' : `<div class="row"><button class="btn sm ghost" data-fechar="${h.data}">Marcar fechado</button>${rem}</div>`;
  const hr = ehVesp ? E.horariosEm(h.data).vespera : E.horariosEm(h.data).especial;
  const sub = `${WDL[x.getDay()][0].toUpperCase() + WDL[x.getDay()].slice(1)}${ehVesp ? '' : `, feriado ${esc(h.tipo)}`}, das <span class="mono">${hr[0]}</span> às <span class="mono">${hr[1]}</span>. <span class="mono">${nomes.length}</span> de <span class="mono">${V}</span> vagas preenchidas.`;
  return `<div class="hol">${cal}<div><b>${esc(h.nome)}</b><br><span class="mut">${sub}</span>${quem}</div>${act}</div>`;
}
/* Folgas do mês de uma pessoa (v0.11.2): total, quantas na semana e quantas no domingo, já com as trocas. */
function folgasNoMes(id, ano, mes) {
  const n = new Date(ano, mes + 1, 0).getDate();
  let sem = 0, dom = 0;
  for (let i = 1; i <= n; i++) { const d = new Date(ano, mes, i); if (E.status(id, d) === 'F') { if (d.getDay() === 0) dom++; else sem++; } }
  return { total: sem + dom, sem, dom };
}
const folgasTxt = (c) => `<span class="mono">${c.total}</span> ${c.total === 1 ? 'folga' : 'folgas'}: <span class="mono">${c.sem}</span> na semana e <span class="mono">${c.dom}</span> no domingo`;
/* Painel com o total de folgas do mês de cada pessoa (Escala, Folgas, Equipe). */
const painelFolgasMes = (ano, mes) => `<div class="panel"><h3>Folgas em ${MESL[mes]}</h3><div class="list" style="margin-top:8px">${ativos().map((f) => `<div class="row sp"><span><span class="dot ${f.turma}"></span> <b>${esc(first(f.nome))}</b></span><span class="mut">${folgasTxt(folgasNoMes(f.id, ano, mes))}</span></div>`).join('') || '<p class="mut">Sem funcionários.</p>'}</div></div>`;
/* Regra das folgas sorteadas (v0.11.0), em frase, para as telas. */
const textoSorteio = () => `Cada pessoa trabalha 5 dias por semana. O domingo é revezado por turma: num domingo a turma A trabalha e a B folga, no seguinte é o contrário. Quem trabalha no domingo tem 2 folgas de segunda a sábado naquela semana, e quem folga no domingo tem 1. O sistema sorteia os dias, sem duas pessoas de folga no mesmo dia. No domingo o horário é das ${H().especial.join(' às ')}, como num dia de trabalho comum. Para mudar uma folga, peça uma troca com alguém da outra turma. Nas vésperas de Natal e Ano Novo (24/12 e 31/12) quem quiser trabalhar coloca o nome, como nos feriados, e o horário é das ${H().vespera.join(' às ')}.`;
/* Folgas sorteadas do mês, semana a semana (dia e quem folga), já com as trocas aprovadas. */
function folgasSorteadas(m) {
  const [y, mo] = m.split('-').map(Number), ini = new Date(y, mo - 1, 1), fim = new Date(y, mo, 0);
  const semanas = [];
  for (let s = monday(ini); s <= fim; s = addD(s, 7)) semanas.push(s);
  const ds = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  return semanas.map((s) => {
    const dom = addD(s, 6), dias = [1, 2, 3, 4, 5, 6].map((i) => addD(s, i - 1));
    const linhas = dias.map((d) => {
      const fol = ativos().filter((f) => E.status(f.id, d) === 'F');
      const k = iso(d), h = E.fer.get(k), fora = d < ini || d > fim;
      const quem = E.fechado(d) ? `<span class="note">${esc(h.nome)}, empresa fechada</span>` : fol.length ? fol.map((f) => `<span class="quem"><span class="dot ${f.turma}"></span><b>${esc(first(f.nome))}</b></span>`).join('') : '<span class="note">Ninguém de folga</span>';
      return `<div class="fdia${fora ? ' fora' : ''}"><div class="cal fd"><span>${ds(d)}</span><b>${WD[d.getDay()]}</b></div><div class="fdia-q">${quem}</div></div>`;
    }).join('');
    return `<div class="fsem"><h3>Semana de ${ds(s)} a ${ds(dom)} <span class="note">· domingo: turma ${E.turmaDomingo(dom)}</span></h3><div class="fdias">${linhas}</div></div>`;
  }).join('');
}
/* ---------- folgas do mês: candidatura e revezamento ---------- */
const nomeMes = (m) => { const [y, mo] = m.split('-').map(Number); return `${MESL[mo - 1]}${y !== hoje().getFullYear() ? ` de ${y}` : ''}`; };
const ORIGEM = { escolha: 'escolheu', gestao: 'gestão', revezamento: 'revezamento', previsao: 'previsão do revezamento', fixa: 'folga fixa' };
function folgasMes(mine, id) {
  const atual = Escala.mesDe(hoje()), meses = [0, 1, 2, 3].map((n) => Escala.mesMais(atual, n));
  if (!meses.includes(UI.mesFolga)) UI.mesFolga = meses[1];
  const m = UI.mesFolga, ehAtual = m === atual, completo = E.completo(m), quadro = E.quadroFolgas(m);
  if (E.mesSorteado(m)) {
    const abasS = `<div class="segc" role="group" aria-label="Mês">${meses.map((x) => `<button data-mesf="${x}" aria-pressed="${x === m}">${MES[Number(x.slice(5)) - 1]}</button>`).join('')}</div>`;
    return `<div class="panel"><div class="row sp"><h2>Folgas de ${nomeMes(m)}</h2>${abasS}</div><div class="row sp" style="margin-top:6px"><span class="chip">Sorteadas pelo sistema</span></div>
     <p class="note" style="margin-top:8px;max-width:70ch">Quem trabalha no domingo tem 2 folgas na semana e quem folga no domingo tem 1, de segunda a sábado, sem duas pessoas de folga no mesmo dia. Para mudar um dia, peça uma troca de folga.</p>
     ${quadro.length ? `<div class="list" style="margin-top:10px">${ativos().map((f) => `<div class="row sp"><span><span class="dot ${f.turma}"></span> <b>${esc(first(f.nome))}</b></span><span class="mut">${folgasTxt(folgasNoMes(f.id, Number(m.slice(0, 4)), Number(m.slice(5)) - 1))}</span></div>`).join('')}</div>${folgasSorteadas(m)}` : '<p class="mut">Ainda não há funcionários na escala.</p>'}</div>`;
  }
  const fixo = (q) => q.origem === 'escolha' || q.origem === 'gestao' || q.origem === 'revezamento';
  const escolheram = quadro.filter(fixo).length, N = quadro.length;
  const meu = id && quadro.find((q) => q.id === id);
  const regra = E.cfg.revezar !== false ? 'o dia do mês anterior anda um (segunda vai para terça, e quinta volta para segunda)' : 'fica o mesmo dia do mês anterior';
  const status = ehAtual ? '<span class="chip">Marcado na escala</span>'
    : completo ? '<span class="chip">Completo · marcado na escala</span>'
    : `<span class="note"><span class="mono">${escolheram}</span> de <span class="mono">${N}</span> com o dia escolhido</span>`;
  const abas = `<div class="segc" role="group" aria-label="Mês">${meses.map((x) => `<button data-mesf="${x}" aria-pressed="${x === m}">${MES[Number(x.slice(5)) - 1]}</button>`).join('')}</div>`;
  const linhas = Escala.DIAS_FOLGA.map((dia) => {
    const q = quadro.find((p) => p.dia === dia), f = q && func(q.id);
    const chip = f ? `<span class="quem"><span class="dot ${f.turma}"></span><b>${esc(first(f.nome))}</b><span class="note">${ORIGEM[q.origem]}</span></span>` : '<span class="note">Livre</span>';
    let act = '';
    if (mine && id && !ehAtual && !completo) {
      if (q && q.id === id && q.origem === 'escolha') act = `<button class="btn sm ghost" data-folga="${dia}" data-v="0">Tirar meu nome</button>`;
      else if (!q || !fixo(q)) act = `<button class="btn sm" data-folga="${dia}" data-v="1">${meu && fixo(meu) ? 'Mudar para este dia' : 'Quero este dia'}</button>`;
    }
    return `<div class="fdia"><div class="cal fd"><span>folga</span><b>${WD[dia]}</b></div><div class="fdia-q"><span class="fdia-d">${WDL[dia][0].toUpperCase() + WDL[dia].slice(1)}</span>${chip}</div>${act}</div>`;
  }).join('');
  let rodape;
  if (ehAtual) rodape = 'O mês já começou e as folgas estão marcadas na escala.';
  else if (completo) rodape = mine ? 'Todo mundo escolheu e o mês está marcado na escala. Para mudar, fale com a gestão.' : 'Todo mundo escolheu e o mês está marcado na escala.';
  else rodape = `Cada dia tem uma vaga. No último dia do mês anterior, quem não escolheu fica com o dia do revezamento: ${regra}. Quando todos escolhem, o mês fecha e entra na escala.`;
  const gest = !mine ? `<div class="gfolga"><h3>Mudar o dia de alguém</h3><div class="gfolga-g">${quadro.map((q) => { const f = func(q.id); return `<label class="gf"><span><span class="dot ${f.turma}"></span> ${esc(first(f.nome))}</span><select data-gfolga="${q.id}" aria-label="Folga de ${esc(f.nome)} em ${nomeMes(m)}">${Escala.DIAS_FOLGA.map((d) => `<option value="${d}" ${q.dia === d ? 'selected' : ''}>${WDL[d]}</option>`).join('')}${!ehAtual && fixo(q) ? '<option value="">Deixar para o revezamento</option>' : ''}</select></label>`; }).join('')}</div><p class="note">Se o dia já for de outra pessoa, as duas trocam.${ehAtual ? ' No mês atual a mudança vale para o mês inteiro.' : ''}</p></div>` : '';
  return `<div class="panel"><div class="row sp"><h2>Folga da semana em ${nomeMes(m)}</h2>${abas}</div><div class="row sp" style="margin-top:6px">${status}</div>
   <div class="fdias">${N ? linhas : '<p class="mut">Ainda não há funcionários na escala.</p>'}</div>
   <p class="note" style="margin-top:10px">${rodape}</p>${gest}</div>`;
}
function feriados() {
  const mine = !gestao(), lim = iso(addD(hoje(), -1)), id = meFid();
  const fut = ST.feriados.filter((h) => h.data >= lim);
  const loc = fut.filter((h) => Escala.categoria(h) === 'local');
  const nac = fut.filter((h) => Escala.categoria(h) === 'nacional');
  const vsp = Escala.vesperasDaVez(ST.vesperas, lim);
  const esp = H().especial.join(' às ');
  const bloco = (titulo, sub, itens, fn) => `<div class="panel"><h2>${titulo}</h2><p class="mut" style="margin-top:4px">${sub}</p><div class="list" style="margin-top:10px">${itens.map(fn).join('') || '<p class="mut">Nenhum à frente.</p>'}</div></div>`;
  return shell('feriados', `<div class="head"><div><h1>Folgas e feriados</h1><p class="mut" style="margin-top:6px;max-width:62ch">${E.mesSorteado(Escala.mesMais(Escala.mesDe(hoje()), 1)) ? `As folgas da semana são sorteadas pelo sistema: quem trabalha no domingo tem 2 e quem folga no domingo tem 1. Nos feriados locais e nas vésperas, quem quiser trabalhar coloca o nome.${mine ? '' : ' Nos nacionais a empresa fecha, e você pode abrir ou fechar cada data.'}` : mine ? `Escolha o dia da sua folga de cada mês. Nos feriados locais e nas vésperas de Natal e Ano Novo, quem quiser trabalhar coloca o nome até completar as vagas.` : `As folgas da semana são escolhidas por mês e o que faltar o sistema completa pelo revezamento. Nos feriados locais e nas vésperas, quem quiser trabalhar coloca o nome. Nos nacionais a empresa fecha, e você pode abrir ou fechar cada data.`}</p></div>${!mine ? '<button class="btn" data-act="addhol">Adicionar feriado</button>' : ''}</div>
  <div class="stack">
   ${folgasMes(mine, id)}
   ${bloco('Vésperas de Natal e Ano Novo', `Em 24/12 e 31/12 quem quiser trabalhar coloca o nome, das ${H().vespera.join(' às ')}, até completar as vagas. Cada pessoa pega só uma das duas.`, vsp, (v) => feriadoRow(v, mine, id))}
   ${bloco('Feriados locais', `Estaduais, municipais e pontos facultativos. Abre com uma turma, das ${esp}.`, loc, (h) => feriadoRow(h, mine, id))}
   ${bloco('Feriados nacionais', 'A empresa não abre, a não ser que a gestão marque aberto.', nac, (h) => feriadoRow(h, mine, id))}
  </div>`);
}
function opcoesTroca(id, tipo, colId) {
  const t = hoje(), dias = [...Array(56)].map((_, i) => addD(t, i + 1));
  const S = (fid, d) => (E.especial(d) ? 'X' : E.semFeriado(fid, d));
  if (tipo === 'folga') {
    const folga = dias.filter((d) => d.getDay() !== 0 && S(id, d) === 'T' && S(colId, d) === 'F');
    // Sua folga que cai numa véspera ou num feriado aberto pode ir para outro dia (o colega folga nela).
    const SC = (fid, d) => (E.especial(d) && !E.temLista(d) ? 'X' : E.semFeriado(fid, d));
    const cobre = dias.filter((d) => d.getDay() !== 0 && SC(id, d) === 'F' && SC(colId, d) === 'T'
      && !(E.temLista(d) && E.nomesFeriado(d).some((f) => f.id === colId)));
    return { folga, cobre };
  }
  const folga = dias.filter((d) => d.getDay() === 0 && S(id, d) === 'T' && S(colId, d) === 'F');
  const cobre = dias.filter((d) => d.getDay() === 0 && S(id, d) === 'F' && S(colId, d) === 'T');
  return { folga, cobre };
}
function trocas() {
  if (gestao()) {
    const ap = ST.trocas.filter((x) => x.etapa === 'gestor'), col = ST.trocas.filter((x) => x.etapa === 'colega'), hist = ST.trocas.filter((x) => !['gestor', 'colega'].includes(x.etapa));
    return shell('trocas', `<div class="head"><div><h1>Aprovações</h1><p class="mut" style="margin-top:6px">Trocas de folga e de domingo passam primeiro pelo colega. Mudança de horário vem direto para cá.</p></div></div>
    <div class="stack">
     <div class="panel"><h2>Esperando você</h2>${ap.length ? `<div class="list" style="margin-top:10px">${ap.map(reqRow).join('')}</div>` : '<p class="mut" style="margin-top:6px">Nenhum pedido esperando.</p>'}</div>
     ${col.length ? `<div class="panel"><h3>Esperando o colega</h3><div class="list" style="margin-top:10px">${col.map(reqRow).join('')}</div></div>` : ''}
     ${hist.length ? `<div class="panel"><h3>Últimos 60 dias</h3><div class="list" style="margin-top:10px">${hist.map(reqRow).join('')}</div></div>` : ''}
    </div>`);
  }
  const id = meFid();
  if (!id) return shell('trocas', '<div class="panel"><p class="mut">Seu login não está ligado a um funcionário. Peça para a gestão ligar.</p></div>');
  const me = func(id), tipo = UI.tipo;
  const outra = ativos().filter((e) => e.turma !== me.turma);
  let form;
  if (tipo === 'horario') {
    const dias = [...Array(30)].map((_, i) => addD(hoje(), i + 1)).filter((d) => works(E.status(id, d)));
    form = `<label>Dia<select name="dia">${dias.map((d) => `<option value="${iso(d)}">${fmt(d)}</option>`).join('')}</select></label>
     <div class="row" style="flex-wrap:nowrap"><label style="flex:1">Entrada<input type="time" name="ini" value="${H()[me.turma][0]}" required></label><label style="flex:1">Saída<input type="time" name="fim" value="${H()[me.turma][1]}" required></label></div>`;
  } else {
    const lista = outra; // troca de folga e de domingo: só com quem é da outra turma
    const col = Number(UI.col) && lista.some((e) => e.id === Number(UI.col)) ? Number(UI.col) : lista[0] && lista[0].id;
    const o = col ? opcoesTroca(id, tipo, col) : { folga: [], cobre: [] };
    const opt = (ds) => ds.length ? ds.map((d) => { const h = E.fer.get(iso(d)) || E.vesp.get(iso(d)); return `<option value="${iso(d)}">${fmt(d)}${h ? `, ${esc(h.nome)}` : ''}</option>`; }).join('') : '<option value="">Nenhum dia possível</option>';
    form = `<label>${tipo === 'domingo' ? 'Quem cobre (da outra turma)' : 'Com quem (da outra turma)'}<select name="para_id" data-col>${lista.map((e) => `<option value="${e.id}" ${e.id === col ? 'selected' : ''}>${esc(e.nome)} · turma ${e.turma}</option>`).join('')}</select></label>
     <label>${tipo === 'domingo' ? 'Domingo que você quer folgar' : 'Dia que você quer folgar'}<select name="dia_folga">${opt(o.folga)}</select></label>
     <label>${tipo === 'domingo' ? 'Domingo que você trabalha no lugar' : 'Dia que você cobre o colega'}<select name="dia_cobre">${opt(o.cobre)}</select></label>`;
  }
  const meus = ST.trocas.filter((x) => x.de_id === id || x.para_id === id);
  return shell('trocas', `<div class="head"><div><h1>Trocas</h1><p class="mut" style="margin-top:6px">Peça para trocar uma folga ou um domingo com alguém da outra turma, ou mudar o horário de um dia. Se a sua folga cair na véspera de Natal ou de Ano Novo, troque com alguém da outra turma para poder colocar o nome na lista.</p></div></div>
  <div class="grid2">
   <form class="panel formg" id="fTroca" novalidate>
    <div class="radio" role="radiogroup" aria-label="Tipo de pedido">${[['folga', 'Trocar folga'], ['domingo', 'Trocar domingo'], ['horario', 'Mudar horário']].map(([v, l]) => `<label><input type="radio" name="tipo" value="${v}" ${tipo === v ? 'checked' : ''}>${l}</label>`).join('')}</div>
    ${form}
    <label>Observação (opcional)<input name="obs" maxlength="200"></label>
    <p class="err" id="trErr" role="alert"></p>
    <button class="btn pri" type="submit">Enviar pedido</button>
   </form>
   <div class="panel"><h2>Seus pedidos</h2>${meus.length ? `<div class="list" style="margin-top:10px">${meus.map(reqRow).join('')}</div>` : '<p class="mut" style="margin-top:6px">Nenhum pedido ainda.</p>'}</div>
  </div>`);
}
/* Equipe: mudança de horário das turmas com data marcada (a escala muda a partir do dia escolhido). */
function painelMudanca() {
  const t = iso(hoje()), futuras = E.periodos.filter((p) => p.desde >= t), seg = iso(addD(monday(hoje()), 7));
  const desc = (p) => ['A', 'B', 'especial', 'vespera'].filter((k) => p[k]).map((k) => `${{ A: 'Turma A', B: 'Turma B', especial: 'Domingo e feriado', vespera: '24/12 e 31/12' }[k]} <span class="mono">${p[k].join('–')}</span>`).join('<br>');
  const lista = futuras.map((p) => `<div class="mud"><div><b>A partir de ${fmt(p.desde)}</b><span class="note">${desc(p)}${p.motivo ? `<br>Motivo: ${esc(p.motivo)}` : ''}</span></div><button class="btn sm ghost" type="button" data-delmud="${p.desde}">Cancelar mudança</button></div>`).join('');
  const h = H(), ex = futuras[0] || {};
  const hrow = (k, l) => `<div class="hrow"><span class="hrow-l">${l}</span><label><span class="sr">${l}, entrada</span><input type="time" name="${k}_ini" value="${(ex[k] || h[k])[0]}"></label><span class="hrow-a" aria-hidden="true">às</span><label><span class="sr">${l}, saída</span><input type="time" name="${k}_fim" value="${(ex[k] || h[k])[1]}"></label></div>`;
  return `<form class="panel formg" id="fMud" novalidate><h2>Mudança de horário com data</h2>
    <p class="note">As turmas trocam de horário a partir do dia escolhido. Os dias antes continuam com o horário antigo, na tela e na folha impressa, e todo mundo vê o aviso no Início até uma semana depois.</p>
    ${lista}
    <label>A partir de<input type="date" name="desde" min="${t}" value="${ex.desde || seg}"></label>
    <div class="hlista">${hrow('A', 'Turma A')}${hrow('B', 'Turma B')}</div>
    <label>Motivo da mudança (opcional)<textarea name="motivo" rows="3" maxlength="400" placeholder="Aparece no aviso do app e nas folhas">${esc(ex.motivo || '')}</textarea></label>
    <p class="err" id="mudErr" role="alert"></p>
    <div><button class="btn" type="submit">Salvar mudança</button></div>
   </form>`;
}
const nDias = (a, b) => Math.round((fromIso(b) - fromIso(a)) / 864e5) + 1;
/* Painel de férias em Equipe: lançar um período (de um dia até outro), ver o que muda e tirar. */
function painelFerias() {
  const t = iso(hoje()), lista = E.ferias.filter((r) => r.fim >= iso(addD(hoje(), -31)) && func(r.funcionario_id));
  const efeito = (r) => {
    const f = func(r.funcionario_id), outra = f.turma === 'A' ? 'B' : 'A', cob = new Map(), baixos = [], im = r.intermediario_id && func(r.intermediario_id);
    let nInt = 0;
    for (let d = fromIso(r.inicio); iso(d) <= r.fim; d = addD(d, 1)) {
      for (const [id, tu] of E.coberturaFerias(d)) if (tu === f.turma) cob.set(id, (cob.get(id) || 0) + 1);
      if (im && works(E.status(im.id, d)) && E.intermediario(im.id, d) && !E.cobre(im.id, d)) nInt++;
      const cb = E.cobertura(d);
      if (cb.baixa || cb.falta) baixos.push(d);
    }
    const partes = [];
    if (im && r.inter) partes.push(`${esc(first(im.nome))} faz o horário intermediário, das <span class="mono">${r.inter[0]}</span> às <span class="mono">${r.inter[1]}</span>, em <span class="mono">${nInt}</span> ${nInt === 1 ? 'dia' : 'dias'} de segunda a sábado.`);
    if (cob.size) partes.push(`Nos dias em que a turma ${f.turma} fica sem ninguém, ${[...cob].map(([id, n]) => `${esc(first(func(id).nome))} cobre <span class="mono">${n}</span> ${n > 1 ? 'dias' : 'dia'}`).join(' e ')} no horário da turma ${f.turma}.`);
    else if (!im) partes.push(`Sem substituto: ninguém da turma ${outra} muda de horário.`);
    if (im && !r.inter) partes.push(`Nos outros dias ${esc(first(im.nome))} fica no horário da turma ${im.turma}.`);
    if (baixos.length) partes.push(`Precisa de folguista: ${baixos.slice(0, 6).map((d) => `<span class="mono">${fmtCurto(d)}</span>${d.getDay() === 0 ? ' (domingo)' : ''}`).join(', ')}${baixos.length > 6 ? ` e mais ${baixos.length - 6}` : ''}.`);
    return partes.join(' ');
  };
  const linha = (r) => {
    const f = func(r.funcionario_id), agora = r.inicio <= t && r.fim >= t, passou = r.fim < t;
    return `<div class="mud fer"><div><b>${esc(f.nome)}, de ${fmt(r.inicio)} a ${fmt(r.fim)}</b><span class="note"><span class="mono">${nDias(r.inicio, r.fim)}</span> dias${agora ? ', em andamento' : passou ? ', já terminou' : ''}. ${passou ? '' : efeito(r)}</span></div>${passou ? '' : `<button class="btn sm ghost" type="button" data-delferias="${r.id}" data-nome="${esc(first(f.nome))}">Tirar férias</button>`}</div>`;
  };
  return `<form class="panel formg" id="fFerias" novalidate><h2>Férias</h2>
    <p class="note">Nos dias de férias a pessoa sai da escala, da folha impressa e da folha de ponto. As folgas dos outros continuam uma por dia, e uma pessoa da outra turma substitui quem ficou na turma no dia da folga. Tirar as férias devolve a escala como era.</p>
    ${lista.map(linha).join('')}
    <label>Funcionário<select name="funcionario_id" required><option value="">Escolha</option>${ativos().map((f) => `<option value="${f.id}">${esc(f.nome)}, turma ${f.turma}</option>`).join('')}</select></label>
    <div class="fer-datas"><label>Primeiro dia<input type="date" name="inicio" min="${t}" required></label><label>Último dia<input type="date" name="fim" min="${t}" required></label></div>
    <label>Quem substitui na folga de quem ficou na turma<select name="intermediario_id"><option value="">Escolha quem substitui</option>${ativos().map((f) => `<option value="${f.id}">${esc(f.nome)}, turma ${f.turma}</option>`).join('')}<option value="0">Ninguém</option></select></label>
    <label class="check"><input type="checkbox" name="inter"><span><b>Horário intermediário nos outros dias</b><span class="note" style="display:block">Deixe desmarcado para a pessoa ficar no horário da turma dela fora do dia da folga.</span></span></label>
    <div class="hrow fer-int"><span class="hrow-l">Horário intermediário, das</span><label><span class="sr">Entrada</span><input type="time" name="inter_ini" value="13:00"></label><span class="hrow-a" aria-hidden="true">às</span><label><span class="sr">Saída</span><input type="time" name="inter_fim" value="19:00"></label></div>
    <p class="note">Quem substitui é da outra turma. No dia em que a turma de quem saiu fica sem ninguém (a folga de quem ficou), faz o horário dessa turma: turma A das <span class="mono">${H().A[0]}</span> às <span class="mono">${H().A[1]}</span>, turma B das <span class="mono">${H().B[0]}</span> às <span class="mono">${H().B[1]}</span>. O intermediário segue a mesma carga de ${cargaTxt()}, das <span class="mono">13:00</span> às <span class="mono">19:00</span>. Domingo, feriado e véspera seguem o horário próprio, e a folga dela não muda.</p>
    <p class="err" id="ferErr" role="alert"></p>
    <div><button class="btn" type="submit">Lançar férias</button></div>
   </form>`;
}
function equipe() {
  if (!gestao()) return nao();
  const h = H(), mes = hoje(), ate = addD(hoje(), 60), proxMud = E.periodos.find((p) => p.desde > iso(hoje()));
  // Todo mundo que pode trabalhar: funcionários cadastrados (ativos ou não) e logins de funcionário ainda sem turma.
  const pessoas = [...ST.funcionarios.map((e) => ({ k: `f${e.id}`, nome: e.nome, f: e })), ...(ST.contas || []).map((u) => ({ k: `u${u.id}`, nome: u.nome, f: null }))]
    .sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
  const atual = (f) => (f && f.ativo ? f.turma : '');
  const linha = ({ k, nome, f }) => {
    const t = atual(f), sub = f ? (f.ativo ? (E.mesSorteado(Escala.mesDe(mes)) ? `Folgas em ${MESL[mes.getMonth()]}: ${folgasNoMes(f.id, mes.getFullYear(), mes.getMonth()).total}` : `Folga de ${MESL[mes.getMonth()]}: ${WDL[E.folgasDoMes(Escala.mesDe(mes)).get(String(f.id))] || 'sem dia'} · ${folgasNoMes(f.id, mes.getFullYear(), mes.getMonth()).total} no mês`) : 'Fora da escala') : 'Login novo, ainda sem turma';
    const op = [['A', 'Turma A'], ['B', 'Turma B'], ['', 'Fora']].map(([v, l]) => `<label><input type="radio" name="t_${k}" value="${v}" ${t === v ? 'checked' : ''}><span>${l}</span></label>`).join('');
    return `<div class="pess"><div class="pess-n"><span class="dot ${t || 'X'}"></span><div><b>${esc(nome)}</b><span class="note">${sub}</span></div></div>
     <div class="seg3" role="radiogroup" aria-label="Turma de ${esc(nome)}">${op}</div>
     ${f && f.ativo ? `<button class="btn sm ghost" type="button" data-edfunc="${f.id}">Editar</button>` : '<span></span>'}</div>`;
  };
  const turma = (t) => `<div class="tcard t${t}"><span class="dot ${t}"></span><div><b>Turma ${t}</b><span class="note">${hTurmaEm(t, hoje(), ate)}</span></div><span class="note">${ativos().filter((e) => e.turma === t).length} na turma</span></div>`;
  const hrow = (k, l, nome = k) => `<div class="hrow"><span class="hrow-l">${l}</span><label><span class="sr">${l}, entrada</span><input type="time" name="${nome}_ini" value="${h[k][0]}"></label><span class="hrow-a" aria-hidden="true">às</span><label><span class="sr">${l}, saída</span><input type="time" name="${nome}_fim" value="${h[k][1]}"></label></div>`;
  return shell('equipe', `<div class="head"><div><h1>Equipe e regras</h1><p class="mut" style="margin-top:6px;max-width:62ch">Quem está em cada turma, os horários e as regras da escala. O que você salva aqui vale para a escala inteira.</p></div><button class="btn pri" data-act="novofunc">Novo funcionário</button></div>
  <div class="stack">
   <form class="panel" id="fTurmas" novalidate>
    <h2>Turmas</h2><div class="tcards">${turma('A')}${turma('B')}</div>
    <p class="note" style="margin:10px 0 4px">Escolha a turma de cada pessoa. Quem entra agora fica com o primeiro dia de folga livre do mês, e você muda em <a href="#feriados">Folgas</a>. Quem fica em "Fora" sai da escala.</p>
    <div class="pess-lista">${pessoas.map(linha).join('') || '<p class="mut">Nenhum funcionário ainda. Crie os logins com o papel Funcionário em Usuários.</p>'}</div>
    <p class="err" id="turErr" role="alert"></p>
    <button class="btn pri" type="submit">Salvar turmas</button>
   </form>
   <div class="grid2">
    <form class="panel formg" id="fHor"><h2>Horários e regras</h2><p class="note">${proxMud ? `Horário que vale até ${fmtCurto(addD(fromIso(proxMud.desde), -1))}. O horário novo de ${fmtCurto(proxMud.desde)} fica na mudança com data.` : 'Horário que vale hoje. Para mudar a partir de um dia, use a mudança com data.'}</p>
     <div class="hlista">${hrow('A', 'Turma A')}${hrow('B', 'Turma B')}${hrow('especial', 'Domingo e feriado')}${hrow('vespera', '24/12 e 31/12')}</div>
     <label>Turma no domingo desta semana<select name="tdom">${['A', 'B'].map((t) => `<option value="${t}" ${E.turmaDomingo(addD(monday(hoje()), 6)) === t ? 'selected' : ''}>Turma ${t}</option>`).join('')}</select></label>
     <label>Intervalo do ponto (minutos)<input type="number" name="ponto_intervalo" min="15" max="180" step="5" value="${Ponto.intervaloMin(E.cfg)}" inputmode="numeric"><span class="note">Tempo da contagem que aparece para o funcionário depois da saída para o intervalo.</span></label>
     ${(() => { const lst = Array.isArray(E.cfg.inter_folga) ? E.cfg.inter_folga : E.cfg.inter_folga ? [E.cfg.inter_folga] : [];
       const op = (sel) => ativos().map((f) => `<option value="${f.id}" ${String(sel) === String(f.id) ? 'selected' : ''}>${esc(f.nome)}, turma ${f.turma}</option>`).join('');
       // Uma caixa por regra gravada e mais uma vazia para criar outra (v0.10.4).
       return lst.concat([{}]).map((g, i) => `<fieldset class="opc"><legend>Horário intermediário na folga${lst.length ? ` (regra ${i + 1})` : ''}</legend>
      <label>Fica no intermediário<select name="if_quem_${i}"><option value="">${i < lst.length ? 'Ninguém (apagar a regra)' : 'Escolha quem (nova regra)'}</option>${op(g.quem)}</select></label>
      <div class="if-de"><span class="hrow-l">Quando folgar</span>${ativos().map((f) => `<label class="check"><input type="checkbox" name="if_de_${i}" value="${f.id}" ${(Array.isArray(g.de) ? g.de : [g.de]).map(String).includes(String(f.id)) ? 'checked' : ''}><span>${esc(f.nome)}, turma ${f.turma}</span></label>`).join('')}</div>
      <div class="hrow"><span class="hrow-l">Das</span><label><span class="sr">Entrada</span><input type="time" name="if_ini_${i}" value="${esc(g.ini || '13:00')}"></label><span class="hrow-a" aria-hidden="true">às</span><label><span class="sr">Saída</span><input type="time" name="if_fim_${i}" value="${esc(g.fim || '19:00')}"></label></div>
      <span class="note">${g.desde ? `Valendo desde ${fmtCurto(g.desde)}. ` : ''}Vale nos dias de segunda a sábado em que a pessoa marcada folga. Domingo, feriado, véspera e férias seguem as regras deles.</span></fieldset>`).join('')
         + `<input type="hidden" name="if_n" value="${lst.length + 1}">`; })()}
     ${E.mesSorteado(Escala.mesMais(Escala.mesDe(hoje()), 1)) ? '' : `<label class="check"><input type="checkbox" name="revezar" ${E.cfg.revezar !== false ? 'checked' : ''}><span><b>Revezar as folgas todo mês</b><span class="note" style="display:block">Quem não escolher o dia fica com o dia seguinte ao do mês anterior. Desmarcado, repete o mesmo dia.</span></span></label>`}
     <p class="err" id="horErr" role="alert"></p>
     <div><button class="btn" type="submit">Salvar horários e regras</button></div>
    </form>
    ${painelMudanca()}
   </div>
   ${painelFerias()}
   ${E.mesSorteado(Escala.mesDe(mes)) ? '' : `<div class="panel"><h2>Domingos extras em ${MESL[mes.getMonth()]}</h2><p class="note" style="margin:4px 0 10px">Para lançar como extra na folha de pagamento. Já conta as trocas aprovadas.</p><div class="extras">${ativos().map((e) => `<div><span><span class="dot ${e.turma}"></span> ${esc(first(e.nome))}</span><b class="mono">${E.extras(e.id, mes.getFullYear(), mes.getMonth())}</b></div>`).join('') || '<p class="mut">Sem funcionários.</p>'}</div></div>`}
   <div class="panel"><h2>Cobertura das próximas duas semanas</h2><p class="note" style="margin:4px 0 10px">Número em vermelho mostra dia com gente de menos.</p>${board(monday(hoje()), 14, true)}</div>
  </div>`);
}
function usuarios() {
  if (papel() !== 'master') return nao();
  const us = USERS || [];
  return shell('usuarios', `<div class="head"><div><h1>Usuários</h1><p class="mut" style="margin-top:6px">Login com nome de usuário ou e-mail. O e-mail é opcional e não precisa de confirmação.</p></div><button class="btn pri" data-act="novouser">Novo usuário</button></div>
  <div class="panel"><div class="ulista">${us.map((u) => `<div class="urow"><div><b>${esc(u.nome)}</b>${u.ativo ? '' : ' <span class="tag-bloq">Bloqueado</span>'}<span class="note">${PAPEL[u.papel]}, usuário <span class="mono">${esc(u.login)}</span>${u.email ? `, e-mail ${esc(u.email)}` : ''}${u.funcionario_id && func(u.funcionario_id) ? `, na escala como ${esc(first(func(u.funcionario_id).nome))}` : ''}${u.duas_etapas && u.papel !== 'funcionario' ? ', duas etapas ligadas' : ''}</span></div>${u.id === ST.me.id ? '<span class="note">Você</span>' : `<div class="row"><button class="btn sm" data-reset="${u.id}">Redefinir senha</button>${u.duas_etapas && u.papel !== 'funcionario' ? `<button class="btn sm" data-zerar="${u.id}">Zerar duas etapas</button>` : ''}<button class="btn sm ghost" data-ativo="${u.id}" data-v="${u.ativo ? 0 : 1}">${u.ativo ? 'Bloquear' : 'Desbloquear'}</button></div>`}</div>`).join('')}</div></div>`);
}
function conta() {
  return shell('conta', `<div class="head"><div><h1>Minha conta</h1><p class="mut mono" style="margin-top:6px">@${esc(ST.me.login)}${ST.me.email ? ` · ${esc(ST.me.email)}` : ''}</p></div></div>
  <form class="panel formg" id="fSenha" style="max-width:460px" novalidate><h3>Trocar senha</h3>
   <label>Senha atual<input type="password" name="atual" autocomplete="current-password" required></label>
   <label>Nova senha<input type="password" name="nova" autocomplete="new-password" minlength="6" required></label>
   <label>Confirmar nova senha<input type="password" name="confirmar" autocomplete="new-password" minlength="6" required></label>
   <p class="err" id="senhaErr" role="alert"></p>
   <div><button class="btn pri" type="submit">Salvar senha</button></div>
  </form>
  ${gestao() ? '<div class="panel formg" style="max-width:460px;margin-top:16px"><div class="row sp"><h3>Duas etapas</h3><span class="chip" id="deTag"></span></div><div id="deInfo" class="formg"><div class="skel" style="height:56px"></div></div></div>' : ''}
  <div class="panel conta-s" style="max-width:460px;margin-top:16px"><div><b>${esc(ST.me.nome)}</b><span class="note">${PAPEL[papel()]}</span></div><button class="btn" data-act="sair">Sair da conta</button></div>
  <p class="sig" style="margin-top:16px">${SIG}<br><span class="mono">${VER}</span></p>`);
}
function nao() {
  const corpo = `<div class="solo" style="min-height:60vh"><div class="card" style="text-align:center">
   <svg width="120" height="64" viewBox="0 0 120 64" aria-hidden="true"><g>${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${4 + i * 16.5}" y="10" width="13" height="44" rx="3" fill="${i === 3 ? 'none' : 'var(--sf2)'}" stroke="var(--line)" ${i === 3 ? 'stroke-dasharray="3 3"' : ''}/>`).join('')}</g></svg>
   <h1 style="font-size:24px;margin-top:10px">Esse dia não está na escala</h1><p class="mut" style="margin-top:8px">A página que você abriu não existe ou mudou de lugar.</p>
   <a class="btn pri" href="#inicio" style="display:inline-flex;align-items:center;text-decoration:none;margin-top:18px">Voltar para o início</a></div></div>`;
  return ST ? shell('', corpo) : corpo;
}
function erro(msg) {
  return `<div class="solo"><div class="card"><div class="row" style="margin-bottom:14px">${logo}<strong>Escala 5x2</strong></div>
   <h1 style="font-size:24px">A escala não carregou</h1><p class="mut" style="margin-top:8px">${esc(msg || 'Algo deu errado do nosso lado.')} Seus dados estão salvos.</p>
   <div class="row" style="margin-top:18px"><button class="btn pri" data-act="recarregar">Tentar de novo</button></div>
   <div class="ver">${SIG}<br><span class="mono">${VER}</span></div></div></div>`;
}

/* ---------- render ---------- */
const ROUTES = { inicio, ponto, escala, feriados, trocas, equipe, usuarios, conta };
let carregando = null;
async function render() {
  const r = (location.hash || '#inicio').slice(1) || 'inicio';
  const app = $('#app');
  if (r === 'login') {
    app.innerHTML = login(); tsPintar();
    setTimeout(() => { const i = $('#fLogin [name=login]') || $('#fCodigo [name=codigo]') || $('#ativarIn'); if (i) i.focus(); }, 0);
    if (ETAPA === 'cadastrar' && !CAD) iniciarCadastro('login');
    // Página recarregada entre a senha e o código (ida ao autenticador): volta para o passo certo.
    if (!ETAPA && !ETAPA_VISTA) {
      ETAPA_VISTA = true;
      api('GET', '/api/etapa').then((x) => { if (x.etapa && !ETAPA && location.hash === '#login' && !($('#fLogin [name=login]') || {}).value) { ETAPA = x.etapa; render(); } }).catch(() => {});
    }
    return;
  }
  if (r === 'novasenha') {
    if (!TROCAR) { go('inicio'); return; }
    app.innerHTML = novaSenha(); tsPintar(); setTimeout(() => { const i = $('#fNovaSenha [name=nova]'); if (i) i.focus(); }, 0); return;
  }
  if (!ST) {
    try { carregando = carregando || carregar(); await carregando; }
    catch (e) { carregando = null; if (!ST && !e.trocar && location.hash !== '#login' && location.hash !== '#novasenha') app.innerHTML = erro(e.message); return; }
    carregando = null;
  }
  // Ponto: carrega as batidas antes de montar a tela (rota Ponto e Início de quem está na escala).
  if (r === 'ponto' || (r === 'inicio' && !gestao() && meFid())) {
    try { await carregarPonto(); } catch (e) { if (e.trocar) return; if (r === 'ponto') PT = null; }
  }
  // Enquanto carregava, a pessoa pode ter ido para outra tela: quem desenha é o render dessa outra tela.
  if (((location.hash || '#inicio').slice(1) || 'inicio') !== r) return;
  app.innerHTML = (ROUTES[r] || nao)();
  tsPintar();
  if (r === 'conta' && gestao()) preencherDuasEtapas();
  window.scrollTo(0, 0);
  mostrarHoje();
}
/* Quadro do mês rola de lado: deixa o dia de hoje à vista, logo depois da coluna dos nomes. */
function mostrarHoje() {
  document.querySelectorAll('.board').forEach((bd) => {
    const hj = bd.querySelector && bd.querySelector('th.b-hoje'), nm = bd.querySelector && bd.querySelector('th.nm');
    if (!hj || !nm || bd.scrollWidth <= bd.clientWidth) return;
    bd.scrollLeft = Math.max(0, hj.offsetLeft - nm.offsetWidth - hj.offsetWidth * 2);
  });
}
async function recarregar() { await carregar(); render(); }
async function acao(fn, ok) {
  try { await fn(); await recarregar(); if (ok) toast(ok); }
  catch (e) { toast(e.message); }
}

/* ---------- diálogos ---------- */
function dialogo(html, onSubmit, ok = 'Salvar', o = {}) {
  const d = $('#dlg');
  // o.semCancelar: só o botão principal. o.extra: { v, l } segundo botão (o valor chega em onSubmit).
  d.innerHTML = `<form method="dialog" class="formg" novalidate>${html}<p class="err" role="alert"></p><div class="row" style="justify-content:flex-end">${o.semCancelar ? '' : '<button class="btn" value="cancel" formnovalidate>Cancelar</button>'}${o.extra ? `<button class="btn" value="${esc(o.extra.v)}">${esc(o.extra.l)}</button>` : ''}<button class="btn pri" value="ok">${esc(ok)}</button></div></form>`;
  const f = d.querySelector('form');
  f.addEventListener('submit', async (ev) => {
    if (ev.submitter && ev.submitter.value === 'cancel') return;
    ev.preventDefault();
    const bts = f.querySelectorAll('button'); bts.forEach((b) => { b.disabled = true; });
    try { await onSubmit(new FormData(f), ev.submitter ? ev.submitter.value : 'ok'); d.close(); }
    catch (e) { f.querySelector('.err').textContent = e.message; }
    finally { bts.forEach((b) => { b.disabled = false; }); }
  });
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  const i = f.querySelector('input,select'); if (i) i.focus();
}
const selTurma = (v) => `<select name="turma">${['A', 'B'].map((t) => `<option value="${t}" ${v === t ? 'selected' : ''}>Turma ${t} · ${hTurma(t)}</option>`).join('')}</select>`;

/* ---------- eventos ---------- */
document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('button,a'); if (!t) return;
  const d = t.dataset;
  if (d.act === 'sair') { await api('POST', '/api/logout').catch(() => {}); ST = null; TROCAR = false; ETAPA = null; CAD = null; go('login'); return; }
  if (d.act === 'voltar-senha') { ETAPA = null; CAD = null; RESERVA = false; api('POST', '/api/logout').catch(() => {}); render(); return; }
  if (d.act === 'reserva') { RESERVA = !RESERVA; render(); return; }
  if (d.act === 'copiar-chave') { copiar(CAD.dados.chave, 'Chave copiada. No autenticador, escolha inserir chave de configuração.'); return; }
  if (d.act === 'copiar-reserva') { copiar(`Escala 5x2 — códigos de reserva\n${CAD.reserva.join('\n')}`, 'Códigos copiados.'); return; }
  if (d.act === 'cad-fechar') { CAD = null; $('#dlg').close(); return; }
  if (d.act === 'guardei') {
    const c = CAD; CAD = null;
    if (c.ctx === 'conta') { $('#dlg').close(); toast('Duas etapas ligadas. Os outros aparelhos vão pedir para entrar de novo.'); if (location.hash === '#conta') preencherDuasEtapas(); return; }
    ETAPA = null;
    if (c.trocar) { TROCAR = true; go('novasenha'); return; }
    entrarComOnda(); return;
  }
  if (d.act === 'de-abrir') {
    const pedeCodigo = UI.de && UI.de.ativo && UI.de.modo !== 'desligada';
    dialogo(`<h2>${UI.de && UI.de.ativo ? 'Cadastrar de novo' : 'Ligar duas etapas'}</h2><p class="note">${UI.de && UI.de.ativo ? 'O celular atual continua valendo até você confirmar o novo. Os códigos de reserva também são trocados.' : 'Você vai precisar do Google Authenticator instalado no celular.'}</p>
     <label>Sua senha<input name="senha" type="password" autocomplete="current-password" required></label>
     ${pedeCodigo ? '<label>Código atual<input name="codigo" autocomplete="one-time-code" maxlength="14" spellcheck="false" required><span class="note">Do Google Authenticator ou um código de reserva.</span></label>' : ''}`,
      async (fd) => { await iniciarCadastro('conta', { senha: fd.get('senha'), codigo: fd.get('codigo') || undefined }); setTimeout(abrirCadastroConta, 0); }, 'Continuar');
    return;
  }
  if (d.zerar) {
    const u = (USERS || []).find((x) => x.id === Number(d.zerar));
    dialogo(`<h2>Zerar duas etapas${u ? ` de ${esc(first(u.nome))}` : ''}</h2><p>O autenticador e os códigos de reserva dessa pessoa deixam de valer, e ela sai do app nos aparelhos abertos.</p><p class="note">Use quando ela perder o celular e os códigos. Ela cadastra um celular novo no próximo login (se a exigência estiver ligada) ou em Conta.</p>`,
      async () => { await api('PUT', `/api/usuarios/${d.zerar}`, { zerar_duas_etapas: true }); await recarregar(); toast('Duas etapas zeradas'); }, 'Zerar');
    return;
  }
  if (d.act === 'tema') { const e = temaAtual() !== 'dark'; setTema(e ? 'dark' : 'light'); tsAnimar(e); return; }
  if (d.act === 'recarregar') { ST = null; render(); return; }
  if (d.dia) {
    UI.dia = UI.dia || {}; UI.dia[d.sem] = d.dia;
    const box = t.closest('.semana'); if (!box) return;
    box.querySelectorAll('.day').forEach((b) => b.setAttribute('aria-pressed', b === t ? 'true' : 'false'));
    const info = box.querySelector('.day-info');
    if (info) { info.innerHTML = diaInfo(Number(box.dataset.fid), diaDados(Number(box.dataset.fid), fromIso(d.dia))); info.classList.remove('troca'); void info.offsetWidth; info.classList.add('troca'); }
    return;
  }
  if (d.act === 'ponto') {
    const atual = Escala.mesDe(hoje()), base = Escala.mesDe(location.hash === '#escala' ? mesImpressao() : hoje());
    const meses = [-2, -1, 0, 1, 2, 3].map((n) => Escala.mesMais(atual, n));
    if (!meses.includes(base)) meses.push(base);
    const nomeM = (m) => { const [y, mo] = m.split('-').map(Number); return `${MESL[mo - 1]} de ${y}`; };
    const pessoas = gestao() ? `<label>Funcionário<select name="quem"><option value="">Todos, uma folha por pessoa</option>${ativos().map((f) => `<option value="${f.id}">${esc(f.nome)}</option>`).join('')}</select></label>` : `<p class="note">Folha de ${esc(func(meFid()).nome)}.</p>`;
    dialogo(`<h2>Folha de ponto</h2><label>Mês<select name="mes">${meses.sort().map((m) => `<option value="${m}" ${m === base ? 'selected' : ''}>${nomeM(m)}</option>`).join('')}</select></label>${pessoas}
     <fieldset class="opc"><legend>Horários</legend><label class="check"><input type="radio" name="pre" value="1" checked><span><b>Preenchida com as batidas do app</b><span class="note" style="display:block">Ajustes da gestão saem com * e a justificativa em Observações.</span></span></label><label class="check"><input type="radio" name="pre" value="0"><span><b>Em branco</b><span class="note" style="display:block">Para preencher à mão.</span></span></label></fieldset>
     <p class="note">Uma página A4 por pessoa, com a escala de cada dia, as folgas da escala 5x2 e as férias. Baixar PDF gera o arquivo para assinar no gov.br.</p>`,
      async (fd, bt) => {
        const quem = gestao() ? fd.get('quem') : String(meFid()), ids = quem ? [quem] : null, pre = fd.get('pre') !== '0', mes = fd.get('mes');
        if (bt === 'pdf') { await baixarPontoPdf(mes, ids, pre); setTimeout(mostrarAssinador, 30); return; }
        const html = await folhaPontoHtml(mes, ids, pre);
        setTimeout(() => imprimirPonto(html).catch(() => toast('Não deu para abrir a impressão. Tente de novo.')), 50);
      }, 'Imprimir', { extra: { v: 'pdf', l: 'Baixar PDF' } });
    return;
  }
  if (d.bater !== undefined) { document.querySelectorAll('[data-bater]').forEach((b) => { b.disabled = true; }); baterPonto(Number(d.bater)); return; }
  if (d.ajustar) { dialogoAjuste(Number(d.ajustar)); return; }
  if (d.pdia !== undefined) {
    const n = Number(d.pdia), h = agoraPT().data, at = UI.pdia || h;
    UI.pdia = n === 0 ? h : iso(addD(fromIso(at), n));
    if (UI.pdia > h) UI.pdia = h;
    render(); return;
  }
  if (d.delferias) { if (confirm(`Tirar as férias de ${d.nome}? A escala volta a ser como antes nesses dias.`)) acao(() => api('DELETE', `/api/ferias/${d.delferias}`), `Férias de ${d.nome} retiradas`); return; }
  if (d.act === 'imprimir') { imprimir().catch(() => toast('Não deu para abrir a impressão. Tente de novo.')); return; }
  if (d.view) { UI.view = d.view; render(); return; }
  if (d.nav !== undefined) { const n = Number(d.nav); UI.anchor = n === 0 ? monday(hoje()) : UI.view === 'semana' ? addD(UI.anchor, 7 * n) : new Date(UI.anchor.getFullYear(), UI.anchor.getMonth() + n, 1); render(); return; }
  if (d.hol) { acao(() => api('POST', '/api/escolhas', { data: d.hol, vai: d.v === '1' }), d.v === '1' ? 'Seu nome está na lista' : 'Seu nome saiu da lista'); return; }
  if (d.fechar) { if (confirm('Marcar que a empresa não abre nesse feriado? Os nomes da lista saem.')) acao(() => api('PUT', `/api/feriados/${d.fechar}/fechado`, { fechado: true }), 'Feriado marcado como fechado'); return; }
  if (d.abrir) { acao(() => api('PUT', `/api/feriados/${d.abrir}/fechado`, { fechado: false }), 'Feriado aberto com uma turma'); return; }
  if (d.mesf) { UI.mesFolga = d.mesf; render(); return; }
  if (d.folga) {
    const m = UI.mesFolga;
    t.disabled = true;
    acao(async () => { const r = await api('POST', '/api/folgas', { mes: m, dia: d.v === '1' ? Number(d.folga) : null }); if (r.completo) setTimeout(() => toast(`Todo mundo escolheu: ${nomeMes(m)} está marcado na escala`), 2700); },
      d.v === '1' ? `Sua folga de ${nomeMes(m)}: ${WDL[d.folga]}` : 'Seu nome saiu desse dia');
    return;
  }
  if (d.tr) { const msg = { aceitar: 'Você aceitou. Agora vai para a gestão aprovar.', recusar: 'Pedido recusado', aprovar: 'Aprovado e lançado na escala', cancelar: 'Pedido cancelado' }[d.tr]; t.disabled = true; acao(() => api('POST', `/api/trocas/${d.id}/${d.tr}`), msg); return; }
  if (d.delmud) { if (confirm('Cancelar a mudança de horário? A escala segue com o horário de hoje.')) acao(() => api('PUT', '/api/config', { mudanca: { desde: d.delmud, remover: true } }), 'Mudança de horário cancelada'); return; }
  if (d.delhol) { if (confirm('Remover este feriado da escala?')) acao(() => api('DELETE', `/api/feriados/${d.delhol}`), 'Feriado removido'); return; }
  if (d.act === 'addhol') {
    dialogo(`<h2>Adicionar feriado</h2><label>Data<input type="date" name="data" required></label><label>Nome<input name="nome" maxlength="80" required></label><label>Tipo<select name="tipo"><option>nacional</option><option>estadual</option><option>municipal</option><option>ponto facultativo</option></select></label><p class="note">Nacional entra com a empresa fechada. Os outros abrem com uma turma. Depois você pode mudar na lista.</p>`,
      async (fd) => { await api('POST', '/api/feriados', Object.fromEntries(fd)); await recarregar(); toast('Feriado adicionado'); });
    return;
  }
  if (d.act === 'novofunc') {
    dialogo(`<h2>Novo funcionário</h2><label>Nome<input name="nome" required></label><label>Turma${selTurma('A')}</label><p class="note">A folga da semana fica com o primeiro dia livre do mês. Você muda em Folgas.</p>
     <h3 style="margin-top:6px">Login</h3><label>Usuário<input name="login" autocapitalize="none" spellcheck="false" placeholder="ex.: ana.souza"></label><label>E-mail (opcional)<input name="email" type="email"></label><label>Senha inicial<input name="senha" type="text" minlength="6"></label>`,
      async (fd) => { const b = Object.fromEntries(fd); if (!b.login) { delete b.login; delete b.senha; delete b.email; } await api('POST', '/api/funcionarios', b); await recarregar(); toast('Funcionário cadastrado'); });
    return;
  }
  if (d.edfunc) {
    const f = func(d.edfunc);
    dialogo(`<h2>Editar ${esc(first(f.nome))}</h2><label>Nome<input name="nome" value="${esc(f.nome)}" required></label><label>Turma${selTurma(f.turma)}</label><p class="note">O dia de folga de cada mês fica em <a href="#feriados">Folgas</a>.</p><label class="row" style="display:flex;gap:8px"><input type="checkbox" name="ativo" style="width:auto;min-height:0" ${f.ativo ? 'checked' : ''}> Ativo na escala</label>`,
      async (fd) => { await api('PUT', `/api/funcionarios/${f.id}`, { nome: fd.get('nome'), turma: fd.get('turma'), folga_fixa: f.folga_fixa, ativo: fd.get('ativo') === 'on' }); await recarregar(); toast('Alterações salvas'); });
    return;
  }
  if (d.act === 'novouser') {
    const semLogin = ST.funcionarios.filter((f) => !(USERS || []).some((u) => u.funcionario_id === f.id));
    dialogo(`<h2>Novo usuário</h2><label>Nome<input name="nome" required></label><label>Usuário<input name="login" autocapitalize="none" spellcheck="false" required></label><label>E-mail (opcional)<input name="email" type="email"></label><label>Senha inicial<input name="senha" type="text" minlength="6" required></label>
     <label>Papel<select name="papel"><option value="funcionario">Funcionário</option><option value="gestor">Gestão</option><option value="master">Administrador Master</option></select></label>
     <label>Funcionário ligado (só para papel Funcionário)<select name="funcionario_id"><option value="">—</option>${semLogin.map((f) => `<option value="${f.id}">${esc(f.nome)}</option>`).join('')}</select></label>`,
      async (fd) => { const b = Object.fromEntries(fd); b.funcionario_id = b.funcionario_id ? Number(b.funcionario_id) : null; await api('POST', '/api/usuarios', b); await recarregar(); toast('Usuário criado'); });
    return;
  }
  if (d.reset) {
    const u = (USERS || []).find((x) => x.id === Number(d.reset));
    dialogo(`<h2>Redefinir senha${u ? ` de ${esc(first(u.nome))}` : ''}</h2><p>A senha vai virar <b class="mono">${PROVISORIA}</b>.</p><p class="note">Passe essa senha para a pessoa. No próximo login ela cai direto na tela de nova senha e só usa o app depois de trocar. Se ela estiver com o app aberto, vai precisar entrar de novo.</p>`,
      async () => { await api('PUT', `/api/usuarios/${d.reset}`, { redefinir: true }); toast(`Senha redefinida para ${PROVISORIA}`); });
    return;
  }
  if (d.ativo) { acao(() => api('PUT', `/api/usuarios/${d.ativo}`, { ativo: d.v === '1' }), d.v === '1' ? 'Usuário desbloqueado' : 'Usuário bloqueado'); return; }
});
// Campo do código: só números e confere sozinho no 6º número.
document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (!t.classList || !t.classList.contains('otp-campo')) return;
  const v = t.value.replace(/\D/g, '').slice(0, 6);
  if (v !== t.value) t.value = v;
  if (v.length === 6 && t.form) t.form.requestSubmit();
});
// Com os códigos de reserva na tela, o diálogo não fecha pelo Esc (sair dali perderia os códigos).
document.addEventListener('cancel', (ev) => { if (ev.target.id === 'dlg' && CAD && CAD.ctx === 'conta' && CAD.reserva) ev.preventDefault(); }, true);
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.hasAttribute('data-pdata') && Escala.isIso(t.value)) { const h = agoraPT().data; UI.pdia = t.value > h ? h : t.value; render(); return; }
  if (t.name === 'tipo' && t.closest('#fTroca')) { UI.tipo = t.value; UI.col = null; render(); }
  if (t.hasAttribute('data-col')) { UI.col = t.value; render(); }
  if (t.hasAttribute('data-gfolga')) {
    const f = func(t.dataset.gfolga), m = UI.mesFolga, dia = t.value ? Number(t.value) : null;
    acao(async () => { const r = await api('PUT', `/api/folgas/${m}/${f.id}`, { dia }); if (r.trocou) setTimeout(() => toast(`${first(f.nome)} trocou de dia com ${first(r.trocou)}`), 2700); },
      dia ? `${first(f.nome)}: folga ${WDL[dia]} em ${nomeMes(m)}` : `${first(f.nome)} volta para a escolha e o revezamento`);
  }
  // Uma pessoa fica em um horário só: marcar na Turma A desmarca na B e vice-versa.
  if (t.hasAttribute('data-turma') && t.checked) document.querySelectorAll(`#fTurmas input[data-turma][value="${t.value}"]`).forEach((o) => { if (o !== t) o.checked = false; });
});
document.addEventListener('submit', async (ev) => {
  const f = ev.target;
  if (f.id === 'fLogin') {
    ev.preventDefault();
    const b = f.querySelector('button'), errEl = $('#loginErr'); errEl.textContent = ''; b.disabled = true;
    try {
      const r = await api('POST', '/api/login', { ...Object.fromEntries(new FormData(f)), etapas: true });
      if (r.etapa) { ETAPA = r.etapa; CAD = null; RESERVA = false; render(); return; }
      if (r.trocar_senha) { TROCAR = true; go('novasenha'); return; }
      entrarComOnda();
    } catch (e) { errEl.textContent = e.message; b.disabled = false; }
  }
  if (f.id === 'fCodigo' || f.id === 'fAtivar') {
    ev.preventDefault();
    const b = f.querySelector('[type=submit]'), errEl = f.querySelector('.err'), codigo = String(new FormData(f).get('codigo') || '').trim();
    if (b.disabled) return;
    const ativar = f.id === 'fAtivar', reserva = !ativar && RESERVA;
    const aviso = reserva ? (codigo.replace(/[^a-z0-9]/gi, '').length !== 10 ? 'O código de reserva tem 10 letras e números.' : '') : (!/^\d{6}$/.test(codigo) ? 'Digite os 6 números do Google Authenticator.' : '');
    errEl.textContent = aviso; if (aviso) return;
    b.disabled = true;
    try {
      if (ativar) {
        const r = await api('POST', '/api/duas-etapas/ativar', { codigo });
        CAD.reserva = r.reserva; CAD.trocar = !!r.trocar_senha;
        if (CAD.ctx === 'conta') abrirCadastroConta(); else render();
        return;
      }
      const r = await api('POST', '/api/etapa/confirmar', { codigo });
      ETAPA = null; RESERVA = false;
      if (r.trocar_senha) { TROCAR = true; go('novasenha'); return; }
      entrarComOnda();
    } catch (e) {
      if (/Entre de novo/.test(e.message) && location.hash === '#login') { ETAPA = null; CAD = null; RESERVA = false; render(); const el = $('#loginErr'); if (el) el.textContent = e.message; return; }
      errEl.textContent = e.message; b.disabled = false;
      const i = f.querySelector('[name=codigo]'); if (i) { i.value = ''; i.focus(); }
    }
  }
  if (f.id === 'fNovaSenha') {
    ev.preventDefault();
    const b = f.querySelector('[type=submit]'), errEl = $('#novaErr'), dados = Object.fromEntries(new FormData(f));
    const aviso = conferirNova(dados.nova, dados.confirmar);
    errEl.textContent = aviso; if (aviso) return;
    b.disabled = true;
    try { await api('PUT', '/api/me/senha', dados); TROCAR = false; entrarComOnda(); setTimeout(() => toast('Senha nova salva'), 1200); }
    catch (e) { errEl.textContent = e.message; b.disabled = false; }
  }
  if (f.id === 'fTroca') {
    ev.preventDefault();
    const b = Object.fromEntries(new FormData(f)), errEl = $('#trErr');
    if (b.para_id) b.para_id = Number(b.para_id);
    try { await api('POST', '/api/trocas', b); await recarregar(); toast(b.tipo === 'horario' ? 'Pedido enviado para a gestão' : `Pedido enviado para ${first(func(b.para_id).nome)}`); }
    catch (e) { errEl.textContent = e.message; }
  }
  if (f.id === 'fHor') {
    ev.preventDefault();
    const fd = new FormData(f), h = {};
    for (const k of ['A', 'B', 'especial', 'vespera']) h[k] = [fd.get(`${k}_ini`), fd.get(`${k}_fim`)];
    // turma do domingo desta semana -> turma da semana de referência
    const semanaAtual = Math.round((monday(hoje()) - monday(fromIso(E.cfg.referencia))) / 864e5 / 7);
    const escolhida = fd.get('tdom'), outra = escolhida === 'A' ? 'B' : 'A';
    const turma_domingo_par = ((semanaAtual % 2) + 2) % 2 === 0 ? escolhida : outra;
    const inter_folga = [];
    for (let i = 0; i < Number(fd.get('if_n') || 0); i++) {
      const quem = fd.get(`if_quem_${i}`), de = fd.getAll(`if_de_${i}`);
      if (!quem) continue;
      if (!de.length || de.includes(quem)) { $('#horErr').textContent = `No horário intermediário (regra ${i + 1}), marque quem folga, sem marcar quem fica no intermediário.`; return; }
      if (minutos(fd.get(`if_ini_${i}`), fd.get(`if_fim_${i}`)) > cargaMax()) { $('#horErr').textContent = `O horário intermediário (regra ${i + 1}) passa de ${cargaTxt()}, a carga do dia das turmas.`; return; }
      inter_folga.push({ de: de.map(Number), quem: Number(quem), ini: fd.get(`if_ini_${i}`), fim: fd.get(`if_fim_${i}`) });
    }
    try { await api('PUT', '/api/config', { horarios: h, turma_domingo_par, revezar: fd.has('revezar') ? fd.get('revezar') === 'on' : undefined, ponto_intervalo: Number(fd.get('ponto_intervalo')), inter_folga }); await recarregar(); toast('Regras salvas'); }
    catch (e) { $('#horErr').textContent = e.message; }
  }
  if (f.id === 'fFerias') {
    ev.preventDefault();
    const fd = new FormData(f), iv = fd.get('intermediario_id');
    const b = { funcionario_id: Number(fd.get('funcionario_id')), inicio: fd.get('inicio'), fim: fd.get('fim'), intermediario_id: iv && iv !== '0' ? Number(iv) : null, inter: fd.get('inter') === 'on', inter_ini: fd.get('inter_ini'), inter_fim: fd.get('inter_fim') };
    if (!b.funcionario_id) { $('#ferErr').textContent = 'Escolha o funcionário.'; return; }
    if (!iv) { $('#ferErr').textContent = 'Escolha quem substitui na folga, ou Ninguém.'; return; }
    if (b.intermediario_id && func(b.intermediario_id).turma === func(b.funcionario_id).turma) { $('#ferErr').textContent = 'Quem substitui é alguém da outra turma.'; return; }
    if (!b.inicio || !b.fim) { $('#ferErr').textContent = 'Informe o primeiro e o último dia.'; return; }
    if (b.intermediario_id && b.inter && minutos(b.inter_ini, b.inter_fim) > cargaMax()) { $('#ferErr').textContent = `O horário intermediário passa de ${cargaTxt()}, a carga do dia das turmas.`; return; }
    try { const r = await api('POST', '/api/ferias', b); await recarregar(); toast(`Férias de ${first(func(b.funcionario_id).nome)} lançadas: ${r.dias} dias`); }
    catch (e) { $('#ferErr').textContent = e.message; }
  }
  if (f.id === 'fMud') {
    ev.preventDefault();
    const fd = new FormData(f), m = { desde: fd.get('desde'), motivo: String(fd.get('motivo') || '') };
    for (const k of ['A', 'B']) m[k] = [fd.get(`${k}_ini`), fd.get(`${k}_fim`)];
    try { await api('PUT', '/api/config', { mudanca: m }); await recarregar(); toast(`Horário novo a partir de ${fmt(m.desde)}`); }
    catch (e) { $('#mudErr').textContent = e.message; }
  }
  if (f.id === 'fTurmas') {
    ev.preventDefault();
    const fd = new FormData(f), b = { A: [], B: [] };
    for (const [n, v] of fd) if (n.startsWith('t_') && (v === 'A' || v === 'B')) b[v].push(n.slice(2));
    const marcados = new Set([...b.A, ...b.B]);
    const saem = ST.funcionarios.filter((e) => e.ativo && !marcados.has(`f${e.id}`));
    if (saem.length && !confirm(`${saem.map((e) => first(e.nome)).join(', ')} ${saem.length > 1 ? 'vão sair' : 'vai sair'} da escala e perder o acesso ao app. Salvar mesmo assim?`)) return;
    const bt = f.querySelector('[type=submit]'); bt.disabled = true;
    try { await api('PUT', '/api/turmas', b); await recarregar(); toast('Turmas salvas'); }
    catch (e) { $('#turErr').textContent = e.message; bt.disabled = false; }
  }
  if (f.id === 'fSenha') {
    ev.preventDefault();
    const dados = Object.fromEntries(new FormData(f)), aviso = conferirNova(dados.nova, dados.confirmar);
    if (aviso) { $('#senhaErr').textContent = aviso; return; }
    try { await api('PUT', '/api/me/senha', dados); f.reset(); $('#senhaErr').textContent = ''; toast('Senha trocada'); }
    catch (e) { $('#senhaErr').textContent = e.message; }
  }
});
window.addEventListener('hashchange', render);
window.addEventListener('error', () => { if (!$('#app').innerHTML.trim()) $('#app').innerHTML = erro(); });

/* ---------- PWA: service worker e aviso de nova versão ---------- */
function avisoAtualizacao(worker) {
  $('#updBox').innerHTML = `<div class="upd panel" role="dialog" aria-label="Nova versão disponível"><div class="row" style="align-items:flex-start;flex-wrap:nowrap">${logo}<div><b>Nova versão da escala</b><p class="mut" style="font-size:14px;margin-top:4px">Atualize para ver as últimas mudanças. Leva um segundo.</p></div></div><div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn sm" data-upd="depois">Depois</button><button class="btn sm pri" data-upd="agora">Atualizar agora</button></div></div>`;
  $('#updBox').onclick = (e) => {
    const b = e.target.closest('[data-upd]'); if (!b) return;
    if (b.dataset.upd === 'agora') worker.postMessage({ tipo: 'ATUALIZAR' });
    $('#updBox').innerHTML = '';
  };
}
if ('serviceWorker' in navigator) {
  // Só recarrega quando uma versão nova assume no lugar de outra. Na primeira visita não há controlador antes,
  // e o reload apagava o que a pessoa já tinha digitado no login.
  let recarregou = false;
  const tinhaControlador = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinhaControlador && !recarregou) { recarregou = true; location.reload(); } });
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      if (reg.waiting && navigator.serviceWorker.controller) avisoAtualizacao(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) avisoAtualizacao(w); });
      });
      setInterval(() => reg.update().catch(() => {}), 30 * 60e3);
    } catch { /* sem service worker, o app funciona igual */ }
  });
}

render();
})();
