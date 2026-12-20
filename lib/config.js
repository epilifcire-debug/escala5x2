/* Regras de gravação dos horários (PUT /api/config), separadas do servidor para poder testar sem banco.
 *
 * novosHorarios(atual, corpo, hoje) devolve { config } com a configuração nova ou { erro }.
 * - corpo.horarios: o formulário de Equipe, com o horário que vale hoje. Se uma mudança com data já está valendo,
 *   o que ela troca é gravado nela; o resto vai para os horários de base. Assim os dias antigos não mudam.
 * - corpo.mudanca: { desde, A, B, especial?, vespera? } agenda (ou troca) a mudança daquela data;
 *   { desde, remover: true } cancela. A data precisa ser hoje ou depois.
 */
const Escala = require('./escala');

const KH = ['A', 'B', 'especial', 'vespera'];
const hOk = (x) => Array.isArray(x) && Escala.isHora(x[0]) && Escala.isHora(x[1]) && x[0] < x[1];
const porData = (x, y) => (x.desde < y.desde ? -1 : 1);

function novosHorarios(atual, corpo, hoje) {
  atual = atual || {};
  const b = corpo || {};
  let periodos = (Array.isArray(atual.periodos_horario) ? atual.periodos_horario : [])
    .filter((p) => p && Escala.isIso(p.desde)).map((p) => JSON.parse(JSON.stringify(p)));
  const base = Object.assign({}, Escala.CONFIG_PADRAO.horarios, atual.horarios);
  if (b.horarios) {
    const vigente = Escala.criar({ config: Object.assign({}, atual, { horarios: base, periodos_horario: periodos }) }).horariosEm(hoje);
    const h = Object.assign({}, vigente, b.horarios);
    for (const k of KH) if (!hOk(h[k])) return { erro: 'Confira os horários.' };
    // Engano comum: digitar aqui o horário de uma mudança que ainda vai começar. Gravado na base, ele valeria
    // também para os dias antes da mudança (escala e folha de dezembro inteiras com o horário novo).
    const ddmm = (k) => `${k.slice(8, 10)}/${k.slice(5, 7)}`;
    for (const p of periodos.filter((x) => x.desde > hoje).sort(porData)) {
      const k = KH.find((c) => hOk(p[c]) && String(h[c]) !== String(vigente[c]) && String(h[c]) === String(p[c]));
      if (k) {
        const vespera = Escala.iso(Escala.addD(Escala.fromIso(p.desde), -1));
        return { erro: `Esse é o horário que começa em ${ddmm(p.desde)}, e ele já está marcado na mudança com data. Aqui fica o horário que vale até ${ddmm(vespera)}.` };
      }
    }
    const valendo = periodos.filter((p) => p.desde <= hoje).sort(porData).pop();
    for (const k of KH) {
      if (valendo && hOk(valendo[k])) valendo[k] = [h[k][0], h[k][1]];
      else base[k] = [h[k][0], h[k][1]];
    }
  } else {
    for (const k of KH) if (!hOk(base[k])) return { erro: 'Confira os horários.' };
  }
  if (b.mudanca) {
    const m = b.mudanca;
    if (!Escala.isIso(m.desde)) return { erro: 'Escolha a data da mudança.' };
    if (m.desde < hoje) return { erro: 'A mudança precisa começar hoje ou depois.' };
    const antigo = periodos.find((p) => p.desde === m.desde);
    periodos = periodos.filter((p) => p.desde !== m.desde);
    if (!m.remover) {
      const p = { desde: m.desde };
      // Motivo da mudança (v0.10.0): aparece no aviso do app e nas folhas. Sem motivo no corpo, fica o que já estava gravado.
      const motivo = m.motivo !== undefined ? String(m.motivo || '').trim().slice(0, 400) : (antigo && antigo.motivo) || '';
      if (motivo) p.motivo = motivo;
      for (const k of KH) {
        if (m[k] === undefined || m[k] === null) continue;
        if (!hOk(m[k])) return { erro: 'Confira os horários da mudança.' };
        p[k] = [m[k][0], m[k][1]];
      }
      if (KH.every((k) => !p[k])) return { erro: 'Informe o horário novo de pelo menos uma turma.' };
      periodos.push(p);
    }
  }
  return { config: Object.assign({}, atual, { horarios: base, periodos_horario: periodos.sort(porData) }) };
}

module.exports = { novosHorarios };
