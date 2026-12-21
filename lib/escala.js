/* Regra da escala, usada pelo servidor e pelo navegador (mesmo arquivo).
 *
 * - Duas turmas, A e B, cada uma com seu horário de segunda a sábado.
 * - Cada pessoa tem uma folga por semana, de segunda a quinta, um dia diferente para cada uma; o domingo é a segunda folga.
 * - A folga da semana vale por mês. A semana que vira o mês segue o mês em que começou (o da segunda-feira),
 *   para cada pessoa ter sempre uma folga por semana. Para os próximos meses cada pessoa escolhe o dia dela (um por dia).
 *   Quando todos escolhem, o mês está completo. O que faltar, o sistema completa pelo revezamento
 *   (o dia do mês anterior anda um: seg -> ter -> qua -> qui -> seg) e grava no último dia do mês anterior.
 *   Antes do primeiro mês do revezamento (config.folgas_inicio) vale a folga fixa de cada pessoa.
 * - Aos domingos uma turma trabalha como dia extra (fora do 5x2), alternando por semana.
 * - Domingo e feriado têm horário próprio (padrão 14:00–20:00).
 * - Feriados em duas categorias: nacionais (a empresa costuma fechar) e locais
 *   (estadual, municipal e ponto facultativo, a empresa abre com uma turma só).
 * - Feriado fechado: ninguém trabalha. Feriado aberto: quem estaria na escala coloca o nome,
 *   até completar as vagas de uma turma (padrão 2 pessoas).
 * - Véspera de Natal e de Ano Novo (24/12 e 31/12): funciona como feriado aberto, quem estaria na escala
 *   coloca o nome até completar as vagas, com horário próprio (padrão 09:00–18:00).
 *   Cada pessoa trabalha em só uma das duas vésperas do mesmo ano: com o nome numa, a outra fica travada (Hn).
 * - Trocas aprovadas viram ajustes (status e/ou horário de um dia).
 * - Férias: a gestão lança um período (de um dia até outro) para uma pessoa. Nesses dias ela sai da escala (status V):
 *   não conta na cobertura, não entra em lista de feriado nem em troca. Nada do que estava gravado é apagado,
 *   então tirar as férias devolve a escala como era. As folgas da semana dos outros continuam uma por dia.
 *   Substituto na folga (v0.9.1, regra da gestão): ao lançar as férias, a gestão escolhe uma pessoa da outra turma que substitui
 *   quem ficou na turma no dia da folga dele (faz o horário dessa turma). Opcional: horário intermediário nos outros dias
 *   (ex.: 13:00–20:12), nos dias de trabalho de segunda a sábado sem feriado nem véspera. Sem ele, fica no horário da turma dela.
 *   Domingo extra, feriado e véspera seguem o horário próprio. A folga dela não muda. No dia em que a turma de quem saiu
 *   fica sem ninguém (a folga de quem ficou), ela faz o horário dessa turma (ex.: segunda, folga da Leilane: 10:00–17:12).
 *   Com "cobrir" ligado (só períodos antigos; a tela nova não usa mais), no dia de segunda a sábado em que a turma de quem saiu fica sem ninguém (a folga de quem ficou),
 *   uma pessoa da outra turma faz o horário dessa turma, revezando entre quem está na escala, desde que a outra turma
 *   não fique sem ninguém. Domingo não é coberto (seria um domingo extra a mais): fica marcado como gente de menos.
 *
 * Status de um dia: T trabalho, F folga, Hy feriado ou véspera com o nome na lista, Hn feriado ou véspera
 * de folga (vagas completas), Hq feriado ou véspera com vaga aberta, X empresa fechada, V férias.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Escala = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromIso = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const monday = (d) => addD(d, -((d.getDay() + 6) % 7));
  const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && iso(fromIso(s)) === s;
  const isHora = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s));
  const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const WDL = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MESL = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const works = (s) => s === 'T' || s === 'Hy';
  const mesDe = (d) => iso(typeof d === 'string' ? fromIso(d) : d).slice(0, 7);          // 'AAAA-MM'
  const mesMais = (m, n) => { const [y, mo] = String(m).split('-').map(Number); return iso(new Date(y, mo - 1 + n, 1)).slice(0, 7); };
  const isMes = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s));
  const DIAS_FOLGA = [1, 2, 3, 4];                                                       // segunda a quinta
  const proximoDia = (d) => (d % 4) + 1;                                                 // revezamento: seg -> ter -> qua -> qui -> seg

  /* Monta as folgas de um mês. fixos: escolhas e ajustes da gestão já gravados (id -> dia).
   * anterior: folgas do mês anterior (id -> dia) ou null. girar: anda um dia em relação ao anterior.
   * Quem não tem dia fixo fica com o dia do revezamento; se ele estiver ocupado, com o próximo dia livre. */
  function montarFolgas(funcs, fixos, anterior, girar) {
    const res = new Map(), usados = new Set();
    for (const f of funcs) {
      const d = Number(fixos.get(String(f.id)));
      if (DIAS_FOLGA.includes(d) && !usados.has(d)) { res.set(String(f.id), d); usados.add(d); }
    }
    const resto = funcs.filter((f) => !res.has(String(f.id))).map((f) => {
      const ant = anterior && Number(anterior.get(String(f.id)));
      const fixa = Number(f.folga_fixa);
      const quer = DIAS_FOLGA.includes(ant) ? (girar ? proximoDia(ant) : ant) : DIAS_FOLGA.includes(fixa) ? fixa : 1;
      return { id: String(f.id), quer };
    });
    // Primeiro quem tem o dia do revezamento livre; depois os outros, no próximo dia livre.
    const sobra = [];
    for (const p of resto) { if (!usados.has(p.quer)) { res.set(p.id, p.quer); usados.add(p.quer); } else sobra.push(p); }
    for (const p of sobra) {
      for (let i = 1; i <= 4; i++) { const c = ((p.quer - 1 + i) % 4) + 1; if (!usados.has(c)) { res.set(p.id, c); usados.add(c); break; } }
    }
    return res;
  }

  const CONFIG_PADRAO = {
    referencia: '2026-12-14',      // uma segunda-feira
    turma_domingo_par: 'A',        // turma que trabalha no domingo da semana de referência
    horarios: { A: ['10:00', '16:00'], B: ['16:00', '22:00'], especial: ['14:00', '20:00'], vespera: ['09:00', '18:00'] },
    cobertura_min_turma: 1,        // seg a sáb: mínimo de pessoas por turma
    vagas_feriado: 2,              // feriado aberto: uma turma
    revezar: true                  // folgas da semana: anda um dia a cada mês para quem não escolher
  };
  const categoria = (h) => (h && String(h.tipo || '').trim().toLowerCase() === 'nacional' ? 'nacional' : 'local');

  function criar(estado) {
    const cfg = Object.assign({}, CONFIG_PADRAO, estado.config || {});
    cfg.horarios = Object.assign({}, CONFIG_PADRAO.horarios, (estado.config || {}).horarios || {});
    /* Mudanças de horário com data: cada período vale a partir de desde (inclusive) e troca só as chaves que traz.
     * Antes do primeiro período vale cfg.horarios. Assim os dias antigos guardam o horário antigo (folha impressa e escala). */
    const KH = ['A', 'B', 'especial', 'vespera'];
    const hOk = (h) => Array.isArray(h) && isHora(h[0]) && isHora(h[1]) && h[0] < h[1];
    const periodos = (Array.isArray(cfg.periodos_horario) ? cfg.periodos_horario : [])
      .filter((p) => p && isIso(p.desde)).map((p) => { const o = { desde: p.desde }; for (const k of KH) if (hOk(p[k])) o[k] = p[k].slice(0, 2); if (typeof p.motivo === 'string' && p.motivo.trim()) o.motivo = p.motivo.trim().slice(0, 400); return o; })
      .sort((x, y) => (x.desde < y.desde ? -1 : 1));
    function horariosEm(d) {
      const k = iso(typeof d === 'string' ? fromIso(d) : d);
      let h = cfg.horarios;
      for (const p of periodos) if (p.desde <= k) h = Object.assign({}, h, p);
      return h;
    }
    const ref = monday(fromIso(cfg.referencia));
    const funcs = (estado.funcionarios || []).filter((f) => f.ativo !== false);
    const fMap = new Map(funcs.map((f) => [String(f.id), f]));
    const fer = new Map((estado.feriados || []).map((h) => [String(h.data).slice(0, 10), h]));
    const vesp = new Map((estado.vesperas || []).map((v) => [String(v.data).slice(0, 10), v]));
    const aj = new Map((estado.ajustes || []).map((a) => [`${a.funcionario_id}|${String(a.data).slice(0, 10)}`, a]));
    const esc = new Map((estado.escolhas || []).map((e) => [`${e.funcionario_id}|${String(e.data).slice(0, 10)}`, e.vai]));
    const D = (d) => (typeof d === 'string' ? fromIso(d) : d);

    /* ---- férias ---- */
    const ferias = (estado.ferias || [])
      .map((r) => ({ id: r.id, funcionario_id: String(r.funcionario_id), inicio: String(r.inicio).slice(0, 10), fim: String(r.fim).slice(0, 10), cobrir: r.cobrir === true, obs: r.obs || '',
        intermediario_id: r.intermediario_id ? String(r.intermediario_id) : null,
        inter: isHora(r.inter_ini) && isHora(r.inter_fim) && r.inter_ini < r.inter_fim ? [r.inter_ini, r.inter_fim] : null }))
      .filter((r) => isIso(r.inicio) && isIso(r.fim) && r.inicio <= r.fim)
      .sort((x, y) => (x.inicio < y.inicio ? -1 : 1));
    /* Período de férias da pessoa que inclui o dia (ou null). */
    function feriasEm(id, d) {
      const k = iso(D(d));
      return ferias.find((r) => r.funcionario_id === String(id) && r.inicio <= k && k <= r.fim) || null;
    }
    /* Períodos de férias de quem está na escala que tocam o mês (ano, mes 0 a 11). */
    function feriasDoMes(ano, mes) {
      const ini = iso(new Date(ano, mes, 1)), fim = iso(new Date(ano, mes + 1, 0));
      return ferias.filter((r) => fMap.has(r.funcionario_id) && r.inicio <= fim && r.fim >= ini);
    }

    /* ---- folgas da semana por mês ---- */
    const inicio = isMes(cfg.folgas_inicio) ? cfg.folgas_inicio : null;
    const gravadas = new Map();   // mes -> Map(id -> { dia, origem }), só de quem está na escala
    for (const r of estado.folgas || []) {
      if (!fMap.has(String(r.funcionario_id))) continue;
      if (!gravadas.has(r.mes)) gravadas.set(r.mes, new Map());
      gravadas.get(r.mes).set(String(r.funcionario_id), { dia: Number(r.dia), origem: r.origem || 'escolha' });
    }
    const cacheMes = new Map();
    function folgasDoMes(m) {
      if (cacheMes.has(m)) return cacheMes.get(m);
      let r;
      if (!inicio || m < inicio) r = new Map(funcs.map((f) => [String(f.id), Number(f.folga_fixa)]));
      else {
        const fixos = new Map([...(gravadas.get(m) || new Map())].map(([id, g]) => [id, g.dia]));
        const anterior = m === inicio ? null : folgasDoMes(mesMais(m, -1));
        r = montarFolgas(funcs, fixos, anterior, m !== inicio && cfg.revezar !== false);
      }
      cacheMes.set(m, r);
      return r;
    }
    /* A semana que vira o mês segue a folga do mês em que começou (o mês da segunda-feira).
     * Pelo dia do calendário, quem tinha quinta num mês e segunda no outro ficava sem folga naquela semana,
     * e outra pessoa ficava com duas. A folga desse mês já está marcada quando a semana começa. */
    const mesDaFolga = (d) => mesDe(monday(D(d)));
    const folgaDe = (id, d) => folgasDoMes(mesDaFolga(d)).get(String(id));
    /* Mês completo: todo mundo da escala já tem o dia gravado (escolha, gestão ou revezamento). */
    const completo = (m) => funcs.length > 0 && funcs.every((f) => (gravadas.get(m) || new Map()).has(String(f.id)));
    /* Quadro do mês: dia de cada pessoa e de onde veio (escolha, gestao, revezamento ou previsao). */
    function quadroFolgas(m) {
      const dias = folgasDoMes(m), g = gravadas.get(m) || new Map();
      return funcs.map((f) => { const k = String(f.id), x = g.get(k); return { id: f.id, dia: dias.get(k), origem: x ? x.origem : (inicio && m >= inicio ? 'previsao' : 'fixa') }; });
    }

    const semana = (d) => Math.round((monday(D(d)) - ref) / 864e5 / 7);
    const turmaDomingo = (d) => {
      const par = ((semana(d) % 2) + 2) % 2 === 0;
      const outra = cfg.turma_domingo_par === 'A' ? 'B' : 'A';
      return par ? cfg.turma_domingo_par : outra;
    };

    const fechado = (d) => { const h = fer.get(iso(D(d))); return !!(h && h.fechado); };

    function base(id, d) {
      d = D(d);
      if (feriasEm(id, d)) return 'V';
      if (fechado(d)) return 'X';
      const f = fMap.get(String(id));
      if (!f) return 'F';
      const w = d.getDay();
      if (w === 0) return f.turma === turmaDomingo(d) ? 'T' : 'F';
      if (w === folgaDe(id, d)) return 'F';
      return 'T';
    }
    function semFeriado(id, d) {
      d = D(d);
      if (feriasEm(id, d)) return 'V';
      if (fechado(d)) return 'X';
      const a = aj.get(`${id}|${iso(d)}`);
      return a && a.status ? a.status : base(id, d);
    }
    const vagas = () => Number(cfg.vagas_feriado) || 2;
    /* Datas com lista de nomes: feriado aberto ou véspera de Natal e Ano Novo. */
    const temLista = (d) => { const k = iso(D(d)); return (fer.has(k) && !fer.get(k).fechado) || vesp.has(k); };
    const especial = (d) => { const k = iso(D(d)); return fer.has(k) || vesp.has(k); };
    /* Quem colocou o nome para trabalhar num feriado aberto. */
    function nomesFeriado(d) {
      const k = iso(D(d));
      return funcs.filter((f) => esc.get(`${f.id}|${k}`) === true && semFeriado(f.id, k) === 'T');
    }
    /* A outra véspera do mesmo ano (24/12 <-> 31/12), se estiver cadastrada. */
    function parVespera(d) {
      const k = iso(D(d));
      if (!vesp.has(k)) return null;
      const md = k.slice(5), o = md === '12-24' ? `${k.slice(0, 4)}-12-31` : md === '12-31' ? `${k.slice(0, 4)}-12-24` : null;
      return o && vesp.has(o) ? o : null;
    }
    /* Uma véspera por pessoa: devolve a outra véspera em que ela já colocou o nome (ou null). */
    function outraVespera(id, d) {
      const o = parVespera(d);
      return o && esc.get(`${id}|${o}`) === true && semFeriado(id, o) === 'T' ? o : null;
    }
    function status(id, d) {
      d = D(d);
      const s = semFeriado(id, d);
      if (s === 'T' && temLista(d)) {
        if (esc.get(`${id}|${iso(d)}`) === true) return 'Hy';
        if (outraVespera(id, d)) return 'Hn';
        return nomesFeriado(d).length >= vagas() ? 'Hn' : 'Hq';
      }
      return s;
    }
    /* ---- cobertura nas férias ----
     * Dia de segunda a sábado, sem feriado nem véspera, em que uma turma fica sem ninguém porque alguém dela está de férias
     * (com cobrir ligado): devolve { turma, cands } com quem da outra turma pode cobrir. Só quando a outra turma tem gente
     * a mais que o mínimo, para ela não ficar descoberta. Quem tem horário próprio no dia (troca de horário) não entra. */
    function lacuna(t, d) {
      d = D(d);
      if (d.getDay() === 0 || especial(d) || fechado(d)) return null;
      const membros = funcs.filter((f) => f.turma === t);
      if (!membros.some((f) => { const r = feriasEm(f.id, d); return r && r.cobrir; })) return null;
      if (membros.some((f) => semFeriado(f.id, d) === 'T')) return null;
      const outra = t === 'A' ? 'B' : 'A', k = iso(d);
      const cands = funcs.filter((f) => f.turma === outra && semFeriado(f.id, d) === 'T' && !((aj.get(`${f.id}|${k}`) || {}).ini))
        .sort((x, y) => String(x.nome).localeCompare(String(y.nome), 'pt-BR') || Number(x.id) - Number(y.id));
      return cands.length > (Number(cfg.cobertura_min_turma) || 1) ? { turma: t, cands } : null;
    }
    const cacheCob = new Map();
    /* Quem cobre outra turma no dia: Map(id -> turma coberta). Reveza pela ordem dos dias com lacuna desde o começo das férias. */
    function coberturaFerias(d) {
      d = D(d);
      const k = iso(d);
      if (cacheCob.has(k)) return cacheCob.get(k);
      const res = new Map();
      for (const t of ['A', 'B']) {
        const l = lacuna(t, d);
        if (!l) continue;
        const r = funcs.filter((f) => f.turma === t).map((f) => feriasEm(f.id, d)).filter((x) => x && x.cobrir).sort((x, y) => (x.inicio < y.inicio ? -1 : 1))[0];
        let n = 0;
        for (let x = fromIso(r.inicio); iso(x) < k; x = addD(x, 1)) if (lacuna(t, x)) n++;
        res.set(String(l.cands[n % l.cands.length].id), t);
      }
      // Horário intermediário (v0.9.1): no dia em que a turma de quem saiu de férias fica sem ninguém (a folga de quem ficou),
      // quem faz o intermediário faz o horário dessa turma, para a abertura não ficar descoberta (regra da gestão).
      if (d.getDay() !== 0 && !especial(d) && !fechado(d)) for (const t of ['A', 'B']) {
        const membros = funcs.filter((f) => f.turma === t);
        if (membros.some((f) => semFeriado(f.id, d) === 'T')) continue;
        const r = membros.map((f) => feriasEm(f.id, d)).find((x) => x && x.intermediario_id);
        const im = r && fMap.get(r.intermediario_id);
        if (!im || im.turma === t || res.has(String(im.id)) || semFeriado(im.id, d) !== 'T' || (aj.get(`${im.id}|${k}`) || {}).ini) continue;
        res.set(String(im.id), t);
      }
      cacheCob.set(k, res);
      return res;
    }
    const cobre = (id, d) => coberturaFerias(d).get(String(id)) || null;
    /* Intermediário na folga (v0.10.2, regra da gestão): sempre que "de" folga (segunda a sábado), "quem" faz o horário
     * intermediário. cfg.inter_folga = { de, quem, ini, fim, desde } (desde: a partir de quando vale; os dias antes não mudam). Vale só se os dois estão na escala e "quem" trabalha no dia. */
    // cfg.inter_folga: uma regra ou uma lista de regras (v0.10.4). "de" pode ser uma pessoa ou uma lista (v0.10.3).
    // interFolga: lista de regras válidas, cada uma { de: [ids], quem, inter, desde }.
    const interFolga = (Array.isArray(cfg.inter_folga) ? cfg.inter_folga : cfg.inter_folga ? [cfg.inter_folga] : []).map((r) => {
      if (!r || r.quem == null || !fMap.has(String(r.quem)) || !isHora(r.ini) || !isHora(r.fim) || r.ini >= r.fim) return null;
      const des = (Array.isArray(r.de) ? r.de : [r.de]).filter((x) => x != null).map(String).filter((x, i, a) => x !== String(r.quem) && fMap.has(x) && a.indexOf(x) === i);
      if (!des.length) return null;
      return { de: des, quem: String(r.quem), inter: [r.ini, r.fim], desde: isIso(r.desde) ? r.desde : null };
    }).filter(Boolean);
    /* Horário intermediário no dia (ou null): o período de férias em que a pessoa faz o intermediário ou, fora disso,
     * a regra da folga ({ inter, funcionario_id: quem folga, folga: true }).
     * Só em dia de trabalho de segunda a sábado, sem feriado nem véspera, e com quem saiu (férias ou folga) na escala. */
    function intermediario(id, d) {
      d = D(d);
      if (d.getDay() === 0 || especial(d) || fechado(d)) return null;
      const k = iso(d);
      const r = ferias.find((x) => x.inter && x.intermediario_id === String(id) && x.inicio <= k && k <= x.fim && fMap.has(x.funcionario_id) && x.funcionario_id !== String(id));
      if (r) return r;
      const regras = interFolga.filter((g) => g.quem === String(id) && !(g.desde && k < g.desde));
      if (!regras.length) return null;
      const a = aj.get(`${id}|${k}`);
      if (a && a.ini) return null;
      if (semFeriado(id, d) !== 'T' || cobre(id, d)) return null;
      for (const g of regras) {
        const quemFolga = g.de.find((x) => semFeriado(x, d) === 'F');
        if (quemFolga) return { inter: g.inter, funcionario_id: quemFolga, folga: true };
      }
      return null;
    }
    const turmaNoDia = (id, d) => { const f = fMap.get(String(id)); return cobre(id, d) || (f && f.turma); };
    function horario(id, d) {
      d = D(d);
      const a = aj.get(`${id}|${iso(d)}`);
      if (a && a.ini && a.fim) return [a.ini, a.fim];
      const hd = horariosEm(d);
      const c = cobre(id, d);
      if (c) return hd[c];
      const im = intermediario(id, d);
      if (im) return im.inter;
      if (d.getDay() !== 0 && vesp.has(iso(d))) return hd.vespera;
      if (d.getDay() === 0 || fer.has(iso(d))) return hd.especial;
      const f = fMap.get(String(id));
      return (f && hd[f.turma]) || ['', ''];
    }
    function extras(id, ano, mes) {
      const n = new Date(ano, mes + 1, 0).getDate();
      let c = 0;
      for (let i = 1; i <= n; i++) { const d = new Date(ano, mes, i); if (d.getDay() === 0 && works(status(id, d))) c++; }
      return c;
    }
    function cobertura(d) {
      d = D(d);
      const on = funcs.filter((f) => works(status(f.id, d)));
      let baixa;
      if (fechado(d)) baixa = false;
      else if (d.getDay() === 0) baixa = on.length < 2;
      else if (temLista(d)) baixa = on.length < vagas();
      else baixa = !['A', 'B'].every((t) => on.filter((f) => turmaNoDia(f.id, d) === t).length >= cfg.cobertura_min_turma);
      return { n: on.length, baixa };
    }
    /* Confere se uma troca faz sentido com a escala atual. Devolve null ou a mensagem do problema. */
    function validarTroca(t) {
      const de = fMap.get(String(t.de_id));
      if (!de) return 'Funcionário não encontrado.';
      const nomeCurto = (f) => String(f.nome).split(' ')[0];
      const diasDaTroca = [t.dia, t.dia_folga, t.dia_cobre].filter((x) => isIso(x));
      if (diasDaTroca.some((x) => feriasEm(de.id, x))) return 'Nesse dia você está de férias.';
      const paraF = t.tipo !== 'horario' && fMap.get(String(t.para_id));
      if (paraF && diasDaTroca.some((x) => feriasEm(paraF.id, x))) return `${nomeCurto(paraF)} está de férias nesse dia.`;
      if (t.tipo === 'horario') {
        if (!isIso(t.dia)) return 'Escolha o dia.';
        if (!isHora(t.ini) || !isHora(t.fim) || t.ini >= t.fim) return 'Confira a entrada e a saída.';
        if (!works(status(de.id, t.dia))) return especial(t.dia) ? 'Nesse feriado você não está na lista de quem trabalha.' : 'Nesse dia você não está na escala.';
        return null;
      }
      const para = fMap.get(String(t.para_id));
      if (!para || String(para.id) === String(de.id)) return 'Escolha o colega.';
      if (!isIso(t.dia_folga) || !isIso(t.dia_cobre) || t.dia_folga === t.dia_cobre) return 'Escolha os dois dias.';
      const df = fromIso(t.dia_folga), dc = fromIso(t.dia_cobre);
      const S = (id, d) => semFeriado(id, d);
      if (t.tipo === 'folga') {
        // Troca de folga é com alguém da outra turma (na mesma turma não faz sentido para a escala).
        if (de.turma === para.turma) return 'A troca de folga é com alguém da outra turma.';
        if (df.getDay() === 0 || dc.getDay() === 0) return 'Troca de folga é só de segunda a sábado. Para domingo, use a troca de domingo.';
        if (especial(t.dia_folga)) return 'No feriado e na véspera não dá para folgar por troca: quem quiser trabalhar coloca o nome na lista.';
        // A folga que cai numa véspera de Natal ou Ano Novo (ou num feriado aberto) pode ir para outro dia:
        // a pessoa passa a poder colocar o nome na lista desse dia, e o colega folga nele.
        if (especial(t.dia_cobre)) {
          if (!temLista(t.dia_cobre)) return 'Nesse feriado a empresa fecha, então não há folga para trocar.';
          if (esc.get(`${para.id}|${iso(dc)}`) === true && S(para.id, dc) === 'T') return `${para.nome.split(' ')[0]} já colocou o nome na lista desse dia.`;
        }
        if (S(de.id, df) !== 'T' || S(para.id, df) !== 'F') return `No dia da sua folga você precisa estar na escala e ${para.nome.split(' ')[0]} de folga.`;
        if (S(de.id, dc) !== 'F' || S(para.id, dc) !== 'T') return `No dia que você cobre, ${para.nome.split(' ')[0]} precisa estar na escala e você de folga.`;
        return null;
      }
      if (t.tipo === 'domingo') {
        if (especial(t.dia_folga) || especial(t.dia_cobre)) return 'Feriado e véspera não entram em troca: quem quiser trabalhar coloca o nome na lista.';
        if (df.getDay() !== 0 || dc.getDay() !== 0) return 'Escolha dois domingos.';
        if (de.turma === para.turma) return 'A troca de domingo é com alguém da outra turma.';
        if (S(de.id, df) !== 'T' || S(para.id, df) !== 'F') return 'No domingo que você quer folgar, você precisa estar escalado e o colega de folga.';
        if (S(de.id, dc) !== 'F' || S(para.id, dc) !== 'T') return 'No domingo que você devolve, o colega precisa estar escalado e você de folga.';
        return null;
      }
      return 'Tipo de troca desconhecido.';
    }
    /* Ajustes que a troca aprovada grava na escala. */
    function ajustesDaTroca(t) {
      if (t.tipo === 'horario') return [{ funcionario_id: t.de_id, data: t.dia, status: null, ini: t.ini, fim: t.fim }];
      return [
        { funcionario_id: t.de_id, data: t.dia_folga, status: 'F' },
        { funcionario_id: t.para_id, data: t.dia_folga, status: 'T' },
        { funcionario_id: t.de_id, data: t.dia_cobre, status: 'T' },
        { funcionario_id: t.para_id, data: t.dia_cobre, status: 'F' }
      ];
    }
    return { ferias, feriasEm, feriasDoMes, cobre, intermediario, interFolga, turmaNoDia, coberturaFerias, cfg, periodos, horariosEm, funcs, fer, vesp, fechado, vagas, temLista, especial, nomesFeriado, parVespera, outraVespera, turmaDomingo, base, semFeriado, status, horario, extras, cobertura, validarTroca, ajustesDaTroca,
      inicio, gravadas, folgasDoMes, folgaDe, mesDaFolga, completo, quadroFolgas };
  }

  /* Vésperas da vez: só as do próximo fim de ano (a partir de desde), para não repetir 24 e 31 do ano seguinte. */
  function vesperasDaVez(lista, desde) {
    const fut = (lista || []).map((v) => Object.assign({}, v, { data: String(v.data).slice(0, 10) }))
      .filter((v) => v.data >= desde).sort((a, b) => (a.data < b.data ? -1 : 1));
    if (!fut.length) return [];
    const ano = fut[0].data.slice(0, 4);
    return fut.filter((v) => v.data.slice(0, 4) === ano);
  }

  return { iso, fromIso, addD, monday, isIso, vesperasDaVez, isHora, isMes, mesDe, mesMais, works, categoria, montarFolgas, proximoDia, DIAS_FOLGA, WD, WDL, MES, MESL, CONFIG_PADRAO, criar };
});
