// Clicar no icone da extensao, ou no link do painel, abre a pagina de
// conversao local e preferencias.
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

// ---- Conectar a conta Anycubic ao painel da Oficina do Grid ----
// O painel pede; a extensao abre (ou reaproveita) a aba da nuvem Anycubic; quando
// a pessoa estiver logada la, o login do site volta para a aba do painel que pediu.
// O pedido fica so na memoria da sessao do navegador e vence em 15 minutos.
const NUVEM = 'https://cloud-universe.anycubic.com/';
const PRAZO = 15 * 60 * 1000;
// so o painel do site pode pedir
const PAINEL = /^https:\/\/(www\.)?oficinadogrid\.com\.br\/painel/;

async function pedidoAtual() {
  const { anycubicPedido: p } = await chrome.storage.session.get('anycubicPedido');
  if (!p || Date.now() - p.em > PRAZO) return null;
  return p;
}
const guardar = (p) => (p ? chrome.storage.session.set({ anycubicPedido: p }) : chrome.storage.session.remove('anycubicPedido'));
async function resumo(token) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(b).slice(0, 12), (x) => x.toString(16).padStart(2, '0')).join('');
}

async function pedir(aba, novo, recusado) {
  const antigo = await pedidoAtual();
  const recusados = (novo && antigo ? antigo.recusados || [] : []).concat(recusado ? [await resumo(recusado)] : []).slice(-5);
  const pedido = { aba: aba.id, janela: aba.windowId, em: Date.now(), recusados, abriu: null };
  const abertas = await chrome.tabs.query({ url: NUVEM + '*' });
  if (abertas.length) {
    const a = abertas[0];
    await chrome.tabs.update(a.id, { active: true });
    await chrome.windows.update(a.windowId, { focused: true }).catch(() => {});
    // recarrega para o site renovar o login se ele tiver vencido
    if (novo) await chrome.tabs.reload(a.id).catch(() => {});
  } else {
    const a = await chrome.tabs.create({ url: NUVEM + 'file', openerTabId: aba.id, index: aba.index + 1 });
    pedido.abriu = a.id;
  }
  await guardar(pedido);
}

async function achou(token) {
  const p = await pedidoAtual();
  if (!p) return { entregue: false };
  if ((p.recusados || []).includes(await resumo(token))) return { entregue: false };
  try {
    await chrome.tabs.sendMessage(p.aba, { tipo: 'anycubic-token', token });
  } catch (e) {
    await guardar(null);
    return { entregue: false };
  }
  await guardar(Object.assign(p, { em: Date.now(), entregueEm: Date.now() }));
  // volta para o painel; a aba da Anycubic que a extensao abriu e fechada
  chrome.tabs.update(p.aba, { active: true }).catch(() => {});
  chrome.windows.update(p.janela, { focused: true }).catch(() => {});
  if (p.abriu) setTimeout(() => chrome.tabs.remove(p.abriu).catch(() => {}), 2500);
  return { entregue: true };
}

// ---- "Me paga um cafe?" ----
// Gera o Pix em oficinadogrid.com.br, sem cookies nem dado do navegador: vao so o
// valor, a versao da extensao e o que a pessoa escrever. O site libera esta chamada
// para extensoes (CORS), entao nao precisa de permissao nova.
const APOIO = 'https://oficinadogrid.com.br/api/public/apoio';
const MAKERWORLD = /^https:\/\/makerworld\.com(\.cn)?\//;
async function apoiar(d) {
  const corpo = d.id ? { token: String(d.token || '') } : { versao: chrome.runtime.getManifest().version };
  if (d.valor != null) corpo.valor = Number(d.valor);
  if (d.copiou) corpo.copiou = true;
  if (d.mensagem != null) Object.assign(corpo, { mensagem: String(d.mensagem), contato: String(d.contato || '') });
  const r = await fetch(APOIO + (d.id ? '/' + Number(d.id) : ''), {
    method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
  });
  if (!r.ok) return { ok: false, erro: r.status === 400 && 'valor' in corpo ? 'valor' : 'servidor' };
  return { ok: true, dados: await r.json() };
}

chrome.runtime.onMessage.addListener((m, remetente, responder) => {
  if (!m) return;
  if (m.abrir === 'opcoes') { chrome.runtime.openOptionsPage(); return; }
  const url = remetente.url || (remetente.tab && remetente.tab.url) || '';
  if (m.tipo === 'anycubic-pedir' && remetente.tab && PAINEL.test(url)) {
    pedir(remetente.tab, !!m.novo, typeof m.recusado === 'string' ? m.recusado : '').catch((e) => chrome.tabs.sendMessage(remetente.tab.id, { tipo: 'anycubic-erro', erro: String(e && e.message || e) }).catch(() => {}));
    return;
  }
  if (m.tipo === 'apoio' && m.dados && MAKERWORLD.test(url)) {
    apoiar(m.dados).then(responder, () => responder({ ok: false, erro: 'rede' }));
    return true;
  }
  // as duas mensagens abaixo so valem vindas do site da Anycubic
  if (!url.startsWith(NUVEM)) return;
  if (m.tipo === 'anycubic-pendente') {
    pedidoAtual().then((p) => responder({ pendente: !!p && !p.entregueEm }));
    return true;
  }
  if (m.tipo === 'anycubic-achado' && typeof m.token === 'string') {
    pedidoAtual().then((p) => (p && !p.entregueEm ? achou(m.token) : { entregue: false })).then(responder, () => responder({ entregue: false }));
    return true;
  }
});
