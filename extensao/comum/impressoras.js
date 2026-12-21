// Impressoras da calculadora, com a velocidade de cada uma em relacao a Bambu Lab A1.
//
// fator: tempo da impressora / tempo da A1. Medido no OrcaSlicer 2.4.2 com os perfis
// de fabrica, fatiando tres pecas com os mesmos ajustes (ferramentas/medir-impressoras.py).
// P2S, X2D, H2S, H2C e A2L: mediana dos tempos que o MakerWorld publica.
// mw: nome no MakerWorld, que ja publica o tempo fatiado para essa impressora.
// potenciaW: consumo medio de referencia, o mesmo da calculadora do site; null = sem referencia.
(function (root) {
  'use strict';

  const LISTA = [
    { id: 'kobra2', nome: 'Anycubic Kobra 2', potenciaW: 110, fator: 1.32 },
    { id: 'anycubickobra2max', nome: 'Anycubic Kobra 2 Max', potenciaW: 180, fator: 0.97 },
    { id: 'anycubickobra2neo', nome: 'Anycubic Kobra 2 Neo', potenciaW: 100, fator: 1.38 },
    { id: 'anycubickobra2pro', nome: 'Anycubic Kobra 2 Pro', potenciaW: 120, fator: 0.95 },
    { id: 'kobra3', nome: 'Anycubic Kobra 3', potenciaW: 120, fator: 0.95 },
    { id: 'anycubickobra3max', nome: 'Anycubic Kobra 3 Max', potenciaW: 200, fator: 1.01 },
    { id: 'anycubickobras1', nome: 'Anycubic Kobra S1', potenciaW: 130, fator: 0.92 },
    { id: 'anycubickobrax', nome: 'Anycubic Kobra X', potenciaW: 140, fator: 0.95 },
    { id: 'artillerysidewinderx4pro', nome: 'Artillery Sidewinder X4 Pro', potenciaW: 130, fator: 1.13 },
    { id: 'a1', nome: 'Bambu Lab A1', potenciaW: 100, fator: 1.0, mw: 'A1' },
    { id: 'a1mini', nome: 'Bambu Lab A1 Mini', potenciaW: 80, fator: 0.94, mw: 'A1 mini' },
    { id: 'bambulaba2l', nome: 'Bambu Lab A2L', potenciaW: null, fator: 0.96, mw: 'A2L' },
    { id: 'bambulabh2c', nome: 'Bambu Lab H2C', potenciaW: null, fator: 0.85, mw: 'H2C' },
    { id: 'bambulabh2d', nome: 'Bambu Lab H2D', potenciaW: 200, fator: 0.75, mw: 'H2D' },
    { id: 'bambulabh2s', nome: 'Bambu Lab H2S', potenciaW: null, fator: 0.86, mw: 'H2S' },
    { id: 'bambulabp1p', nome: 'Bambu Lab P1P', potenciaW: 100, fator: 0.9, mw: 'P1P' },
    { id: 'p1s', nome: 'Bambu Lab P1S', potenciaW: 110, fator: 0.76, mw: 'P1S' },
    { id: 'bambulabp2s', nome: 'Bambu Lab P2S', potenciaW: null, fator: 0.87, mw: 'P2S' },
    { id: 'x1c', nome: 'Bambu Lab X1 Carbon', potenciaW: 120, fator: 0.78, mw: 'X1 Carbon' },
    { id: 'bambulabx2d', nome: 'Bambu Lab X2D', potenciaW: null, fator: 0.84, mw: 'X2D' },
    { id: 'crealityender3v3', nome: 'Creality Ender-3 V3', potenciaW: 130, fator: 0.85 },
    { id: 'crealityender3v3ke', nome: 'Creality Ender-3 V3 KE', potenciaW: 110, fator: 0.87 },
    { id: 'ender3v3se', nome: 'Creality Ender-3 V3 SE', potenciaW: 110, fator: 1.29 },
    { id: 'crealityhi', nome: 'Creality Hi', potenciaW: 130, fator: 0.94 },
    { id: 'k1', nome: 'Creality K1', potenciaW: 150, fator: 0.84 },
    { id: 'crealityk1max', nome: 'Creality K1 Max', potenciaW: 200, fator: 0.84 },
    { id: 'crealityk1c', nome: 'Creality K1C', potenciaW: 150, fator: 0.95 },
    { id: 'crealityk2plus', nome: 'Creality K2 Plus', potenciaW: 250, fator: 0.68 },
    { id: 'elegoocentauricarbon', nome: 'Elegoo Centauri Carbon', potenciaW: 140, fator: 0.73 },
    { id: 'neptune4', nome: 'Elegoo Neptune 4', potenciaW: 130, fator: 0.89 },
    { id: 'elegooneptune4max', nome: 'Elegoo Neptune 4 Max', potenciaW: 220, fator: 1.01 },
    { id: 'elegooneptune4plus', nome: 'Elegoo Neptune 4 Plus', potenciaW: 180, fator: 0.92 },
    { id: 'elegooneptune4pro', nome: 'Elegoo Neptune 4 Pro', potenciaW: 130, fator: 0.89 },
    { id: 'flashforgeadventurer5m', nome: 'Flashforge Adventurer 5M', potenciaW: 120, fator: 0.75 },
    { id: 'flashforgeadventurer5mpro', nome: 'Flashforge Adventurer 5M Pro', potenciaW: 130, fator: 0.75 },
    { id: 'prusacoreone', nome: 'Prusa CORE One', potenciaW: 110, fator: 1.48 },
    { id: 'prusamini', nome: 'Prusa MINI+', potenciaW: 70, fator: 1.57 },
    { id: 'mk4', nome: 'Prusa MK4', potenciaW: 90, fator: 1.44 },
    { id: 'prusamk4s', nome: 'Prusa MK4S', potenciaW: 90, fator: 1.39 },
    { id: 'prusaxl', nome: 'Prusa XL', potenciaW: 150, fator: 1.59 },
    { id: 'qidiq1pro', nome: 'QIDI Q1 Pro', potenciaW: 180, fator: 0.91 },
    { id: 'qidixplus4', nome: 'QIDI X-Plus 4', potenciaW: 200, fator: 0.9 },
    { id: 'sovolsv06', nome: 'Sovol SV06', potenciaW: 100, fator: 2.69 },
    { id: 'sovolsv08', nome: 'Sovol SV08', potenciaW: 180, fator: 0.61 },
    { id: 'voron24350mm', nome: 'Voron 2.4 (350 mm)', potenciaW: 180, fator: 0.89 },
  ];
  const OUTRA = { id: 'outra', nome: '', potenciaW: null, fator: 1 };
  const PADRAO = 'anycubickobrax';

  const porId = (id) => LISTA.find((i) => i.id === id) || OUTRA;
  const porNome = (nome) => LISTA.find((i) => i.nome.toLowerCase() === String(nome || '').trim().toLowerCase()) || null;
  const porMakerWorld = (nome) => LISTA.find((i) => i.mw === nome) || null;

  const api = { LISTA, OUTRA, PADRAO, porId, porNome, porMakerWorld };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.OGImpressoras = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
