/* Escala 5x2 · código do Google Authenticator (TOTP, RFC 6238), código de reserva e cifra do segredo. by: efcsys
 * Só cálculo: banco e rotas ficam no server.js. Adaptado do server/duasEtapas.mjs do Técnica Gestão. */
'use strict';
const { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } = require('crypto');

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PASSO = 30;
const ISSUER = 'Escala 5x2';

function base32(buf) {
  let bits = 0, v = 0, s = '';
  for (const b of buf) {
    v = ((v << 8) | b) & 0xfff; bits += 8;
    while (bits >= 5) { bits -= 5; s += B32[(v >> bits) & 31]; }
  }
  return bits ? s + B32[(v << (5 - bits)) & 31] : s;
}

function codigoTotp(segredo, passo, digitos = 6, algoritmo = 'sha1') {
  const c = Buffer.alloc(8);
  c.writeBigUInt64BE(BigInt(passo));
  const h = createHmac(algoritmo, segredo).update(c).digest();
  return String((h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff) % 10 ** digitos).padStart(digitos, '0');
}

// Devolve o passo que bateu (um para cada lado, por causa do relógio do celular) ou null. Passo já usado não vale de novo.
function conferirTotp(segredo, codigo, ultimoPasso = 0, agora = Date.now()) {
  if (!/^\d{6}$/.test(String(codigo))) return null;
  const atual = Math.floor(agora / 1000 / PASSO);
  for (const p of [atual, atual - 1, atual + 1]) {
    if (p > ultimoPasso && timingSafeEqual(Buffer.from(codigoTotp(segredo, p)), Buffer.from(String(codigo)))) return p;
  }
  return null;
}

const novoSegredo = () => randomBytes(20);
const enderecoOtp = (segredo, conta) =>
  `otpauth://totp/${encodeURIComponent(`${ISSUER}:${conta}`)}?secret=${base32(segredo)}&issuer=${encodeURIComponent(ISSUER)}`;

// sem 0/O, 1/I/L: a pessoa copia do papel
const RESERVA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const novaReserva = () => Array.from({ length: 10 }, () => RESERVA[randomInt(RESERVA.length)]).join('');
const limparReserva = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

const chave = (segredoApp) => Buffer.from(hkdfSync('sha256', segredoApp, '', 'escala5x2-duas-etapas', 32));
// O id da pessoa entra na conta (AAD): segredo copiado para outra linha do banco não abre.
function cifrar(segredo, usuarioId, segredoApp) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', chave(segredoApp), iv).setAAD(Buffer.from(String(usuarioId)));
  const dados = Buffer.concat([c.update(segredo), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), dados]).toString('base64');
}
function decifrar(texto, usuarioId, segredoApp) {
  const b = Buffer.from(texto, 'base64');
  const d = createDecipheriv('aes-256-gcm', chave(segredoApp), b.subarray(0, 12)).setAAD(Buffer.from(String(usuarioId))).setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]);
}

// Modo da variável DUAS_ETAPAS. Valor inválido devolve null (o servidor não sobe).
const MODOS = ['opcional', 'obrigatoria', 'desligada'];
const lerModo = (v) => { const m = String(v ?? '').trim().toLowerCase() || 'opcional'; return MODOS.includes(m) ? m : null; };

module.exports = { ISSUER, MODOS, base32, codigoTotp, conferirTotp, novoSegredo, enderecoOtp, novaReserva, limparReserva, cifrar, decifrar, lerModo };
