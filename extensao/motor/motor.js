// Oficina do Grid - motor de conversao de projetos 3MF (Bambu Studio /
// MakerWorld) para o Anycubic Slicer Next.
//
// Roda igual no navegador e no Node. Nao usa DOM nem rede: recebe os bytes do
// 3MF e o pacote de perfis da impressora, devolve os bytes novos e um relatorio.
//
// Regras:
//   - a impressora, o processo e os filamentos de destino vem do pacote de
//     perfis (gerado a partir do proprio fatiador);
//   - do projeto do autor entram so os ajustes que ele mudou de proposito,
//     e nunca os que dependem da maquina de origem;
//   - velocidades e aceleracoes do autor so valem quando sao MENORES que as
//     da impressora de destino (quem reduziu a velocidade quis qualidade);
//   - se o autor usa suporte, a configuracao inteira de suporte dele e mantida;
//   - a geometria nunca e alterada: as pecas so sao levadas para a mesa nova.
(function (root) {
  'use strict';

  const VERSAO = '1.0.0';
  const Zip = root.OGZip || (typeof require === 'function' ? require('./zip.js') : null);
  const Textos = root.OGTextos || (typeof require === 'function' ? require('../comum/textos.js') : null);
  const t = (...a) => Textos.t(...a);

  const OPCOES_PADRAO = Object.freeze({
    bico: 'auto',               // 'auto' = o do projeto; ou '0.25' | '0.4' | '0.6' | '0.8'
    alturaDeCamada: 'autor',    // 'autor' ou um numero em mm
    ajustesDoAutor: true,       // paredes, preenchimento, costura...
    suporteDoAutor: true,       // mantem a configuracao de suporte do autor
    limitarVelocidades: true,   // nunca mais rapido que o perfil da impressora
    recentralizarPlacas: true,
    entradasDeFilamento: 4,     // quantas cores a impressora troca sozinha
  });

  // ------------------------------------------------------------------ utilidades

  const primeiro = (v) => (Array.isArray(v) ? v[0] : v);
  const copiar = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  // ["0","0"] e "0" sao o mesmo ajuste: compara pelo conteudo, nao pelo formato
  const essencia = (v) => JSON.stringify(Array.isArray(v) ? [...new Set(v.map(String))] : [String(v)]);
  const mesmoAjuste = (a, b) => essencia(a) === essencia(b);

  function numero(v) {
    const t = String(primeiro(v) ?? '').trim();
    if (t === '' || t.endsWith('%')) return NaN;
    const n = Number(t);
    return Number.isFinite(n) ? n : NaN;
  }
  function percentual(v) {
    const t = String(primeiro(v) ?? '').trim();
    return t.endsWith('%') ? Number(t.slice(0, -1)) : NaN;
  }
  // devolve o valor do autor no mesmo formato (lista ou texto) que o destino usa
  function noFormatoDe(valor, modelo) {
    if (Array.isArray(modelo)) {
      const lista = Array.isArray(valor) ? valor : [valor];
      const n = Math.max(modelo.length, 1);
      return Array.from({ length: n }, (_, i) => String(lista[Math.min(i, lista.length - 1)] ?? ''));
    }
    return Array.isArray(valor) ? String(valor[0] ?? '') : valor;
  }
  function listaDeChaves(texto) {
    return String(texto || '').split(';').map((s) => s.trim()).filter(Boolean);
  }
  const escaparXml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ------------------------------------------------------------------ perfis

  function montarPerfil(grupo, item) {
    return { ...copiar(grupo.comum), ...copiar(item.valores) };
  }

  // Os perfis de filamento trazem valores proprios para bico de aco (_HS) e de
  // latao (_BRASS). O fatiador grava no projeto os do bico da maquina.
  const SUFIXO_DO_BICO = { hardened_steel: '_HS', brass: '_BRASS' };
  function perfilDeFilamento(pacote, item, perfilMaquina) {
    const perfil = montarPerfil(pacote.filamentos, item);
    const sufixo = SUFIXO_DO_BICO[String(primeiro(perfilMaquina.nozzle_type))];
    if (sufixo) {
      for (const chave of Object.keys(perfil)) {
        if (chave.endsWith(sufixo)) perfil[chave.slice(0, -sufixo.length)] = copiar(perfil[chave]);
      }
    }
    return perfil;
  }

  function escolherMaquina(pacote, origem, opcoes, rel) {
    const itens = pacote.maquinas.itens;
    const doProjeto = String(Number(primeiro(origem.nozzle_diameter)) || '');
    let bico = opcoes.bico === 'auto' ? doProjeto : String(opcoes.bico);
    if (!itens.some((m) => m.bico === bico)) {
      if (opcoes.bico === 'auto' && doProjeto) {
        rel.avisos.push(t('motor.bicoInexistente', doProjeto, pacote.modelo));
      }
      bico = itens.some((m) => m.bico === '0.4') ? '0.4' : itens[0].bico;
    }
    return itens.find((m) => m.bico === bico);
  }

  function escolherProcesso(pacote, maquina, alvo) {
    const doBico = pacote.processos.itens.filter((p) => p.bico === maquina.bico);
    const candidatos = doBico.some((p) => p.padrao) ? doBico.filter((p) => p.padrao) : doBico;
    if (!candidatos.length) throw new Error(t('motor.semProcesso', maquina.bico));
    let melhor = candidatos[0];
    for (const p of candidatos) {
      const d = Math.abs(p.camada - alvo), dm = Math.abs(melhor.camada - alvo);
      // empate: fica o de camada mais fina, que tem velocidades mais contidas
      if (d < dm - 1e-9 || (Math.abs(d - dm) < 1e-9 && p.camada < melhor.camada)) melhor = p;
    }
    return melhor;
  }

  // Material do autor -> familias de filamento do destino, em ordem de preferencia.
  const FAMILIAS = [
    { se: (m) => /^PLA[- ]?CF/.test(m), usar: ['PLA-CF', 'PLA'] },
    { se: (m) => /^(PETG|PET)[- ]?CF/.test(m), usar: ['PETG-CF', 'PETG'] },
    { se: (m, n) => /^(PETG|PET|PCTG)/.test(m) && /transluc|transparent|clear/.test(n), usar: ['PETG Translucent', 'PETG'] },
    { se: (m, n) => /^(PETG|PET|PCTG)/.test(m) && /\b(hf|hs|high.?speed|hyper|rapid)\b/.test(n), usar: ['PETG High Speed', 'PETG'] },
    { se: (m) => /^(PETG|PET|PCTG)/.test(m), usar: ['PETG'] },
    { se: (m) => /^ASA/.test(m), usar: ['ASA', 'ABS'] },
    { se: (m) => /^ABS/.test(m), usar: ['ABS'] },
    { se: (m) => /^(PVA|BVOH)/.test(m), usar: ['PVA'] },
    { se: (m) => /^(TPU|TPE|FLEX)/.test(m), usar: ['TPU for ACE', 'TPU 95A', 'TPU'] },
    { se: (m, n) => m === 'SILK' || (/^PLA/.test(m) && /silk|seda/.test(n)), usar: ['PLA Silk', 'PLA'] },
    { se: (m, n) => /^PLA/.test(m) && /matte|fosco/.test(n), usar: ['PLA Matte', 'PLA'] },
    { se: (m, n) => /^PLA/.test(m) && /glow|lumin/.test(n), usar: ['PLA Glow', 'PLA'] },
    { se: (m, n) => /^PLA/.test(m) && /wood|madeira/.test(n), usar: ['PLA Wood', 'PLA'] },
    { se: (m, n) => /^PLA/.test(m) && /transluc|transparent|clear/.test(n), usar: ['PLA Translucent', 'PLA'] },
    { se: (m, n) => /^PLA/.test(m) && /\b(hf|hs|high.?speed|hyper|rapid)\b/.test(n), usar: ['PLA High Speed', 'PLA'] },
    { se: (m, n) => /^PLA/.test(m) && /(pla\+|tough|\bpro\b)/.test(n), usar: ['PLA+', 'PLA'] },
    { se: (m) => /^PLA/.test(m), usar: ['PLA'] },
  ];

  function escolherFilamento(pacote, maquina, material, nomeNoAutor) {
    const doBico = pacote.filamentos.itens.filter((f) => f.bico === maquina.bico);
    const m = String(material || '').trim().toUpperCase();
    const n = String(nomeNoAutor || '').toLowerCase();
    const regra = FAMILIAS.find((r) => r.se(m, n));
    const achar = (sufixo) => doBico.find((f) => f.familia === 'Anycubic ' + sufixo)
      || doBico.find((f) => f.familia.endsWith(' ' + sufixo));
    for (const sufixo of regra ? regra.usar : []) {
      const f = achar(sufixo);
      if (f) return { item: f, aproximado: false };
    }
    return { item: achar('PLA') || doBico[0], aproximado: true };
  }

  // ------------------------------------------------------------------ ajustes do autor

  // Nunca saem do projeto do autor: dependem da maquina, do firmware ou do
  // sistema de troca de filamento de origem.
  const PRESO_A_MAQUINA = [
    /prime_tower/, /wipe_tower/, /prime_volume/, /flush/, /purge/, /timelapse/, /gcode/,
    /filename/, /compatible/, /inherits/, /_settings_id$/, /thumbnail/, /^exclude_object$/,
    /^enable_arc_fitting$/, /wrapping/, /^print_extruder/, /resonance/, /^version$/, /^name$/, /^from$/,
  ];
  const E_VELOCIDADE = /(_speed$|_acceleration$|_jerk$|^default_acceleration$|^travel_speed)/;
  const E_SUPORTE = /^(enable_support$|support_|tree_support_|raft_|independent_support_layer_height$)/;

  function presoAMaquina(chave) {
    return PRESO_A_MAQUINA.some((re) => re.test(chave));
  }

  // true quando o valor do autor e mais lento que o da impressora de destino
  function maisLento(autor, destino) {
    const a = numero(autor), d = numero(destino);
    if (Number.isFinite(a) && Number.isFinite(d)) return a > 0 && (d === 0 || a < d);
    const pa = percentual(autor), pd = percentual(destino);
    if (Number.isFinite(pa) && Number.isFinite(pd)) return pa > 0 && pa < pd;
    return false;
  }

  function aplicarAjustesDoAutor(origem, config, chavesProcesso, opcoes, rel) {
    const dif = origem.different_settings_to_system;
    const mudadas = new Set(listaDeChaves(Array.isArray(dif) ? dif[0] : dif));
    const candidatas = new Set(opcoes.ajustesDoAutor ? mudadas : []);

    const usaSuporte = String(primeiro(origem.enable_support)) === '1';
    if (opcoes.suporteDoAutor && usaSuporte) {
      for (const k of Object.keys(origem)) if (E_SUPORTE.test(k)) candidatas.add(k);
      rel.acoes.push(t('motor.suporteMantido'));
    }
    if (opcoes.alturaDeCamada === 'autor') {
      candidatas.add('layer_height');
      candidatas.add('initial_layer_print_height');
    }

    for (const chave of [...candidatas].sort()) {
      if (!(chave in origem)) continue;
      if (!chavesProcesso.has(chave)) {
        if (mudadas.has(chave)) rel.ignorados.push({ chave, valor: origem[chave], motivo: 'o fatiador de destino não tem esta opção no processo' });
        continue;
      }
      // opcao que este perfil de destino nao usa: so entra se o autor mexeu nela
      if (!(chave in config) && !mudadas.has(chave)) continue;
      if (presoAMaquina(chave)) {
        if (mudadas.has(chave) && !(chave in config && mesmoAjuste(origem[chave], config[chave]))) rel.bloqueados.push({ chave, autor: origem[chave], mantido: config[chave] });
        continue;
      }
      // valores negativos sao "automatico" e cada fatiador entende de um jeito:
      // so entram quando o autor escolheu de proposito
      if (!mudadas.has(chave) && numero(origem[chave]) < 0) continue;
      const valor = noFormatoDe(origem[chave], config[chave]);
      if (chave in config && mesmoAjuste(valor, config[chave])) continue;
      if (opcoes.limitarVelocidades && E_VELOCIDADE.test(chave) && chave in config && !maisLento(valor, config[chave])) {
        if (mudadas.has(chave)) rel.limitados.push({ chave, autor: origem[chave], mantido: config[chave] });
        continue;
      }
      rel.aplicados.push({ chave, de: config[chave] ?? null, para: valor, doAutor: mudadas.has(chave) });
      config[chave] = valor;
    }

    const porFilamento = Array.isArray(dif) ? dif.slice(1, -1).flatMap(listaDeChaves) : [];
    if (porFilamento.length) {
      rel.acoes.push(t('motor.filamentoDoAutor', new Set(porFilamento).size, rel.destino.modelo));
    }
  }

  // ------------------------------------------------------------------ mesa e placas

  const FOLGA_ENTRE_PLACAS = 0.2; // o fatiador dispoe as placas a cada (mesa x 1,2)

  function lerMesa(area) {
    const pontos = [].concat(area || []).map((p) => String(p).split('x').map(Number))
      .filter((p) => p.length === 2 && p.every(Number.isFinite));
    if (pontos.length < 3) return null;
    const xs = pontos.map((p) => p[0]), ys = pontos.map((p) => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    const largura = Math.max(...xs) - x0, fundo = Math.max(...ys) - y0;
    if (!(largura > 0 && fundo > 0)) return null;
    return {
      x0, y0, largura, fundo, cx: x0 + largura / 2, cy: y0 + fundo / 2,
      passoX: largura * (1 + FOLGA_ENTRE_PLACAS), passoY: fundo * (1 + FOLGA_ENTRE_PLACAS),
    };
  }

  function metadado(bloco, chave) {
    const m = bloco.match(new RegExp(`<metadata\\s+key="${chave}"\\s+value="([^"]*)"`));
    return m ? m[1] : null;
  }

  function lerPlacas(xmlAjustes) {
    const placas = [];
    for (const m of (xmlAjustes || '').matchAll(/<plate>([\s\S]*?)<\/plate>/g)) {
      const instancias = [...m[1].matchAll(/<model_instance>([\s\S]*?)<\/model_instance>/g)].map((i) => ({
        objeto: metadado(i[1], 'object_id'), indice: Number(metadado(i[1], 'instance_id') || 0),
      }));
      placas.push({ id: metadado(m[1], 'plater_id') || String(placas.length + 1), sequencia: metadado(m[1], 'print_sequence'), instancias });
    }
    return placas;
  }

  // Leva cada peca da grade de placas da mesa de origem para a da mesa de destino.
  function recentralizar(xmlModelo, placas, de, para, rel) {
    const construcao = xmlModelo.match(/<build\b[^>]*>([\s\S]*?)<\/build>/);
    if (!construcao) return xmlModelo;
    const base = construcao.index + construcao[0].indexOf(construcao[1]);
    const itens = [...construcao[1].matchAll(/<item\b[^>]*>/g)].map((m) => {
      const t = (m[0].match(/\btransform="([^"]*)"/) || [])[1];
      const nums = t ? t.trim().split(/\s+/).map(Number) : null;
      return {
        texto: m[0], em: base + m.index,
        objeto: (m[0].match(/\bobjectid="([^"]*)"/) || [])[1],
        t: nums && nums.length === 12 && nums.every(Number.isFinite) ? nums : null,
      };
    });
    const porObjeto = new Map();
    for (const it of itens) {
      if (!porObjeto.has(it.objeto)) porObjeto.set(it.objeto, []);
      porObjeto.get(it.objeto).push(it);
    }
    const celulaDe = (x, y) => [Math.round((x - de.cx) / de.passoX), Math.round((de.cy - y) / de.passoY)];
    const mover = (it, col, lin) => {
      it.novoX = it.t[9] - col * de.passoX + (para.cx - de.cx) + col * para.passoX;
      it.novoY = it.t[10] + lin * de.passoY + (para.cy - de.cy) - lin * para.passoY;
    };

    let placasMovidas = 0;
    for (const placa of placas) {
      const dela = placa.instancias.map((i) => (porObjeto.get(i.objeto) || [])[i.indice]).filter((it) => it && it.t);
      if (!dela.length) continue;
      // a placa inteira fica na mesma celula: usa o centro das pecas dela
      const mx = dela.reduce((s, it) => s + it.t[9], 0) / dela.length;
      const my = dela.reduce((s, it) => s + it.t[10], 0) / dela.length;
      const [col, lin] = celulaDe(mx, my);
      for (const it of dela) mover(it, col, lin);
      placasMovidas++;
    }
    // pecas fora de qualquer placa acompanham a celula mais proxima
    for (const it of itens) if (it.t && it.novoX === undefined) mover(it, ...celulaDe(it.t[9], it.t[10]));

    const arred = (v) => String(Math.round(v * 1e6) / 1e6);
    let saida = xmlModelo, movidos = 0;
    for (const it of [...itens].sort((a, b) => b.em - a.em)) {
      if (!it.t || (Math.abs(it.novoX - it.t[9]) < 1e-6 && Math.abs(it.novoY - it.t[10]) < 1e-6)) continue;
      const t = it.t.slice();
      t[9] = it.novoX; t[10] = it.novoY;
      const novo = it.texto.replace(/\btransform="[^"]*"/, `transform="${t.map(arred).join(' ')}"`);
      saida = saida.slice(0, it.em) + novo + saida.slice(it.em + it.texto.length);
      movidos++;
    }
    if (movidos) {
      rel.acoes.push(t('motor.mesa', de.largura, de.fundo, para.largura, para.fundo, movidos, placasMovidas));
    }
    return saida;
  }

  function ajustarPlacasNoXml(xml, nFilamentos) {
    const mapa = Array(nFilamentos).fill('1').join(' ');
    const sobras = ['gcode_file', 'filament_maps', 'filament_volume_maps', 'filament_nozzle_maps', 'filament_map_mode'];
    return xml.replace(/<plate>([\s\S]*?)<\/plate>/g, (tudo, corpo) => {
      let c = corpo;
      for (const k of sobras) c = c.replace(new RegExp(`[ \\t]*<metadata\\s+key="${k}"\\s+value="[^"]*"\\s*/>\\r?\\n?`, 'g'), '');
      const novas = `    <metadata key="filament_map_mode" value="Auto For Flush"/>\n    <metadata key="filament_maps" value="${mapa}"/>\n`;
      const ancora = c.match(/[ \t]*<metadata\s+key="locked"[^>]*\/>\r?\n?/) || c.match(/[ \t]*<metadata\s+key="plater_id"[^>]*\/>\r?\n?/);
      if (ancora) {
        const fim = ancora.index + ancora[0].length;
        const sep = ancora[0].endsWith('\n') ? '' : '\n';
        c = c.slice(0, fim) + sep + novas + c.slice(fim);
      } else {
        c = '\n' + novas + c;
      }
      return `<plate>${c}</plate>`;
    });
  }

  // ------------------------------------------------------------------ conversao

  async function converter(bytes, pacote, opcoesDoUsuario) {
    const opcoes = { ...OPCOES_PADRAO, ...(opcoesDoUsuario || {}) };
    const rel = {
      motor: VERSAO, avisos: [], acoes: [], aplicados: [], limitados: [], bloqueados: [], ignorados: [],
      origem: {}, destino: { modelo: pacote.modelo },
    };

    const entradas = Zip.abrir(bytes);
    const achar = (nome) => entradas.find((e) => e.nome === nome);
    const eModelo = achar('3D/3dmodel.model');
    if (!eModelo) throw new Error(t('motor.naoE3mf'));

    const eConfig = achar('Metadata/project_settings.config');
    let origem = {};
    if (eConfig) {
      try { origem = JSON.parse(await Zip.lerTexto(eConfig)); }
      catch { throw new Error(t('motor.corrompido')); }
    } else {
      rel.avisos.push(t('motor.semConfig'));
    }
    rel.origem = {
      impressora: String(origem.printer_settings_id || origem.printer_model || ''),
      processo: String(origem.print_settings_id || ''),
      filamentos: [].concat(origem.filament_settings_id || []),
    };
    if (String(origem.printer_model || '') === pacote.modelo) {
      rel.avisos.push(t('motor.jaEDestino', pacote.modelo));
    }

    // --- perfis de destino
    const maquina = escolherMaquina(pacote, origem, opcoes, rel);
    const camadaDoAutor = numero(origem.layer_height);
    const alvo = opcoes.alturaDeCamada === 'autor'
      ? (Number.isFinite(camadaDoAutor) ? camadaDoAutor : 0.2)
      : Number(opcoes.alturaDeCamada);
    const processo = escolherProcesso(pacote, maquina, alvo);
    const perfilMaquina = montarPerfil(pacote.maquinas, maquina);
    const perfilProcesso = montarPerfil(pacote.processos, processo);
    const chavesProcesso = new Set(pacote.processos.chaves);
    const config = { ...perfilMaquina, ...copiar(perfilProcesso) };

    // --- ajustes do autor
    if (eConfig) aplicarAjustesDoAutor(origem, config, chavesProcesso, opcoes, rel);
    if (opcoes.alturaDeCamada !== 'autor') config.layer_height = noFormatoDe(String(alvo), config.layer_height);

    // a altura de camada tem de caber no que o bico aceita
    const camada = numero(config.layer_height);
    const minimo = numero(perfilMaquina.min_layer_height), maximo = numero(perfilMaquina.max_layer_height);
    if (Number.isFinite(maximo) && camada > maximo) {
      config.layer_height = String(maximo);
      rel.avisos.push(t('motor.camadaAlta', camada, maquina.bico, maximo));
    } else if (Number.isFinite(minimo) && camada < minimo) {
      config.layer_height = String(minimo);
      rel.avisos.push(t('motor.camadaFina', camada, maquina.bico, minimo));
    }

    // --- filamentos
    const cores = [].concat(origem.filament_colour || []).filter(Boolean);
    if (!cores.length) cores.push('#FFFFFF');
    const materiais = [].concat(origem.filament_type || []);
    const nomes = [].concat(origem.filament_settings_id || []);
    const plano = cores.map((cor, i) => {
      const e = escolherFilamento(pacote, maquina, materiais[i] || 'PLA', nomes[i] || '');
      if (e.aproximado) {
        rel.avisos.push(t('motor.semEquivalente', i + 1, nomes[i] || materiais[i] || t('motor.semNome'), e.item.familia));
      }
      return { cor: String(cor).toUpperCase().slice(0, 7), item: e.item, perfil: perfilDeFilamento(pacote, e.item, perfilMaquina), doAutor: nomes[i] || '', material: materiais[i] || '' };
    });
    const n = plano.length;
    const padroes = pacote.filamentos.padroes || {};
    for (const chave of pacote.filamentos.chaves) {
      // opcao que nenhum dos filamentos escolhidos define: fica o padrao do fatiador
      const comValor = plano.find((f) => chave in f.perfil);
      if (!comValor && !(chave in padroes)) continue;
      const reserva = chave in padroes ? padroes[chave] : primeiro(comValor.perfil[chave]);
      config[chave] = plano.map((f) => String((chave in f.perfil ? primeiro(f.perfil[chave]) : reserva) ?? ''));
    }
    config.filament_settings_id = plano.map((f) => f.item.nome);
    config.filament_ids = plano.map((f) => f.item.id);
    config.filament_colour = plano.map((f) => f.cor);

    const matrizDoAutor = [].concat(origem.flush_volumes_matrix || []);
    const temMatriz = matrizDoAutor.length >= n * n && n > 1;
    config.flush_volumes_matrix = Array.from({ length: n * n }, (_, i) => {
      const lin = Math.floor(i / n), col = i % n;
      if (lin === col) return '0';
      return temMatriz ? String(matrizDoAutor[lin * n + col]) : '280';
    });
    config.flush_volumes_vector = Array(n * 2).fill('140');
    if (n > opcoes.entradasDeFilamento) {
      rel.avisos.push(t('motor.muitasCores', n, opcoes.entradasDeFilamento));
    }
    const temperaturas = plano.map((f) => numero(f.perfil.nozzle_temperature)).filter(Number.isFinite);
    if (temperaturas.length > 1 && Math.max(...temperaturas) - Math.min(...temperaturas) > 30) {
      rel.avisos.push(t('motor.materiaisMistos'));
    }

    // --- mesa, placas e torre de purga
    const mesaDe = lerMesa(origem.printable_area);
    const mesaPara = lerMesa(config.printable_area);
    const eAjustes = achar('Metadata/model_settings.config');
    let xmlAjustes = eAjustes ? await Zip.lerTexto(eAjustes) : null;
    const placas = lerPlacas(xmlAjustes);
    let xmlModelo = await Zip.lerTexto(eModelo);
    rel.origem.fatiador = (xmlModelo.match(/<metadata name="Application">([^<]*)</) || [])[1] || '';

    const mesaMudou = mesaDe && mesaPara && (Math.abs(mesaDe.cx - mesaPara.cx) > 1e-6 || Math.abs(mesaDe.cy - mesaPara.cy) > 1e-6
      || Math.abs(mesaDe.largura - mesaPara.largura) > 1e-6 || Math.abs(mesaDe.fundo - mesaPara.fundo) > 1e-6);
    if (opcoes.recentralizarPlacas && mesaMudou) xmlModelo = recentralizar(xmlModelo, placas, mesaDe, mesaPara, rel);
    if (mesaDe && mesaPara && (mesaDe.largura > mesaPara.largura + 0.5 || mesaDe.fundo > mesaPara.fundo + 0.5)) {
      rel.avisos.push(t('motor.mesaMaior', mesaDe.largura, mesaDe.fundo, pacote.modelo, mesaPara.largura, mesaPara.fundo));
    }
    const alturaDe = numero(origem.printable_height), alturaPara = numero(config.printable_height);
    if (Number.isFinite(alturaDe) && Number.isFinite(alturaPara) && alturaDe > alturaPara + 0.5) {
      rel.avisos.push(t('motor.alturaMaior', alturaDe, pacote.modelo, alturaPara));
    }

    const tx = [].concat(origem.wipe_tower_x || []), ty = [].concat(origem.wipe_tower_y || []);
    if (n > 1 && mesaDe && mesaPara && tx.length && tx.length === ty.length) {
      const larguraTorre = numero(config.prime_tower_width) || 35;
      const limitar = (v, min, max) => String(Math.round(Math.max(min, Math.min(max, v)) * 1000) / 1000);
      config.wipe_tower_x = tx.map((v) => limitar(Number(v) + (mesaPara.cx - mesaDe.cx), mesaPara.x0 + 5, mesaPara.x0 + mesaPara.largura - larguraTorre - 5));
      config.wipe_tower_y = ty.map((v) => limitar(Number(v) + (mesaPara.cy - mesaDe.cy), mesaPara.y0 + 5, mesaPara.y0 + mesaPara.fundo - 45));
    }

    const porObjeto = placas.filter((p) => p.sequencia === 'by object').map((p) => p.id);
    if (porObjeto.length || String(config.print_sequence) === 'by object') {
      rel.avisos.push(porObjeto.length ? t('motor.porObjetoPlacas', porObjeto.join(', ')) : t('motor.porObjeto'));
    }
    if (achar('Metadata/layer_heights_profile.txt') && String(config.enable_support) === '1'
        && /tree/.test(String(config.support_type)) && /^(default|tree_organic|organic)?$/.test(String(config.support_style || ''))) {
      config.support_style = 'tree_hybrid';
      rel.acoes.push(t('motor.suporteHibrido'));
    }

    // --- identificacao do projeto
    const versao = pacote.origem.versaoFatiador || String(config.version || '');
    config.printer_settings_id = maquina.nome;
    config.print_settings_id = processo.nome;
    config.print_compatible_printers = [maquina.nome];
    config.curr_bed_type = 'Textured PEI Plate';
    config.name = 'project_settings';
    config.from = 'project';
    config.version = versao;

    // O fatiador so respeita, ao abrir, os ajustes de processo listados aqui.
    const alterados = Object.keys(perfilProcesso)
      .filter((k) => !mesmoAjuste(config[k], perfilProcesso[k]))
      .concat(rel.aplicados.map((a) => a.chave).filter((k) => !(k in perfilProcesso)))
      .sort();
    config.different_settings_to_system = [alterados.join(';'), ...Array(n).fill(''), ''];
    config.inherits_group = ['', ...Array(n).fill(''), ''];

    rel.destino = {
      modelo: pacote.modelo, impressora: maquina.nome, processo: processo.nome,
      camada: String(primeiro(config.layer_height)),
      filamentos: plano.map((f, i) => ({ posicao: i + 1, perfil: f.item.nome, cor: f.cor, doAutor: f.doAutor })),
      alterados,
    };

    // --- remonta o 3MF
    xmlModelo = xmlModelo.replace(/(<metadata name="Application">)[^<]*(<\/metadata>)/, `$1BambuStudio-${escaparXml(versao)}$2`);
    if (xmlAjustes) xmlAjustes = ajustarPlacasNoXml(xmlAjustes, n);

    const saida = [];
    let fatiados = 0;
    for (const e of entradas) {
      if (e.nome.includes('..')) continue;
      if (/\.gcode(\.md5)?$/i.test(e.nome)) { fatiados++; continue; }
      if (e.nome === 'Metadata/project_settings.config' || e.nome === 'Metadata/slice_info.config') continue;
      if (e.nome === 'Metadata/_rels/model_settings.config.rels') continue; // so aponta para o g-code removido
      if (e === eModelo) { saida.push(Zip.novaEntrada(e.nome, xmlModelo)); continue; }
      if (e === eAjustes) { saida.push(Zip.novaEntrada(e.nome, xmlAjustes)); continue; }
      saida.push(e);
    }
    saida.push(Zip.novaEntrada('Metadata/project_settings.config', JSON.stringify(config, null, 4)));
    saida.push(Zip.novaEntrada('Metadata/slice_info.config', [
      '<?xml version="1.0" encoding="UTF-8"?>', '<config>', '  <header>',
      '    <header_item key="X-ACNext-Client-Type" value="slicer"/>',
      `    <header_item key="X-ACNext-Client-Version" value="${escaparXml(versao)}"/>`,
      '  </header>', '</config>', '',
    ].join('\n')));
    if (fatiados) rel.acoes.push(t('motor.gcodeRemovido'));

    return { bytes: await Zip.gravar(saida), relatorio: rel, config };
  }

  const api = { VERSAO, OPCOES_PADRAO, converter, escolherFilamento, presoAMaquina, maisLento };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.OGMotor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
