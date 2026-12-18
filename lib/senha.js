/* Escala 5x2 · senha provisória e troca obrigatória. by: efcsys */
'use strict';
// Quando o Admin Master redefine a senha de alguém, ela vira esta. A conta fica marcada para trocar
// e, no primeiro login, a pessoa só passa da tela de nova senha depois de criar a dela.
const PROVISORIA = '123mudar';
const MINIMO = 6;

// Confere a senha nova. confirmar é opcional na troca comum (Conta) e obrigatório na troca da provisória.
function validarNova(nova, confirmar, exigeConfirmar = false) {
  const n = String(nova ?? '');
  if (n.length < MINIMO) return 'A nova senha precisa ter pelo menos 6 caracteres.';
  if (n.trim().toLowerCase() === PROVISORIA) return 'Escolha uma senha diferente da provisória.';
  if ((exigeConfirmar || confirmar !== undefined) && n !== String(confirmar ?? '')) return 'As duas senhas não são iguais.';
  return null;
}

// Enquanto a conta precisa trocar a senha, o servidor só deixa passar a própria troca.
const LIBERADAS = new Set(['PUT /api/me/senha']);
const liberadaNaTroca = (method, caminho) => LIBERADAS.has(`${String(method).toUpperCase()} ${String(caminho).replace(/\/+$/, '')}`);

module.exports = { PROVISORIA, MINIMO, validarNova, liberadaNaTroca };
