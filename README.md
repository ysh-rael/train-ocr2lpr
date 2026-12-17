# TRAIN OCR to LPR

Projeto para treinar um modelo de OCR que reconhece a fonte **FE Engschrift** utilizada em placas de veiculos Mercosul. A imagem enviada ja vem recortada (apenas a regiao da placa); o sistema so le o conteudo e devolve o texto reconhecido, puro, sem regex nem nenhuma logica de filtragem.

O projeto foi reescrito em **Node.js** e usa uma rede neural simples treinada com os caracteres rotulados em `data/images/` + `data/labels/`.

## Estrutura

```text
project/
├── data/
│   ├── images/          # imagens recortadas das placas (entrada do treinamento)
│   └── labels/          # rotulos: um .txt por imagem, mesmo nome, extensao .txt
├── src/
│   ├── anotar.js        # anotacao automatica de imagens a partir do nome do arquivo
│   ├── imagem.js        # leitura e recorte de imagens (sharp)
│   ├── rede.js          # rede neural simples (treinamento e inferencia)
│   ├── reconhecer.js    # reconhecimento de placas (segmentacao + classificacao)
│   ├── treinar.js       # treinamento da rede neural com os rotulos
│   └── aprovar.js       # aprovacao de anotacoes pendentes
├── pesos.json           # pesos treinados (gerados pelo treino)
├── package.json         # dependencias (sharp) e scripts npm
├── README.md
├── create-dataset.html  # passos 2, 3 e 4 (interface web de anotacao manual)
└── view-dataset.html    # passo 5 (interface web de visualizacao)
```

## Como usar (etapas 1 a 5)

1. **Instalar dependencias** — execute `npm install` na raiz do projeto (instala o `sharp`).
2. **Estrutura de pastas** — ja criada: `data/images/`, `data/labels/`, `src/`.
3. **Criar o dataset** — abra `create-dataset.html` em um navegador moderno (Chrome ou Edge recomendados), selecione a pasta com as imagens recortadas das placas e suas subpastas.
4. **Anotar** — em cada imagem, arraste o mouse ao redor de cada elemento (letra) para criar uma caixa e informe o rotulo (texto) daquele elemento. Uma imagem pode ter varias caixas. Como alternativa, use a anotacao automatica: `node src/anotar.js <pasta> "<padrao>"` (ex.: `node src/anotar.js "/caminho/imagens" "CAM-{{placa}}.jpg"`).
5. **Salvar** — ao salvar, cada imagem e redimensionada para a resolucao definida nela (largura x altura em pixels), as marcacoes sao ajustadas proporcionalmente (mantendo a posicao correta) e os arquivos sao gravados em `data/images/` e `data/labels/`. Se o navegador nao permitir gravacao direta na pasta, o dataset e baixado como `.zip` para voce extrair em `data/`.
6. **Treinar** — `npm run treinar` (ou `node src/treinar.js`) treina a rede neural com os pares imagem + rotulo e grava os pesos em `pesos.json`. Opcoes: `--epocas=30`, `--amostras=200`, `--continuar`.
7. **Reconhecer** — `npm run reconhecer -- <imagem>` (ou `node src/reconhecer.js <imagem>`) devolve o texto puro da placa, sem regex nem filtragem. Use `--label=arquivo.txt` para fornecer caixas prontas.
8. **Visualizar** — abra `view-dataset.html`, selecione a pasta `data/` (que contem `images/` e `labels/`) e confira as imagens com os rotulos: cada elemento tem um retangulo laranja ao redor e o texto do rotulo exibido ao lado/acima do retangulo. Os rotulos sao lidos de `data/labels/`.

## Servidor local

A API de acesso a arquivos do navegador exige contexto seguro. Sirva os arquivos localmente, por exemplo:

```bash
python -m http.server 8000
```

Abra `http://localhost:8000/create-dataset.html` (ou `view-dataset.html`).

## Formato do arquivo de rotulo

Cada linha de um arquivo `.txt` em `data/labels/` representa um caractere:

```text
x1 y1 x2 y2 C
```

