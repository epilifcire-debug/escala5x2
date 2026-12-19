/* Folha da escala do mês para imprimir (A4 em pé). Usada pelo navegador e pelos testes.
 *
 * montar(E, opcoes) devolve o HTML da folha. E é o objeto de Escala.criar(estado).
 * opcoes: { ano, mes (0 a 11), agora (Date), versao ('v0.7.4'), quem (nome de quem imprimiu), logo (src) }
 *
 * Uma linha por dia: quem trabalha e em que horário, quem está de folga, domingo com a turma,
 * feriados e vésperas com os nomes da lista e o horário. Embaixo, a folga da semana de cada pessoa
 * no mês, os domingos extras e os horários das turmas. Rodapé com a data de impressão.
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
    if (works(s)) return { cls: 't', txt: faixa(E.horario(f.id, d)) };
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
    const mud = (E.periodos || []).find((p) => p.desde === k && (p.A || p.B));
    if (mud) partes.unshift(`<b>Horário novo a partir de hoje</b>: ${['A', 'B'].filter((t) => mud[t]).map((t) => `turma ${t} <span class="m">${faixa(mud[t])}</span>`).join(', ')}`);
    return partes.join('<br>');
  }

  function montar(E, o) {
    const ano = o.ano, mes = o.mes, agora = o.agora || new Date();
    const n = new Date(ano, mes + 1, 0).getDate();
    const dias = [...Array(n)].map((_, i) => new Date(ano, mes, i + 1));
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
    const extras = funcs.map((f) => `<span><b>${esc(first(f.nome))}</b> <span class="m">${E.extras(f.id, ano, mes)}</span></span>`).join('');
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
      return `<p class="fl-aviso">A partir de ${WDL[d.getDay()]}, ${ddmm(p.desde)}, a escala passa a ser 5x2: ${['A', 'B'].filter((t) => p[t]).map((t) => `turma ${t} das <span class="m">${p[t][0]}</span> às <span class="m">${p[t][1]}</span>`).join(' e ')}.</p>`;
    }).join('');
    const quando = `${pad(agora.getDate())}/${pad(agora.getMonth() + 1)}/${agora.getFullYear()} às ${pad(agora.getHours())}:${pad(agora.getMinutes())}`;
    const vazio = !funcs.length ? '<p class="vz">Ainda não há funcionários na escala.</p>' : '';

    return `<article class="fl" aria-label="Escala de ${titulo}">
<header class="fl-top">
 <div class="fl-marca">${o.logo ? `<img src="${esc(o.logo)}" width="28" height="28" alt="">` : ''}<div><b>Escala 5x2</b><span>quadro da equipe</span></div></div>
 <div class="fl-mes"><span>Escala de</span><b>${titulo[0].toUpperCase() + titulo.slice(1)}</b></div>
</header>
${mudanca}${vazio || `<table class="fl-tab">
 <colgroup><col class="cd">${funcs.map(() => '<col>').join('')}<col class="co"></colgroup>
 <thead><tr><th class="d">Dia</th>${cab}<th class="ob">Domingos, feriados e vésperas</th></tr></thead>
 <tbody>${linhas}</tbody>
</table>`}
<section class="fl-res">
 <div><h3>Folga da semana em ${MESL[mes]}</h3><p>${folgas}</p>${herda}</div>
 <div><h3>Domingos extras no mês</h3><p>${extras}</p></div>
 <div class="hr"><h3>Horários</h3><p><span>Turma A ${hor('A')}</span><span>Turma B ${hor('B')}</span><span>Domingo e feriado ${hor('especial')}</span><span>Vésperas 24 e 31/12 ${hor('vespera')}</span></p></div>
</section>
<p class="fl-leg">Horário na célula: trabalha · <b>folga</b>: dia de folga · <b>vaga</b>: feriado ou véspera com vaga aberta, entra quem colocar o nome · <b>fechado</b>: empresa fechada. Lista de feriados e vésperas como estava na hora da impressão.</p>
<footer class="fl-pe"><span>Impresso${o.quem ? ` por ${esc(o.quem)}` : ''} em <span class="m">${quando}</span></span><span>by: efcsys <span class="m">${esc(o.versao || '')}</span></span></footer>
</article>`;
  }

  return { montar, celula, observacao };
});
