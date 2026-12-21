/* Folha da escala do mês para imprimir (A4 em pé). Usada pelo navegador e pelos testes.
 *
 * montar(E, opcoes) devolve o HTML da folha. E é o objeto de Escala.criar(estado).
 * opcoes: { ano, mes (0 a 11), agora (Date), versao ('v0.7.4'), quem (nome de quem imprimiu), logo (src) }
 *
 * Uma linha por dia: quem trabalha e em que horário, quem está de folga, domingo com a turma,
 * feriados e vésperas com os nomes da lista e o horário. Embaixo, a folga da semana de cada pessoa
 * no mês, os domingos extras e os horários das turmas. Rodapé com a data de impressão.
 *
 * ponto(E, opcoes) devolve a folha de ponto do mês: uma página A4 por funcionário, com a escala prevista de cada dia,
 * as colunas de entrada, intervalo, saída e assinatura, as folgas da escala 5x2, as férias e o resumo do mês.
 * opcoes: as mesmas de montar, mais ids (lista de ids de funcionário; sem ela, todos da escala).
 * Ponto digital (v0.10.0): com preenchida e batidas (e ajustes), as colunas de entrada, intervalo e saída saem das batidas do app,
 * com * no horário ajustado pela gestão e a justificativa em Observações. Sem preenchida, a folha sai em branco, para preencher à mão.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./escala'));
  else root.Folha = factory(root.Escala);
})(typeof self !== 'undefined' ? self : this, function (Escala) {
  const { iso, WD, WDL, MESL, works } = Escala;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const first = (s) => { const n = String(s || '').trim().split(' ')[0]; return n ? n[0].toUpperCase() + n.slice(1) : n; };
  const pad = (n) => String(n).padStart(2, '0');
  const faixa = (h) => (h && h[0] && h[1] ? `${h[0]}–${h[1]}` : '');
  const ORIGEM = { escolha: 'escolheu', gestao: 'gestão', revezamento: 'revezamento', previsao: 'previsão', fixa: 'fixa' };

  /* O que vai na célula de cada pessoa num dia. */
  function celula(E, f, d) {
    const s = E.status(f.id, d);
    if (works(s)) {
      const c = E.cobre ? E.cobre(f.id, d) : null, im = !c && E.intermediario ? E.intermediario(f.id, d) : null;
      return { cls: c || im ? 't c' : 't', txt: faixa(E.horario(f.id, d)) + (c ? ` (${c})` : im ? ' (I)' : '') };
    }
    if (s === 'V') return { cls: 'v', txt: 'férias' };
    if (s === 'X') return { cls: 'x', txt: 'fechado' };
    if (s === 'Hq') return { cls: 'q', txt: 'vaga' };
    return { cls: 'f', txt: 'folga' };
  }

  /* Observação do dia: domingo com a turma, feriado ou véspera com a lista. */
  function observacao(E, d) {
    const k = iso(d), h = E.fer.get(k), v = E.vesp.get(k), partes = [];
    if (h || v) {
      const nome = `<b>${esc((h || v).nome)}</b>`;
      if (h && h.fechado) partes.push(`${nome} · empresa fechada`);
      else {
        const nomes = E.nomesFeriado(k), V = E.vagas();
        const lista = nomes.length ? nomes.map((f) => esc(first(f.nome))).join(', ') : 'ninguém na lista';
        const hd = E.horariosEm ? E.horariosEm(d) : E.cfg.horarios;
        const hr = v && d.getDay() !== 0 ? hd.vespera : hd.especial;
        partes.push(`${nome} · <span class="m">${faixa(hr)}</span> · ${lista} (<span class="m">${nomes.length}</span> de <span class="m">${V}</span>)`);
      }
    }
    if (d.getDay() === 0 && !(h && h.fechado)) partes.push(`Domingo extra: turma ${E.turmaDomingo(d)}`);
    // Férias: começo e volta, e quem cobre a turma que ficou sem ninguém.
    const dm = (x) => `${x.slice(8, 10)}/${x.slice(5, 7)}`;
    const ontem = iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
    for (const r of E.ferias || []) {
      const f = E.funcs.find((x) => String(x.id) === r.funcionario_id);
      if (!f) continue;
      const im = r.intermediario_id && E.funcs.find((x) => String(x.id) === r.intermediario_id);
      if (r.inicio === k) partes.push(`<b>Férias de ${esc(first(f.nome))}</b> até <span class="m">${dm(r.fim)}</span>${im ? `; ${esc(first(im.nome))} ${r.inter ? `no horário intermediário, <span class="m">${faixa(r.inter)}</span>` : 'substitui na folga de quem ficou na turma'}` : ''}`);
      if (r.fim === ontem && im && r.inter) partes.push(`${esc(first(im.nome))} volta ao horário da turma ${esc(im.turma)}`);
      if (r.fim === ontem) partes.push(`${esc(first(f.nome))} volta das férias`);
    }
    if (E.coberturaFerias) for (const [id, t] of E.coberturaFerias(d)) {
      const f = E.funcs.find((x) => String(x.id) === id);
      if (f) partes.push(`${esc(first(f.nome))} cobre a turma ${t}`);
    }
    const mud = (E.periodos || []).find((p) => p.desde === k && (p.A || p.B));
    if (mud) partes.unshift(`<b>Horário novo a partir de hoje</b>: ${['A', 'B'].filter((t) => mud[t]).map((t) => `turma ${t} <span class="m">${faixa(mud[t])}</span>`).join(', ')}`);
    return partes.join('<br>');
  }

  function montar(E, o) {
    const ano = o.ano, mes = o.mes, agora = o.agora || new Date();
    // o.desde (v0.10.3): a folha começa nesse dia (o mês atual sai de hoje até o fim, sem os dias que já passaram).
    const nMes = new Date(ano, mes + 1, 0).getDate();
    const todos = [...Array(nMes)].map((_, i) => new Date(ano, mes, i + 1));
    const dias = todos.filter((d) => !o.desde || iso(d) >= o.desde);
    if (!dias.length) dias.push(todos[nMes - 1]);
    const n = dias.length, parcial = dias.length < nMes;
    const funcs = E.funcs.slice().sort((a, b) => (a.turma === b.turma ? 0 : a.turma < b.turma ? -1 : 1));
    const titulo = `${MESL[mes]} de ${ano}`;
    const m = `${ano}-${pad(mes + 1)}`;

    const cab = funcs.map((f) => `<th class="p"><span class="nm">${esc(first(f.nome))}</span><span class="tu">turma ${esc(f.turma)}</span></th>`).join('');
    const linhas = dias.map((d) => {
      const cls = [d.getDay() === 0 ? 'dom' : '', d.getDay() === 1 ? 'seg' : '', E.especial(d) ? 'esp' : ''].filter(Boolean).join(' ');
      const cels = funcs.map((f) => { const c = celula(E, f, d); return `<td class="${c.cls}">${c.txt}</td>`; }).join('');
      return `<tr${cls ? ` class="${cls}"` : ''}><th class="d"><span class="m">${pad(d.getDate())}</span> ${WD[d.getDay()]}</th>${cels}<td class="ob">${observacao(E, d)}</td></tr>`;
    }).join('');

    const quadro = funcs.length ? E.quadroFolgas(m) : [];
    const folgas = funcs.map((f) => {
      const q = quadro.find((x) => String(x.id) === String(f.id));
      const dia = q && q.dia ? WDL[q.dia] : '—';
      const nota = q && q.origem === 'previsao' ? ' (previsão)' : '';
      return `<span><b>${esc(first(f.nome))}</b> ${dia}${nota}</span>`;
    }).join('');
    // Começo do mês no meio de uma semana: até o domingo vale a folga do mês anterior (a semana começou nele).
    // Só avisa se alguém muda de dia de um mês para o outro (se ficou igual, não faz diferença).
    const antes = E.folgasDoMes ? E.folgasDoMes(Escala.mesMais(m, -1)) : null, agoraF = E.folgasDoMes ? E.folgasDoMes(m) : null;
    const mudou = antes && funcs.some((f) => antes.get(String(f.id)) !== agoraF.get(String(f.id)));
    const herdados = E.mesDaFolga && mudou ? dias.filter((d) => d.getDay() >= 1 && d.getDay() <= 4 && E.mesDaFolga(d) !== m) : [];
    const herda = herdados.length && funcs.length
      ? `<span class="fl-herda">${herdados.length > 1 ? `De ${pad(herdados[0].getDate())} a ${pad(herdados[herdados.length - 1].getDate())}/${pad(mes + 1)}` : `Em ${pad(herdados[0].getDate())}/${pad(mes + 1)}`} vale a folga de ${MESL[(mes + 11) % 12]}, porque a semana começou em ${MESL[(mes + 11) % 12]}.</span>`
      : '';
    // Domingos do mês por pessoa (v0.10.3): os dias de folga e os de domingo extra, para a escala caber numa folha só com tudo.
    const doms = dias.filter((d) => d.getDay() === 0);
    const lista = (ds) => { const n = ds.map((d) => pad(d.getDate())); return n.length ? `<span class="m">${n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}` : n[0]}</span>` : '—'; };
    // Como funcionam as folgas (v0.10.5): semana, domingo alternado e folga rotativa com exemplo de quem folga em que dia.
    const rotTxt = (() => {
      if (!E.folgasDoMes || !funcs.length) return '';
      const mapa = (mm) => E.folgasDoMes(mm), igual = (a, b) => funcs.every((f) => a.get(String(f.id)) === b.get(String(f.id)));
      const nome = (mm) => MESL[Number(mm.slice(5, 7)) - 1];
      const fr = [
        '<span><b>Semana:</b> de segunda a sábado cada pessoa trabalha 5 dias e folga 1, num dia de segunda a quinta que é só dela no mês.</span>',
        '<span><b>Domingo:</b> é a segunda folga da semana, alternada por turma: num domingo a turma A trabalha e a B folga, no seguinte é o contrário. Quem trabalha no domingo faz dia extra, fora do 5x2.</span>'
      ];
      if (E.cfg && E.cfg.revezar === false) return fr.join('');
      const ant = Escala.mesMais(m, -1), p1 = Escala.mesMais(m, 1), p2 = Escala.mesMais(m, 2);
      const rot = ['A folga da semana é rotativa e muda de dia na virada do mês.'];
      if (agoraF && antes && !(E.cfg && E.cfg.folgas_inicio && ant < E.cfg.folgas_inicio) && igual(agoraF, antes)) rot.push(`As folgas de ${MESL[mes]} repetem as de ${nome(ant)}.`);
      const m1 = mapa(p1);
      // Exemplo: o último mês antes da troca e o mês em que a folga muda.
      let deM = m, paraM = p1;
      if (igual(m1, agoraF)) {
        rot.push(`Em ${nome(p1)}, as folgas repetem as de ${MESL[mes]}.`);
        if (!igual(mapa(p2), m1)) { rot.push(`Em ${nome(p2)}, a folga de cada um muda de dia.`); deM = p1; paraM = p2; } else paraM = null;
      } else rot.push(`Em ${nome(p1)}, a folga de cada um muda de dia.`);
      fr.push(`<span><b>Folga rotativa:</b> ${rot.join(' ')}</span>`);
      if (paraM) {
        const a = mapa(deM), b = mapa(paraM), ord = funcs.slice().sort((x, y) => (a.get(String(x.id)) || 9) - (a.get(String(y.id)) || 9));
        const lst = (mp) => ord.filter((f) => mp.get(String(f.id))).map((f) => `${esc(first(f.nome))} ${WDL[mp.get(String(f.id))]}`);
        const junta = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0] || '');
        const seguinte = ord.every((f) => { const x = a.get(String(f.id)), y = b.get(String(f.id)); return x && y && y === (x % 4) + 1; });
        if (lst(a).length && lst(b).length) fr.push(`<span><b>Exemplo:</b> em ${nome(deM)}, ${junta(lst(a))}; em ${nome(paraM)}, ${junta(lst(b))}${seguinte ? ' (cada um vai para o dia seguinte; quem folgava na quinta vai para a segunda)' : ''}.</span>`);
      }
      return fr.join('');
    })();
    const extras = funcs.map((f) => {
      const tr = doms.filter((d) => works(E.status(f.id, d))), fe = doms.filter((d) => E.status(f.id, d) === 'V'), fo = doms.filter((d) => !tr.includes(d) && !fe.includes(d));
      return `<span><b>${esc(first(f.nome))}</b> folga ${lista(fo)} · extra ${lista(tr)}${fe.length ? ` · férias ${lista(fe)}` : ''}</span>`;
    }).join('');
    // Horários do mês: se mudaram no meio do mês, mostra até quando valeu o antigo e desde quando vale o novo.
    const ddmm = (k) => `${k.slice(8, 10)}/${k.slice(5, 7)}`;
    const hIni = E.horariosEm ? E.horariosEm(dias[0]) : E.cfg.horarios, hFim = E.horariosEm ? E.horariosEm(dias[n - 1]) : E.cfg.horarios;
    const doMes = (E.periodos || []).filter((p) => p.desde > iso(dias[0]) && p.desde <= iso(dias[n - 1]));
    const hor = (k) => {
      if (faixa(hIni[k]) === faixa(hFim[k])) return `<span class="m">${faixa(hFim[k])}</span>`;
      const p = doMes.filter((x) => x[k]).pop();
      const ontem = p ? iso(new Date(Number(p.desde.slice(0, 4)), Number(p.desde.slice(5, 7)) - 1, Number(p.desde.slice(8, 10)) - 1)) : '';
      return p ? `<span class="m">${faixa(hIni[k])}</span> até ${ddmm(ontem)}, <span class="m">${faixa(hFim[k])}</span> a partir de ${ddmm(p.desde)}` : `<span class="m">${faixa(hFim[k])}</span>`;
    };
    const mudanca = doMes.filter((p) => p.A || p.B).map((p) => {
      const d = new Date(Number(p.desde.slice(0, 4)), Number(p.desde.slice(5, 7)) - 1, Number(p.desde.slice(8, 10)));
      return `<p class="fl-aviso">A partir de ${WDL[d.getDay()]}, ${ddmm(p.desde)}, a escala passa a ser 5x2: ${['A', 'B'].filter((t) => p[t]).map((t) => `turma ${t} das <span class="m">${p[t][0]}</span> às <span class="m">${p[t][1]}</span>`).join(' e ')}.${p.motivo ? `<span class="fl-mot">${esc(p.motivo)}</span>` : ''}</p>`;
    }).join('');
    const ferM = E.feriasDoMes ? E.feriasDoMes(ano, mes) : [];
    const ferTxt = ferM.map((r) => {
      const f = E.funcs.find((x) => String(x.id) === r.funcionario_id), im = r.intermediario_id && E.funcs.find((x) => String(x.id) === r.intermediario_id);
      return `<span><b>${esc(first(f.nome))}</b> de <span class="m">${ddmm(r.inicio)}</span> a <span class="m">${ddmm(r.fim)}</span>${im ? `, com ${esc(first(im.nome))} ${r.inter ? `no horário intermediário <span class="m">${faixa(r.inter)}</span>` : `substituindo na folga da turma ${esc(f.turma)}`}` : ''}</span>`;
    }).join('');
    // Intermediário na folga (v0.10.2): explica o "(I)" quando a regra aparece no mês.
    const nomeF = (id) => esc(first((E.funcs.find((x) => String(x.id) === String(id)) || {}).nome || ''));
    const regrasIF = (E.interFolga || []).filter((g) => dias.some((d) => { const r = E.intermediario && E.intermediario(g.quem, d); return r && r.folga && g.de.includes(r.funcionario_id) && works(E.status(g.quem, d)); }));
    const interFolgaTxt = regrasIF.length ? ` <div class="hr"><h3>Horário intermediário ("(I)" na célula)</h3><p class="fl-dom">${regrasIF.map((g) => `<span>Quando ${g.de.map(nomeF).join(' ou ')} folga, ${nomeF(g.quem)} trabalha das <span class="m">${g.inter[0]}</span> às <span class="m">${g.inter[1]}</span>, entre as duas turmas.</span>`).join('')}</p></div>` : '';
    const quando = `${pad(agora.getDate())}/${pad(agora.getMonth() + 1)}/${agora.getFullYear()} às ${pad(agora.getHours())}:${pad(agora.getMinutes())}`;
    const vazio = !funcs.length ? '<p class="vz">Ainda não há funcionários na escala.</p>' : '';

    return `<article class="fl" aria-label="Escala de ${titulo}">
<header class="fl-top">
 <div class="fl-marca">${o.logo ? `<img src="${esc(o.logo)}" width="28" height="28" alt="">` : ''}<div><b>Escala 5x2</b><span>quadro da equipe</span></div></div>
 <div class="fl-mes"><span>Escala de</span><b>${titulo[0].toUpperCase() + titulo.slice(1)}</b>${parcial ? `<span class="fl-per">de <span class="m">${pad(dias[0].getDate())}/${pad(mes + 1)}</span> a <span class="m">${pad(dias[n - 1].getDate())}/${pad(mes + 1)}</span></span>` : ''}</div>
</header>
${mudanca}${vazio || `<table class="fl-tab">
 <colgroup><col class="cd">${funcs.map(() => '<col>').join('')}<col class="co"></colgroup>
 <thead><tr><th class="d">Dia</th>${cab}<th class="ob">Domingos, feriados e vésperas</th></tr></thead>
 <tbody>${linhas}</tbody>
</table>`}
<section class="fl-res">
 <div><h3>Folga da semana em ${MESL[mes]}</h3><p>${folgas}</p>${herda}</div>
 <div><h3>Domingos ${parcial ? `de ${pad(dias[0].getDate())} a ${pad(dias[n - 1].getDate())}/${pad(mes + 1)}` : 'no mês'}</h3><p class="fl-dom">${extras}</p></div>
${ferTxt ? ` <div class="hr"><h3>Férias no mês</h3><p>${ferTxt}</p><span class="fl-herda">Nos dias de férias a pessoa sai da escala e as folgas e os horários da equipe são recalculados. "(A)" ou "(B)" na célula: a pessoa substitui na turma que ficou sem ninguém e faz o horário dela.${ferM.some((r) => r.inter) ? ' "(I)": horário intermediário.' : ''}</span></div>` : ''}
${rotTxt ? ` <div class="hr"><h3>Como funcionam as folgas</h3><p class="fl-dom fl-como">${rotTxt}</p></div>` : ''}
${interFolgaTxt}
 <div class="hr"><h3>Horários</h3><p><span>Turma A ${hor('A')}</span><span>Turma B ${hor('B')}</span><span>Domingo e feriado ${hor('especial')}</span><span>Vésperas 24 e 31/12 ${hor('vespera')}</span></p></div>
</section>
<p class="fl-leg">Horário na célula: trabalha · <b>folga</b>: dia de folga · <b>vaga</b>: feriado ou véspera com vaga aberta, entra quem colocar o nome · <b>fechado</b>: empresa fechada${ferTxt ? ' · <b>férias</b>: fora da escala' : ''}. Lista de feriados e vésperas como estava na hora da impressão.</p>
<footer class="fl-pe"><span>Impresso${o.quem ? ` por ${esc(o.quem)}` : ''} em <span class="m">${quando}</span></span><span>by: efcsys <span class="m">${esc(o.versao || '')}</span></span></footer>
</article>`;
  }

  /* ---------- folha de ponto ---------- */
  /* O que a escala prevê para a pessoa no dia: { tipo, prev, nota }.
   * tipo: trabalho (abre as colunas de ponto), folga, domingo (folga no domingo), feriado, fechado, ferias, vaga. */
  function previsto(E, f, d) {
    const s = E.status(f.id, d), k = iso(d), h = E.fer.get(k), v = E.vesp.get(k), nome = (h || v) ? (h || v).nome : '';
    if (s === 'V') return { tipo: 'ferias', prev: 'Férias', nota: '' };
    if (s === 'X') return { tipo: 'fechado', prev: 'Feriado', nota: `${nome}, empresa fechada` };
    if (works(s)) {
      const c = E.cobre ? E.cobre(f.id, d) : null, im = !c && E.intermediario ? E.intermediario(f.id, d) : null, notas = [];
      if (s === 'Hy') notas.push(nome);
      else if (d.getDay() === 0) notas.push('domingo extra');
      if (c) notas.push(`cobre turma ${c}`);
      if (im) notas.push('intermediário');
      return { tipo: 'trabalho', prev: faixa(E.horario(f.id, d)), nota: notas.join(', ') };
    }
    if (s === 'Hq') return { tipo: 'vaga', prev: nome, nota: 'vaga aberta: se colocar o nome na lista, trabalha' };
    if (s === 'Hn') return { tipo: 'feriado', prev: 'Folga', nota: nome };
    if (d.getDay() === 0) return { tipo: 'domingo', prev: 'Folga', nota: 'domingo, escala 5x2' };
    return { tipo: 'folga', prev: 'Folga', nota: 'escala 5x2' };
  }

  const NOMES_BAT = ['Entrada', 'Saída intervalo', 'Volta intervalo', 'Saída'];
  function pontoDe(E, f, o) {
    const ano = o.ano, mes = o.mes, n = new Date(ano, mes + 1, 0).getDate();
    // Batidas do app (folha preenchida): fid|data -> [entrada, saída intervalo, volta intervalo, saída].
    const pre = !!o.preenchida, bat = new Map(), ajs = new Map();
    if (pre) {
      for (const b of o.batidas || []) {
        if (String(b.funcionario_id) !== String(f.id) || !(b.tipo >= 0 && b.tipo <= 3)) continue;
        const v = bat.get(b.data) || [null, null, null, null]; v[b.tipo] = b; bat.set(b.data, v);
      }
      for (const a of o.ajustes || []) if (String(a.funcionario_id) === String(f.id)) { const l = ajs.get(a.data) || []; l.push(a); ajs.set(a.data, l); }
    }
    const hb = (b) => (b ? `<span class="m">${esc(b.hora)}${b.ajustado ? '*' : ''}</span>` : '');
    let diasCompletos = 0, nAjustes = 0, diasFora = 0;
    const dias = [...Array(n)].map((_, i) => new Date(ano, mes, i + 1));
    const m = `${ano}-${pad(mes + 1)}`, nm = esc(f.nome), pn = esc(first(f.nome));
    const dm = (k) => `${k.slice(8, 10)}/${k.slice(5, 7)}`, dma = (k) => `${dm(k)}/${k.slice(0, 4)}`;
    const cont = { trabalho: 0, folga: 0, domingo: 0, feriado: 0, fechado: 0, ferias: 0, vaga: 0, extra: 0, cobre: 0, inter: 0 };
    const interDe = new Set();
    const linhas = dias.map((d) => {
      const p = previsto(E, f, d);
      cont[p.tipo]++;
      if (p.tipo === 'trabalho' && d.getDay() === 0) cont.extra++;
      if (p.tipo === 'trabalho' && E.cobre && E.cobre(f.id, d)) cont.cobre++;
      const imr = p.tipo === 'trabalho' && E.intermediario && !(E.cobre && E.cobre(f.id, d)) ? E.intermediario(f.id, d) : null;
      if (imr) { cont.inter++; if (!imr.folga || ![...interDe].some((x) => x.folga && x.funcionario_id === imr.funcionario_id)) interDe.add(imr); }
      const cls = [d.getDay() === 0 ? 'dom' : '', d.getDay() === 1 ? 'seg' : '', p.tipo].filter(Boolean).join(' ');
      const dia = `<th class="d"><span class="m">${pad(d.getDate())}</span> ${WD[d.getDay()]}</th>`;
      const prev = `<td class="pv">${p.tipo === 'trabalho' ? `<span class="m">${p.prev}</span>` : `<b>${esc(p.prev)}</b>`}${p.nota ? `<span class="nt">${esc(p.nota)}</span>` : ''}</td>`;
      const aberto = p.tipo === 'trabalho' || p.tipo === 'vaga';
      const marca = { folga: 'Folga referente à escala 5x2', domingo: 'Folga (domingo) referente à escala 5x2', feriado: 'Folga no feriado', fechado: 'Empresa fechada', ferias: 'Férias' }[p.tipo];
      // Hora extra: duas colunas abertas em todo dia, menos nas férias (folga e feriado também, se chamarem para trabalhar).
      // Observações: aberta em todo dia, férias também.
      const k = iso(d), v = bat.get(k), lista = ajs.get(k) || [];
      const tem = v && v.some(Boolean);
      // Curto, para caber em duas linhas da célula (a folha precisa ficar numa página): a justificativa inteira fica no app, em Ponto.
      const curto = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
      const notas = lista.map((a) => { const ini = `${NOMES_BAT[a.tipo]} ${a.de ? `era ${a.de}` : 'lançada'}: `; return esc(ini + curto(String(a.justificativa || '').trim(), Math.max(20, 72 - ini.length))); });
      nAjustes += lista.length;
      if (tem && v.every(Boolean)) diasCompletos++;
      let reg;
      if (aberto) reg = `<td>${hb(v && v[0])}</td><td>${hb(v && v[1])}</td><td>${hb(v && v[2])}</td><td>${hb(v && v[3])}</td><td class="he"></td><td class="he"></td><td class="ob">${notas.join('<br>')}</td>`;
      else if (p.tipo === 'ferias') reg = `<td class="fx" colspan="6">${marca}</td><td class="ob"></td>`;
      else if (tem) {
        // Chamado numa folga, feriado ou dia fechado: as batidas entram como hora extra (primeira e última), e Observações diz o resto.
        diasFora++;
        const bs = v.filter(Boolean), ult = bs[bs.length - 1];
        const fora = `Trabalhou fora da escala: ${bs.map((b) => `${NOMES_BAT[b.tipo].toLowerCase()} ${esc(b.hora)}${b.ajustado ? '*' : ''}`).join(', ')}`;
        reg = `<td class="fx" colspan="4">${marca}</td><td class="he">${hb(bs[0])}</td><td class="he">${bs.length > 1 ? hb(ult) : ''}</td><td class="ob">${[fora, ...notas].join('<br>')}</td>`;
      } else reg = `<td class="fx" colspan="4">${marca}</td><td class="he"></td><td class="he"></td><td class="ob">${notas.join('<br>')}</td>`;
      return `<tr class="${cls}">${dia}${prev}${reg}</tr>`;
    }).join('');

    // Cabeçalho: turma, horário do mês (com antes e depois se mudou), folga da semana no mês.
    const hI = E.horariosEm(dias[0])[f.turma], hF = E.horariosEm(dias[n - 1])[f.turma];
    const mud = (E.periodos || []).filter((p) => p[f.turma] && p.desde > iso(dias[0]) && p.desde <= iso(dias[n - 1])).pop();
    const horTxt = faixa(hI) === faixa(hF) || !mud ? `<span class="m">${faixa(hF)}</span>` : `<span class="m">${faixa(hI)}</span> até ${dm(iso(new Date(Number(mud.desde.slice(0, 4)), Number(mud.desde.slice(5, 7)) - 1, Number(mud.desde.slice(8, 10)) - 1)))}, <span class="m">${faixa(hF)}</span> a partir de ${dm(mud.desde)}`;
    const q = E.quadroFolgas(m).find((x) => String(x.id) === String(f.id));
    const folgaDia = q && q.dia ? WDL[q.dia] : '—';
    const fer = (E.feriasDoMes ? E.feriasDoMes(ano, mes) : []);
    const minhas = fer.filter((r) => r.funcionario_id === String(f.id));
    const deOutros = fer.filter((r) => r.funcionario_id !== String(f.id));
    const nomeDe = (r) => esc(first((E.funcs.find((x) => String(x.id) === r.funcionario_id) || {}).nome));
    const ferInfo = minhas.length ? `<div><span>Férias</span><b>${minhas.map((r) => `<span class="m">${dma(r.inicio)}</span> a <span class="m">${dma(r.fim)}</span>`).join('; ')}</b></div>` : '';

    // Explicação no pé da folha.
    const expl = [`<b>As folgas desta folha são referentes à escala 5x2.</b> De segunda a sábado cada pessoa trabalha 5 dias e folga 1, num dia de segunda a quinta que é só dela no mês (em ${MESL[mes]}, a folga de ${pn} é ${folgaDia === '—' ? 'sem dia marcado' : `na ${folgaDia}`}). O domingo é a segunda folga da semana. Quando a turma trabalha no domingo, é dia extra, fora do 5x2.`];
    if (mud) expl.push(`<b>Horário novo a partir de ${dm(mud.desde)}:</b> turma ${esc(f.turma)} das <span class="m">${mud[f.turma][0]}</span> às <span class="m">${mud[f.turma][1]}</span>.${mud.motivo ? ` ${esc(mud.motivo)}` : ''}`);
    if (minhas.length) expl.push(`Nos dias marcados como férias, ${pn} está fora da escala, e as folgas e os horários da equipe foram recalculados sem ${pn}.`);
    if (cont.cobre) expl.push(`Nos dias com "cobre turma", ${pn} faz o horário da outra turma, que ficou sem ninguém por causa das férias de ${deOutros.map(nomeDe).join(' e ') || 'um colega'}.`);
    if (cont.inter) {
      const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i), ids = [...interDe];
      const porque = [['férias', ids.filter((r) => !r.folga)], ['folga', ids.filter((r) => r.folga)]].filter((x) => x[1].length)
        .map(([t, rs]) => `${t === 'folga' ? 'na folga' : 'por causa das férias'} de ${uniq(rs.map(nomeDe)).join(' e ')}`).join(' e ');
      expl.push(`Nos dias com "intermediário", ${pn} trabalha ${uniq(ids.map((r) => `das ${r.inter[0]} às ${r.inter[1]}`)).join(' ou ')}, entre as duas turmas, ${porque}.`);
    }
    if (cont.vaga) expl.push('Feriado ou véspera com vaga aberta: se colocar o nome na lista, trabalha no horário do feriado e marca o ponto normalmente.');
    if (pre) expl.push('Horários das batidas no app, com a hora do servidor (fuso de Aracaju), para controle interno. Com *: ajustado pela gestão, com a justificativa em Observações. Batidas numa folga ou feriado entram como hora extra.');
    else expl.push('Hora extra: anote o início e o fim nas colunas de hora extra do dia, também se precisar trabalhar numa folga ou num feriado.');
    expl.push('Escala como estava na hora da impressão. Se houver troca aprovada depois, imprima de novo.');

    const res = [
      ['Dias de trabalho na escala', cont.trabalho],
      ['Folgas da escala 5x2 (segunda a quinta)', cont.folga],
      ['Domingos de folga', cont.domingo],
      ['Domingos extras', cont.extra],
      ['Feriados de folga ou empresa fechada', cont.feriado + cont.fechado],
      ...(cont.vaga ? [['Feriados com vaga aberta', cont.vaga]] : []),
      ...(cont.ferias ? [['Dias de férias', cont.ferias]] : []),
      ...(cont.cobre ? [['Dias cobrindo a outra turma', cont.cobre]] : []),
      ...(cont.inter ? [['Dias no horário intermediário', cont.inter]] : []),
      ...(pre ? [['Dias com as quatro batidas', diasCompletos], ['Ajustes da gestão', nAjustes]] : []),
      ...(pre && diasFora ? [['Dias trabalhados fora da escala', diasFora]] : [])
    ].map(([l, v]) => `<div><span>${l}</span><b class="m">${v}</b></div>`).join('');
    const agora = o.agora || new Date();
    const quando = `${pad(agora.getDate())}/${pad(agora.getMonth() + 1)}/${agora.getFullYear()} às ${pad(agora.getHours())}:${pad(agora.getMinutes())}`;
    const titulo = `${MESL[mes][0].toUpperCase()}${MESL[mes].slice(1)} de ${ano}`;

    return `<article class="fl pt" aria-label="Folha de ponto de ${nm}, ${MESL[mes]} de ${ano}">
<header class="fl-top">
 <div class="fl-marca">${o.logo ? `<img src="${esc(o.logo)}" width="28" height="28" alt="">` : ''}<div><b class="pt-tit">Folha de ponto</b></div></div>
 <div class="fl-mes"><span>Mês de</span><b>${titulo}</b></div>
</header>
<section class="pt-id">
 <div class="pt-nome"><span>Funcionário</span><b>${nm}</b></div>
 <div><span>Turma</span><b>${esc(f.turma)}, ${horTxt}</b></div>
 <div><span>Folga da semana</span><b>${folgaDia}${q && q.origem === 'previsao' ? ' (previsão)' : ''}</b></div>
 <div><span>Período</span><b><span class="m">01/${pad(mes + 1)}/${ano}</span> a <span class="m">${pad(n)}/${pad(mes + 1)}/${ano}</span></b></div>
 ${ferInfo}
</section>
<table class="pt-tab">
 <colgroup><col class="cd"><col class="cp"><col class="ch"><col class="ch"><col class="ch"><col class="ch"><col class="ce"><col class="ce"><col class="ca"></colgroup>
 <thead><tr><th class="d" rowspan="2">Dia</th><th class="pv" rowspan="2">Escala</th><th rowspan="2">Entrada</th><th rowspan="2">Saída intervalo</th><th rowspan="2">Volta intervalo</th><th rowspan="2">Saída</th><th class="he" colspan="2">Hora extra</th><th class="ob" rowspan="2">Observações</th></tr><tr><th class="he">Início</th><th class="he">Fim</th></tr></thead>
 <tbody>${linhas}</tbody>
</table>
<section class="pt-res"><div class="pt-tot"><h3>Resumo do mês</h3>${res}</div><div class="pt-exp"><h3>Sobre as folgas</h3>${expl.map((x) => `<p>${x}</p>`).join('')}</div></section>
<section class="pt-ass"><div><span></span>Assinatura do funcionário</div><div><span></span>Assinatura da gestão</div></section>
<footer class="fl-pe"><span>Impresso${o.quem ? ` por ${esc(o.quem)}` : ''} em <span class="m">${quando}</span></span><span>by: efcsys <span class="m">${esc(o.versao || '')}</span></span></footer>
</article>`;
  }

  /* Folha de ponto do mês: uma página por funcionário (ids escolhidos ou todos da escala, turma A primeiro). */
  function ponto(E, o) {
    const ids = Array.isArray(o.ids) && o.ids.length ? o.ids.map(String) : null;
    const funcs = E.funcs.filter((f) => !ids || ids.includes(String(f.id)))
      .sort((a, b) => (a.turma === b.turma ? String(a.nome).localeCompare(String(b.nome), 'pt-BR') : a.turma < b.turma ? -1 : 1));
    if (!funcs.length) return '<article class="fl pt"><p class="vz">Ninguém na escala para imprimir a folha de ponto.</p></article>';
    return funcs.map((f) => pontoDe(E, f, o)).join('\n');
  }

  return { montar, celula, observacao, ponto, previsto };
});