Exemplo:

```text
12 40 45 78 F
48 40 80 78 E
82 40 115 78 1
```

Coordenadas em pixels da imagem (origem no canto superior-esquerdo, `x2`/`y2` exclusivos) e `C` e o caractere da fonte FE Engschrift (letra ou dígito). Um arquivo tem uma linha por caractere da placa.

## Etapa 6 - Treinamento (`src/treinar.js`)

Treina a rede neural com os pares de imagem + rotulo em `data/images/` + `data/labels/` e grava os pesos em `pesos.json`:

```bash
npm install
npm run treinar
```

Ou diretamente:

```bash
node src/treinar.js [--epocas=30] [--amostras=200] [--continuar]
```

- `--epocas` — numero de épocas de treinamento (padrão: 30).
- `--amostras` — amostras por classe por época (padrão: 200).
- `--continuar` — continua o treinamento a partir de `pesos.json` existente (salva o anterior em `pesos.anterior.json`).

A validacao separa 15% das imagens (que a rede nunca ve no treino). Ao final, os pesos sao gravados em `pesos.json`.

## Etapa 7 - Reconhecimento (`src/reconhecer.js`)

Reconhece o texto em uma imagem recortada e devolve o texto puro, sem filtragem nem regex:

```bash
npm run reconhecer -- dados/imagem_recortada.png
```

Ou diretamente:

```bash
node src/reconhecer.js <imagem> [--label=arquivo.txt]
```

- `<imagem>` — caminho da imagem da placa.
- `--label=arquivo.txt` — opcional. Fornece caixas prontas (formato `x1 y1 x2 y2`, uma por linha) em vez de fazer a segmentacao automatica.

A saida e um JSON com o texto reconhecido, confianca e as caixas de cada caractere:

```json
{
  "texto": "QVU7D61",
  "confianca": 0.942,
  "chars": [...]
}
```

Requisitos: `npm install` (instala o `sharp`). Nao depende do Tesseract-OCR.


---

# Anotações de desenvolvimento

## 1. Contexto e problema identificado

Durante a utilização da câmera LPR em ambiente de produção, foi identificado um problema específico de reconhecimento: a letra **W** é frequentemente confundida com a letra **H**.

Essa confusão pode gerar problemas no sistema de estacionamento, principalmente quando determinadas letras funcionam como gatilhos para identificação, autorização ou acionamento de regras de acesso.

A câmera já está instalada e em produção. Não é viável depender de alterações físicas na posição do equipamento, e ajustes na iluminação, embora possam ajudar, não garantem a resolução do problema em todas as situações.

## 2. Decisão de arquitetura

Após avaliar o problema, concluí que não é necessário desenvolver uma nova solução LPR completa.

A câmera existente já realiza a captura da imagem e o reconhecimento inicial da placa. O problema está concentrado em determinados erros de classificação.

Portanto, a proposta é desenvolver uma **camada inteligente de correção de reconhecimento**, que funcione integrada ao sistema LPR existente.

Essa camada deverá aprender com os erros reais de produção, adaptando seu comportamento às características do ambiente onde a câmera está instalada.

## 3. Fluxo de funcionamento proposto

1. **Captura:** a câmera LPR realiza a leitura da placa e disponibiliza a imagem recortada, juntamente com o texto reconhecido.
2. **Identificação de possíveis erros:** o sistema identifica situações que merecem uma segunda análise, inicialmente priorizando casos em que a letra H possa ter sido confundida com W.
3. **Correção pelo usuário:** quando necessário, o operador pode corrigir o texto reconhecido diretamente pelo sistema.
4. **Registro do erro:** o sistema armazena a imagem original, o resultado da LPR, o texto corrigido e as informações necessárias para identificar o caractere incorreto.
5. **Geração de exemplos de treinamento:** a correção é transformada em uma nova anotação, associando a imagem do caractere ao seu rótulo correto.
6. **Retreinamento:** os novos exemplos são utilizados para atualizar o modelo e seus pesos.
7. **Evolução contínua:** o modelo passa a considerar os erros reais já identificados no ambiente de produção.

