'use strict';
// Duas etapas: TOTP pelos vetores da RFC 6238, base32, reserva, cifra e modo.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../lib/duasEtapas');

test('RFC 6238: vetores oficiais (8 dígitos, SHA-1, SHA-256, SHA-512)', () => {
  const s1 = Buffer.from('12345678901234567890');
  const s256 = Buffer.from('12345678901234567890123456789012');
  const s512 = Buffer.from('1234567890123456789012345678901234567890123456789012345678901234');
  const vetores = [
    [59, '94287082', '46119246', '90693936'],
    [1111111109, '07081804', '68084774', '25091201'],
    [1111111111, '14050471', '67062674', '99943326'],
    [1234567890, '89005924', '91819424', '93441116'],
    [2000000000, '69279037', '90698825', '38618901'],
    [20000000000, '65353130', '77737706', '47863826']
  ];
  for (const [t, a, b, c] of vetores) {
    const passo = Math.floor(t / 30);
    assert.equal(D.codigoTotp(s1, passo, 8, 'sha1'), a, `sha1 t=${t}`);
    assert.equal(D.codigoTotp(s256, passo, 8, 'sha256'), b, `sha256 t=${t}`);
    assert.equal(D.codigoTotp(s512, passo, 8, 'sha512'), c, `sha512 t=${t}`);
  }
  // 6 dígitos = os 6 últimos do de 8
  assert.equal(D.codigoTotp(s1, 1), '287082');
});

test('conferirTotp: passo atual e um para cada lado; passo usado e código inválido não valem', () => {
  const s = Buffer.from('12345678901234567890');
  const agora = 1111111111 * 1000, p = Math.floor(1111111111 / 30);
  assert.equal(D.conferirTotp(s, D.codigoTotp(s, p), 0, agora), p);
  assert.equal(D.conferirTotp(s, D.codigoTotp(s, p - 1), 0, agora), p - 1);
  assert.equal(D.conferirTotp(s, D.codigoTotp(s, p + 1), 0, agora), p + 1);
  assert.equal(D.conferirTotp(s, D.codigoTotp(s, p + 2), 0, agora), null);
  assert.equal(D.conferirTotp(s, D.codigoTotp(s, p), p, agora), null, 'mesmo passo duas vezes');
  assert.equal(D.conferirTotp(s, D.codigoTotp(s, p + 1), p, agora), p + 1, 'passo seguinte ainda vale');
  assert.equal(D.conferirTotp(s, '12345', 0, agora), null);
  assert.equal(D.conferirTotp(s, 'abcdef', 0, agora), null);
});

test('base32 (RFC 4648) e endereço otpauth com o nome do app', () => {
  assert.equal(D.base32(Buffer.from('foobar')), 'MZXW6YTBOI');
  assert.equal(D.base32(Buffer.from('f')), 'MY');
  const e = D.enderecoOtp(Buffer.from('12345678901234567890'), 'eric');
  assert.match(e, /^otpauth:\/\/totp\/Escala%205x2%3Aeric\?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Escala%205x2$/);
});

test('código de reserva: 10 caracteres sem letras confusas; limpar aceita minúscula e traço', () => {
  for (let i = 0; i < 200; i++) assert.match(D.novaReserva(), /^[A-HJKMNP-Z2-9]{10}$/);
  assert.equal(D.limparReserva(' abcde-23456 '), 'ABCDE23456');
});

test('cifra: volta o mesmo segredo; outra pessoa ou outra chave não abre', () => {
  const s = D.novoSegredo(), k = 'x'.repeat(40);
  const c = D.cifrar(s, 7, k);
  assert.notEqual(c, D.cifrar(s, 7, k), 'iv novo a cada vez');
  assert.deepEqual(D.decifrar(c, 7, k), s);
  assert.throws(() => D.decifrar(c, 8, k));
  assert.throws(() => D.decifrar(c, 7, 'y'.repeat(40)));
});

test('modo: padrão opcional; valor errado volta null', () => {
  assert.equal(D.lerModo(undefined), 'opcional');
  assert.equal(D.lerModo(''), 'opcional');
  assert.equal(D.lerModo('Obrigatoria'), 'obrigatoria');
  assert.equal(D.lerModo('desligada'), 'desligada');
  assert.equal(D.lerModo('obrigatória'), null);
  assert.equal(D.lerModo('sim'), null);
});
