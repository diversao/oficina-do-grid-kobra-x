# Oficina do Grid: MakerWorld para Kobra X

Extensão para Chrome que converte perfis de impressão do MakerWorld (e
qualquer projeto 3MF do Bambu Studio) em projetos do Anycubic Slicer Next para
a Anycubic Kobra X, e mostra uma estimativa do preço de venda de cada perfil sem
baixar nem fatiar. A conversão e o preço rodam no
navegador, sem servidor. Só o "Me paga um café?", opcional, fala com
oficinadogrid.com.br para gerar o Pix.

Política de privacidade: [PRIVACIDADE.md](PRIVACIDADE.md) · Licença: GNU AGPL v3

## Pastas

```
extensao/                 o que vai para a Chrome Web Store
  manifest.json
  motor/zip.js            leitor e gravador de 3MF (ZIP), sem dependências
  motor/motor.js          regras de conversão
  perfis/                 perfis da Kobra X, gerados a partir do fatiador
  conteudo/makerworld.js  painel nas páginas de modelo do MakerWorld
  opcoes/                 conversão de arquivo local e preferências
  comum/                  textos (pt/en), preferências, cálculo de preço e relatório
ferramentas/              scripts de desenvolvimento (Node)
testes/                   teste em lote com arquivos reais
marca/                    logo original
```

## Instalar para testar

1. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e escolha a pasta `extensao`.
3. Abra um modelo no MakerWorld: o painel aparece no canto inferior direito.

## Regras da conversão

- Impressora, processo e filamentos de destino vêm dos perfis de fábrica da Kobra X.
- Do autor entram só os ajustes que ele mudou de propósito.
- Temperaturas, ventoinhas, retração, torre de purga e g-code nunca vêm do autor.
- Velocidades e acelerações do autor só valem quando são menores que as da Kobra X.
- Se o autor usa suporte, a configuração inteira de suporte dele é mantida.
- As peças são levadas para o centro da mesa de 260 × 260 mm, placa por placa.
- A geometria e a pintura de cores não são tocadas.

## Preço de venda

- Tempo, peso e licença vêm dos dados que o MakerWorld publica em cada perfil.
- O usuário escolhe a impressora. Se o MakerWorld já fatiou o perfil para ela, vale esse tempo; senão, o da A1 vezes o fator medido em `impressoras.js`. A Kobra X com várias cores parte da X2D ou da H2D.
- Cada impressora guarda consumo, preço, vida útil e ajuste de tempo próprios (`maquinas` nas preferências). Os filamentos têm preço por material.
- "Trazer da minha conta" lê custos, impressoras e filamentos do painel do site (`comum/conta.js`), com permissão opcional.
- A conta é a mesma da calculadora de oficinadogrid.com.br (`extensao/comum/preco.js`).
- A quantidade a vender multiplica o total; as peças que já saem juntas de uma impressão dividem o custo dela.
- Os custos são do usuário, em "Ver e alterar a conta" no painel ou nas preferências; os valores de partida mudam com o idioma.
- Licenças NC, "Standard Digital File License" e "MakerWorld Exclusive License" aparecem com aviso de que não permitem vender.

## Desenvolvimento

```
node ferramentas/gerar-perfis.cjs                 regenera extensao/perfis a partir do Anycubic Slicer Next instalado
node ferramentas/converter.cjs entrada.3mf        converte um arquivo e mostra o relatório
node testes/rodar.cjs "C:\Users\...\Downloads"    converte todos os 3MF de uma pasta e confere o resultado
python3 ferramentas/medir-impressoras.py          mede no OrcaSlicer a velocidade de cada impressora
node testes/preco.cjs                             confere a conta do preço, as licenças e os textos
node ferramentas/servidor-teste.cjs               serve a página de opções em http://127.0.0.1:4173/opcoes/opcoes.html
```

Rode `gerar-perfis.cjs` de novo sempre que o Anycubic Slicer Next atualizar os
perfis. Os perfis atuais são da versão 1.3.2611.15 (fatiador 2.0.0.7).

## Publicação

```
python ferramentas/gerar-icones.py          ícones a partir do logo em marca/
python ferramentas/gerar-imagens-loja.py    capturas e imagem promocional em loja/imagens
node ferramentas/empacotar.cjs              zip para enviar à Chrome Web Store, em loja/
```

O passo a passo do painel do desenvolvedor e os textos prontos estão em
`loja/FICHA-DA-LOJA.md`. Os textos da interface ficam em `extensao/comum/textos.js`
(português e inglês); nome e descrição da loja, em `extensao/_locales`.

## Licença

GNU AGPL v3 (arquivo `LICENSE`). Os perfis em `extensao/perfis` são derivados dos
perfis distribuídos com o Anycubic Slicer Next, que é publicado sob a mesma
licença; os créditos estão em `extensao/AVISOS.txt`.