### Exemplo prático

| Informação | Valor |
|---|---|
| Leitura original da LPR | ABH1D23 |
| Correção do operador | ABW1D23 |
| Caractere identificado como incorreto | H |
| Caractere correto | W |
| Ação | Registrar exemplo para treinamento |

O objetivo é que o modelo aprenda a reconhecer melhor a letra W nas condições específicas de captura daquela câmera.

## 4. Estratégia de aprendizado contínuo

O diferencial do projeto será utilizar os próprios erros de produção como fonte de aprendizado.

Em vez de depender exclusivamente de um dataset criado antecipadamente, o sistema poderá receber novos exemplos continuamente por meio das correções realizadas pelos operadores.

O processo deverá contemplar:

- Armazenamento das imagens originais e das correções.
- Criação automática de anotações dos caracteres corrigidos.
- Atualização do dataset de treinamento.
- Retreinamento periódico do modelo.
- Comparação entre a versão anterior e a nova versão do modelo.
- Validação dos resultados antes de disponibilizar os novos pesos em produção.
- Possibilidade de retornar à versão anterior dos pesos caso a atualização apresente regressões.

**Importante:** os pesos não devem ser atualizados indiscriminadamente a cada correção. Os exemplos precisam ser validados e o retreinamento deve preservar os conhecimentos anteriores, evitando que o modelo melhore em um erro específico e piore o reconhecimento dos demais caracteres.

## 5. Vantagens da solução

- Aproveita a infraestrutura LPR já existente.
- Evita a necessidade de desenvolver uma nova LPR completa.
- Adapta o reconhecimento às condições reais do ambiente de produção.
- Permite correções diretamente pelos operadores.
- Transforma erros reais em novos exemplos de treinamento.
- Possibilita evolução contínua do modelo.
- Reduz a dependência de ajustes físicos na câmera.
- Permite concentrar o aprendizado nos caracteres que apresentam maior índice de erro.
- Possibilita integração com o sistema de estacionamento existente.

## 6. Objetivo final

Desenvolver um modelo de reconhecimento complementar à câmera LPR, especializado em corrigir erros de leitura da fonte FE Engschrift em placas Mercosul.

O modelo deverá aprender com as correções realizadas pelos operadores e utilizar essas informações para melhorar progressivamente o reconhecimento.

**A proposta não é substituir a câmera LPR, mas torná-la mais inteligente por meio de um modelo adaptativo, treinado com os próprios erros identificados em produção.**



## Anotações durante o desenvolvimento (ORIGINAL, IGNORE)

Ideia inicial: detectar a letra W em placas Mercosul.
 * ===========================
 * Problema: identificar a letra W em placas onde a LPR reconhece como H. Físicamente não é possível mover a câmera e a iluminação é uma solução, mas nem sempre resolverá o problema..

/*  ===================== */
/*
 CONCLUSÃO 
 Cheguei na conclusão que não  preciso recriar uma LPR, pois já temos a câmera em produção e ela foi muito  cara 😞. 

 Não, eu preciso de um filtro que se adapte ao ambiente de produção. 

 Por isso estou desenvolvendo um filtro que será treinado e retroalimentado com os próprios erros utilizando as imagens de produção.

Minha ideia é: 
* Camera LPR envia a imagem recortada com o texto
* Placa possui H que é um gatilho para esse estacionamento e aciona o filtro para correção.
* Usuário pode corrigir a placa pelo proprio sistema: "LPR leu ABH1D23 mas na verdade é ABW1D23".
* Sistema cria anotação do caractere errado e utiliza para retreinar o peso.
---------------------------------------------------

Vantagens
* Adapta-se ao ambiente de produção.
* Reduz a necessidade de recriar uma LPR completa.
* Permite correção de erros pelo usuário.
* Melhora continuamente com o retraining baseado em erros reais.
* Tende a reduzir erros ao longo do tempo.
* Pode ser integrado facilmente ao sistema existente.
 */
/*  ===================== */


