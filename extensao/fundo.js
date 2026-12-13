// Clicar no icone da extensao, ou no link do painel, abre a pagina de
// conversao local e preferencias.
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
chrome.runtime.onMessage.addListener((mensagem) => {
  if (mensagem && mensagem.abrir === 'opcoes') chrome.runtime.openOptionsPage();
});
