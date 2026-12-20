/* Ponto digital (v0.10.0): regras das batidas, usadas pelo servidor e pelo navegador (mesmo arquivo).
 *
 * Controle interno da empresa, sem REP-P nem certificado: cada pessoa bate quatro vezes por dia, sempre nesta ordem:
 * entrada, saída para o intervalo, volta do intervalo e saída. A hora é sempre a do servidor, no fuso de Aracaju
 * (America/Maceio, UTC-3 sem horário de verão), nunca a do celular.
 * Só bate quem está na escala para trabalhar no dia (trabalho, domingo extra, feriado ou véspera com o nome na lista).
 * Em folga, feriado, empresa fechada ou férias, quem lança é a gestão, por ajuste.
 * A gestão ajusta uma batida com justificativa obrigatória. A hora original fica guardada e todo ajuste vira um registro.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./escala'));
  else root.Ponto = factory(root.Escala);
})(typeof self !== 'undefined' ? self : this, function (Escala) {
  const NOMES = ['Entrada', 'Saída intervalo', 'Volta intervalo', 'Saída'];
  const NOMES_CURTOS = ['entrada', 'saída para o intervalo', 'volta do intervalo', 'saída'];
  // Aracaju (SE): UTC-3 o ano todo, sem horário de verão. America/Maceio é o fuso oficial de Sergipe e Alagoas
  // (mesmo que o de Brasília hoje, mas não muda se o horário de verão voltar em outros estados).
  const TZ = 'America/Maceio';
  const INTERVALO_PADRAO = 60;       // minutos de intervalo (a gestão muda em Equipe)
  const INTERVALO_MIN_S = 60;        // duas batidas seguidas precisam de pelo menos 1 minuto (toque duplo não vira duas)
  const TOLERANCIA_MIN = 5;          // atraso só conta passando de 5 minutos
  const JUST_MIN = 5, JUST_MAX = 300;

  const isHora = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s));
  const min = (h) => { const [a, b] = String(h).split(':').map(Number); return a * 60 + b; };
  const partes = (d) => {
    const p = {};
    for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d)) p[x.type] = x.value;
    return p;
  };
  /* Data e hora de Aracaju de um instante (Date ou ms). */
  const dataBR = (d) => { const p = partes(new Date(d)); return `${p.year}-${p.month}-${p.day}`; };
  const horaBR = (d) => { const p = partes(new Date(d)); return `${p.hour}:${p.minute}`; };
  const horaSegBR = (d) => { const p = partes(new Date(d)); return `${p.hour}:${p.minute}:${p.second}`; };

  /* Lista de batidas de uma pessoa num dia -> vetor de 4 posições (tipo 0 a 3), vazio onde não bateu. */
  function doDia(batidas, fid, data) {
    const v = [null, null, null, null];
    for (const b of batidas || []) if (String(b.funcionario_id) === String(fid) && b.data === data && b.tipo >= 0 && b.tipo <= 3) v[b.tipo] = b;
    return v;
  }
  const quantas = (v) => v.filter(Boolean).length;

  /* Pode bater agora? status: status da pessoa no dia (Escala). v: batidas do dia (doDia). tipo: a batida que a tela mostrou.
   * agoraMs: hora do servidor. Devolve a mensagem de erro, ou null. */
  function validarBatida({ status, v, tipo, agoraMs }) {
    if (status === 'V') return 'Hoje você está de férias. Se precisar trabalhar, a gestão lança as batidas.';
    if (!Escala.works(status)) return 'Hoje não é dia de trabalho na sua escala. Se você for chamado, a gestão lança as batidas como hora extra.';
    const n = quantas(v);
    if (n >= 4) return 'As quatro batidas de hoje já foram registradas.';
    if (!Number.isInteger(tipo) || tipo !== n) return 'Essa batida já foi registrada. Atualize a tela para ver a próxima.';
    const ult = v[n - 1];
    if (ult && ult.registrado_em && agoraMs - new Date(ult.registrado_em).getTime() < INTERVALO_MIN_S * 1000) return 'Você acabou de bater. Espere um minuto para a próxima batida.';
    return null;
  }

  /* Ajuste da gestão. v: batidas do dia. tipo 0 a 3, hora HH:MM, justificativa, data e hoje (AAAA-MM-DD), status do dia. */
  function validarAjuste({ v, tipo, hora, justificativa, data, hoje, status }) {
    if (!Number.isInteger(tipo) || tipo < 0 || tipo > 3) return 'Escolha a batida.';
    if (!isHora(hora)) return 'Informe a hora certa.';
    const j = String(justificativa || '').trim();
    if (j.length < JUST_MIN) return 'Escreva a justificativa do ajuste.';
    if (j.length > JUST_MAX) return `A justificativa pode ter até ${JUST_MAX} caracteres.`;
    if (!Escala.isIso(data)) return 'Data inválida.';
    if (data > hoje) return 'Não dá para ajustar um dia que ainda não chegou.';
    if (status === 'V') return 'Nesse dia a pessoa está de férias.';
    const n = quantas(v);
    if (!v[tipo] && tipo > n) return `Ajuste antes a batida anterior (${NOMES_CURTOS[n]}).`;
    if (v[tipo] && v[tipo].hora === hora) return 'Essa já é a hora registrada.';
    const ant = tipo > 0 ? v[tipo - 1] : null, dep = tipo < 3 ? v[tipo + 1] : null;
    if (ant && min(hora) <= min(ant.hora)) return `A ${NOMES_CURTOS[tipo]} precisa ser depois da ${NOMES_CURTOS[tipo - 1]} (${ant.hora}).`;
    if (dep && min(hora) >= min(dep.hora)) return `A ${NOMES_CURTOS[tipo]} precisa ser antes da ${NOMES_CURTOS[tipo + 1]} (${dep.hora}).`;
    return null;
  }

  /* Localização enviada pelo navegador: só guarda se vier completa e dentro dos limites. */
  function localizacao(b) {
    const lat = Number(b && b.lat), lng = Number(b && b.lng), p = Number(b && b.precisao);
    if (!b || b.lat == null || b.lng == null || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { lat: null, lng: null, precisao: null };
    return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, precisao: Number.isFinite(p) && p >= 0 ? Math.min(Math.round(p), 100000) : null };
  }

  /* Atraso da entrada em minutos (0 até a tolerância). */
  function atraso(v, inicio) {
    if (!v[0] || !isHora(inicio)) return 0;
    const a = min(v[0].hora) - min(inicio);
    return a > TOLERANCIA_MIN ? a : 0;
  }

  /* Situação de uma pessoa num dia, para a gestão. E: Escala.criar. agora: { data, hora } de Aracaju.
   * Devolve { txt, tom } com tom: mut, ok, warn ou bad. */
  function situacao(E, fid, data, v, agora) {
    const s = E.status(fid, data), n = quantas(v);
    if (s === 'V') return { txt: 'Férias', tom: 'mut' };
    if (!Escala.works(s)) {
      if (n) return { txt: n >= 2 ? 'Trabalhou fora da escala' : 'Trabalhando fora da escala', tom: 'warn' };
      return { txt: s === 'X' ? 'Empresa fechada' : 'Folga', tom: 'mut' };
    }
    const [ini, fim] = E.horario(fid, data), at = atraso(v, ini);
    const comAtraso = (t) => (at ? `${t}, atraso de ${at} min` : t);
    const passado = data < agora.data;
    if (!n) {
      if (passado) return { txt: 'Sem batidas', tom: 'bad' };
      if (data > agora.data || (isHora(ini) && min(agora.hora) < min(ini))) return { txt: `Entra às ${ini}`, tom: 'mut' };
      return { txt: 'Ainda não entrou', tom: 'warn' };
    }
    if (n >= 4) return { txt: comAtraso('Completo'), tom: at ? 'warn' : 'ok' };
    if (passado || (isHora(fim) && min(agora.hora) > min(fim) + 60)) return { txt: `Falta ${NOMES_CURTOS[n]}`, tom: 'bad' };
    return { txt: comAtraso(n === 2 ? 'No intervalo' : 'Trabalhando'), tom: at ? 'warn' : 'ok' };
  }

  /* Minutos do intervalo na configuração (15 a 180, padrão 60). */
  const intervaloMin = (cfg) => { const n = Number(cfg && cfg.ponto_intervalo); return Number.isInteger(n) && n >= 15 && n <= 180 ? n : INTERVALO_PADRAO; };
  /* Contagem do intervalo: depois da saída para o intervalo e antes da volta. agoraMs: hora do servidor.
   * Devolve null fora do intervalo, ou { fimMs, fimHora, restaMs (negativo depois do fim), total }. */
  function descanso(v, data, cfg, agoraMs) {
    if (!v[1] || v[2]) return null;
    const total = intervaloMin(cfg) * 60000;
    let ini = v[1].registrado_em && !v[1].ajustado ? new Date(v[1].registrado_em).getTime() : NaN;
    if (!Number.isFinite(ini)) ini = Date.parse(`${data}T${v[1].hora}:00-03:00`);   // Aracaju: sempre UTC-3
    if (!Number.isFinite(ini)) return null;
    const fimMs = ini + total;
    return { fimMs, fimHora: horaBR(fimMs), restaMs: fimMs - agoraMs, total };
  }
  const relogioDe = (ms) => { const t = Math.max(0, Math.ceil(Math.abs(ms) / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60, p = (n) => String(n).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`; };

  /* Texto do ajuste para Observações da folha. */
  const textoAjuste = (a) => `${NOMES[a.tipo]} ajustada${a.de ? ` (era ${a.de})` : ' (sem batida)'}: ${String(a.justificativa || '').trim()}`;

  return { TZ, INTERVALO_PADRAO, intervaloMin, descanso, relogioDe, NOMES, NOMES_CURTOS, INTERVALO_MIN_S, TOLERANCIA_MIN, JUST_MIN, JUST_MAX, isHora, dataBR, horaBR, horaSegBR, doDia, quantas, validarBatida, validarAjuste, localizacao, atraso, situacao, textoAjuste };
});
