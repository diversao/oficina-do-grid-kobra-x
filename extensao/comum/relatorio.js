// Monta o resumo de uma conversao em elementos de pagina.
// Usado pelo painel no MakerWorld e pela pagina de conversao local.
(function (root) {
  'use strict';

  const NOMES = {
    layer_height: 'Altura de camada', initial_layer_print_height: 'Altura da 1ª camada',
    wall_loops: 'Paredes', top_shell_layers: 'Camadas de topo', bottom_shell_layers: 'Camadas de fundo',
    top_shell_thickness: 'Espessura do topo', bottom_shell_thickness: 'Espessura do fundo',
    sparse_infill_density: 'Preenchimento', sparse_infill_pattern: 'Padrão do preenchimento',
    skin_infill_density: 'Preenchimento da casca', skeleton_infill_density: 'Preenchimento do núcleo',
    top_surface_pattern: 'Padrão do topo', bottom_surface_pattern: 'Padrão do fundo',
    internal_solid_infill_pattern: 'Padrão do sólido interno',
    enable_support: 'Suporte', support_type: 'Tipo de suporte', support_style: 'Estilo do suporte',
    support_threshold_angle: 'Ângulo do suporte', support_on_build_plate_only: 'Suporte só a partir da mesa',
    support_critical_regions_only: 'Suporte só em regiões críticas',
    support_top_z_distance: 'Folga do suporte em cima', support_bottom_z_distance: 'Folga do suporte embaixo',
    support_interface_top_layers: 'Camadas de interface em cima', support_interface_bottom_layers: 'Camadas de interface embaixo',
    support_interface_spacing: 'Espaçamento da interface', support_object_xy_distance: 'Folga lateral do suporte',
    support_filament: 'Filamento do suporte', support_interface_filament: 'Filamento da interface',
    support_speed: 'Velocidade do suporte', support_interface_speed: 'Velocidade da interface',
    tree_support_branch_angle: 'Ângulo dos galhos', tree_support_branch_diameter: 'Diâmetro dos galhos',
    tree_support_branch_distance: 'Distância entre galhos', tree_support_wall_count: 'Paredes do suporte em árvore',
    brim_type: 'Tipo de aba', brim_width: 'Largura da aba', brim_object_gap: 'Folga da aba',
    raft_layers: 'Camadas de balsa', seam_position: 'Posição da costura', seam_gap: 'Folga da costura',
    ironing_type: 'Passar a ferro', ironing_speed: 'Velocidade do ferro', ironing_flow: 'Fluxo do ferro',
    wall_generator: 'Gerador de paredes', wall_sequence: 'Ordem das paredes',
    elefant_foot_compensation: 'Compensação de pé de elefante', xy_hole_compensation: 'Compensação de furos',
    xy_contour_compensation: 'Compensação de contorno', resolution: 'Resolução',
    outer_wall_speed: 'Velocidade da parede externa', inner_wall_speed: 'Velocidade da parede interna',
    sparse_infill_speed: 'Velocidade do preenchimento', internal_solid_infill_speed: 'Velocidade do sólido interno',
    top_surface_speed: 'Velocidade do topo', initial_layer_speed: 'Velocidade da 1ª camada',
    initial_layer_infill_speed: 'Velocidade do preenchimento da 1ª camada', gap_infill_speed: 'Velocidade de vãos',
    bridge_speed: 'Velocidade de pontes', travel_speed: 'Velocidade de deslocamento',
    default_acceleration: 'Aceleração padrão', outer_wall_acceleration: 'Aceleração da parede externa',
    inner_wall_acceleration: 'Aceleração da parede interna', top_surface_acceleration: 'Aceleração do topo',
    travel_acceleration: 'Aceleração de deslocamento', print_sequence: 'Sequência de impressão',
    spiral_mode: 'Modo vaso', fuzzy_skin: 'Textura difusa', detect_thin_wall: 'Detectar paredes finas',
    only_one_wall_top: 'Só uma parede no topo', infill_combination: 'Combinar preenchimento',
    reduce_crossing_wall: 'Evitar cruzar paredes', line_width: 'Largura de linha',
    outer_wall_line_width: 'Largura da parede externa', inner_wall_line_width: 'Largura da parede interna',
    enable_prime_tower: 'Torre de purga', prime_tower_width: 'Largura da torre de purga',
  };
  const t = (...a) => root.OGTextos.t(...a);
  const VALORES = { '1': 'rel.sim', '0': 'rel.nao' };
  const BOOLEANOS = /^(enable_|detect_|only_|spiral_mode$|reduce_|infill_combination$|support_on_build_plate_only$|support_critical_regions_only$)/;

  // em ingles o proprio nome da opcao do fatiador ja serve
  const nome = (chave) => (root.OGTextos.idioma() === 'pt' && NOMES[chave]) || chave.replace(/_/g, ' ');
  function valor(chave, v) {
    if (v === null || v === undefined) return t('rel.padrao');
    const txt = Array.isArray(v) ? [...new Set(v.map(String))].join(' / ') : String(v);
    return BOOLEANOS.test(chave) && txt in VALORES ? t(VALORES[txt]) : txt;
  }
  function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }
  function lista(titulo, itens, classe) {
    const bloco = el('details', 'og-bloco ' + (classe || ''));
    bloco.appendChild(el('summary', '', `${titulo} (${itens.length})`));
    const ul = el('ul');
    for (const [a, b] of itens) {
      const li = el('li');
      li.appendChild(el('span', 'og-chave', a));
      li.appendChild(el('span', 'og-valor', b));
      ul.appendChild(li);
    }
    bloco.appendChild(ul);
    return bloco;
  }

  function montar(rel) {
    const raiz = el('div', 'og-relatorio');

    const rota = el('div', 'og-rota');
    rota.appendChild(el('span', 'og-de', rel.origem.impressora || t('rel.semImpressora')));
    rota.appendChild(el('span', 'og-seta', '→'));
    rota.appendChild(el('span', 'og-para', rel.destino.impressora));
    raiz.appendChild(rota);
    raiz.appendChild(el('div', 'og-processo', `${rel.destino.processo.split(' @')[0]} · ${t('rel.camada', rel.destino.camada)}`));

    const cores = el('div', 'og-cores');
    for (const f of rel.destino.filamentos) {
      const chip = el('span', 'og-cor');
      const bola = el('i');
      bola.style.background = f.cor;
      chip.appendChild(bola);
      chip.appendChild(document.createTextNode(f.perfil.split(' @')[0].replace(/^Anycubic /, '')));
      chip.title = f.doAutor ? t('rel.noProjeto', f.doAutor) : '';
      cores.appendChild(chip);
    }
    raiz.appendChild(cores);

    for (const aviso of rel.avisos) raiz.appendChild(el('p', 'og-aviso', aviso));

    const doAutor = rel.aplicados.filter((a) => a.doAutor);
    const extras = rel.aplicados.filter((a) => !a.doAutor);
    if (doAutor.length) {
      raiz.appendChild(lista(t('rel.doAutor'), doAutor.map((a) => [nome(a.chave), `${valor(a.chave, a.de)} → ${valor(a.chave, a.para)}`])));
    }
    if (extras.length) {
      raiz.appendChild(lista(t('rel.suporte'), extras.map((a) => [nome(a.chave), `${valor(a.chave, a.de)} → ${valor(a.chave, a.para)}`])));
    }
    if (rel.limitados.length) {
      raiz.appendChild(lista(t('rel.velocidades'), rel.limitados.map((a) => [nome(a.chave), t('rel.velocidadeItem', valor(a.chave, a.autor), valor(a.chave, a.mantido))])));
    }
    const fora = [
      ...rel.bloqueados.map((a) => [nome(a.chave), t('rel.foraMaquina')]),
      ...rel.ignorados.map((a) => [nome(a.chave), t('rel.foraFatiador')]),
    ];
    if (fora.length) raiz.appendChild(lista(t('rel.fora'), fora));
    if (rel.acoes.length) {
      const bloco = el('details', 'og-bloco');
      bloco.appendChild(el('summary', '', `${t('rel.acoes')} (${rel.acoes.length})`));
      const ul = el('ul', 'og-texto');
      for (const a of rel.acoes) ul.appendChild(el('li', '', a));
      bloco.appendChild(ul);
      raiz.appendChild(bloco);
    }
    return raiz;
  }

  // estilos do relatorio, para quem monta dentro de um shadow DOM ou de uma pagina
  const CSS = `
    .og-relatorio { font-size: 13px; line-height: 1.45; color: #e9e9e9; }
    .og-rota { display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline; font-weight: 600; }
    .og-de { color: #a8a8a8; font-weight: 500; }
    .og-seta { color: #ee5206; }
    .og-para { color: #fff; }
    .og-processo { color: #a8a8a8; margin: 2px 0 10px; }
    .og-cores { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
    .og-cor { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px 3px 4px; border-radius: 999px; background: #232323; font-size: 12px; }
    .og-cor i { width: 14px; height: 14px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgba(255,255,255,.28); }
    .og-aviso { margin: 0 0 8px; padding: 8px 10px; border-left: 3px solid #ee5206; background: #241a14; border-radius: 0 6px 6px 0; color: #f3d9c9; }
    .og-bloco { border-top: 1px solid #2a2a2a; padding: 7px 0; }
    .og-bloco summary { cursor: pointer; color: #d6d6d6; font-weight: 600; list-style: none; display: flex; align-items: center; gap: 6px; }
    .og-bloco summary::-webkit-details-marker { display: none; }
    .og-bloco summary::before { content: '+'; color: #ee5206; font-weight: 700; width: 10px; }
    .og-bloco[open] summary::before { content: '–'; }
    .og-bloco ul { list-style: none; margin: 6px 0 2px; padding: 0 0 0 16px; }
    .og-bloco li { display: flex; justify-content: space-between; gap: 12px; padding: 2px 0; }
    .og-texto li { display: block; color: #bdbdbd; }
    .og-chave { color: #bdbdbd; }
    .og-valor { color: #fff; text-align: right; font-variant-numeric: tabular-nums; }
  `;

  // lista de impressoras do preco: primeiro as que o usuario configurou, depois todas
  function seletorDeImpressora(prefs) {
    const { LISTA, OUTRA } = root.OGImpressoras;
    const s = el('select');
    const opcao = (i) => {
      const apelido = (prefs.maquinas[i.id] || {}).apelido;
      const nomeDela = i.nome || t('preco.outra');
      const o = el('option', '', apelido && apelido !== nomeDela ? (i.nome ? `${apelido} (${i.nome})` : apelido) : nomeDela);
      o.value = i.id;
      return o;
    };
    const todas = [...LISTA, OUTRA];
    const minhas = todas.filter((i) => prefs.maquinas[i.id]);
    if (minhas.length) {
      for (const [rotulo, lista] of [[t('preco.minhas'), minhas], [t('preco.todas'), todas.filter((i) => !minhas.includes(i))]]) {
        const grupo = el('optgroup');
        grupo.label = rotulo;
        grupo.append(...lista.map(opcao));
        s.appendChild(grupo);
      }
    } else s.append(...todas.map(opcao));
    s.value = prefs.impressora;
    return s;
  }

  root.OGRelatorio = { montar, seletorDeImpressora, CSS, nome };
})(typeof globalThis !== 'undefined' ? globalThis : this);
