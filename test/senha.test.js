'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Senha = require('../lib/senha');

test('senha provisória é 123mudar', () => {
  assert.equal(Senha.PROVISORIA, '123mudar');
});

test('nova senha: mínimo de 6, diferente da provisória e igual à confirmação', () => {
  assert.match(Senha.validarNova('12345', '12345', true), /pelo menos 6/);
  assert.match(Senha.validarNova('123mudar', '123mudar', true), /diferente da provisória/);
  assert.match(Senha.validarNova(' 123MUDAR ', ' 123MUDAR ', true), /diferente da provisória/);
  assert.match(Senha.validarNova('segredo1', 'segredo2', true), /não são iguais/);
  assert.match(Senha.validarNova('segredo1', undefined, true), /não são iguais/);
  assert.equal(Senha.validarNova('segredo1', 'segredo1', true), null);
  // troca comum (Conta): confirmação só é conferida se vier
  assert.equal(Senha.validarNova('segredo1'), null);
  assert.match(Senha.validarNova('segredo1', 'outra'), /não são iguais/);
  assert.match(Senha.validarNova('123mudar'), /diferente da provisória/);
});

test('com a senha provisória, só a troca de senha passa no servidor', () => {
  assert.equal(Senha.liberadaNaTroca('PUT', '/api/me/senha'), true);
  assert.equal(Senha.liberadaNaTroca('put', '/api/me/senha/'), true);
  for (const [m, p] of [['GET', '/api/estado'], ['GET', '/api/usuarios'], ['POST', '/api/folgas'], ['PUT', '/api/usuarios/3'], ['POST', '/api/trocas'], ['GET', '/api/me/senha']]) {
    assert.equal(Senha.liberadaNaTroca(m, p), false, `${m} ${p}`);
  }
});
