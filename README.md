# TRAIN OCR to LPR

Projeto para treinar um modelo de OCR que reconhece a fonte **FE Engschrift** utilizada em placas de veiculos Mercosul. A imagem enviada ja vem recortada (apenas a regiao da placa); o sistema so le o conteudo e devolve o texto reconhecido, puro, sem regex nem nenhuma logica de filtragem.

## Estrutura

```text
project/
├── data/
│   ├── images/          # imagens recortadas das placas (entrada do treinamento)
│   └── labels/          # rotulos: um .txt por imagem, mesmo nome, extensao .txt
├── src/
│   ├── train.py         # passo 6: treinamento (esqueleto)
│   └── ocr.py           # passo 7: reconhecimento (esqueleto)
├── requirements.txt
├── README.md
├── create-dataset.html  # passos 2, 3 e 4
└── view-dataset.html    # passo 5
```

## Como usar (etapas 1 a 5)

1. **Estrutura de pastas** — ja criada: `data/images/`, `data/labels/`, `src/`.
2. **Criar o dataset** — abra `create-dataset.html` em um navegador moderno (Chrome ou Edge recomendados), selecione a pasta com as imagens recortadas das placas e suas subpastas.
3. **Anotar** — em cada imagem, arraste o mouse ao redor de cada elemento (letra) para criar uma caixa e informe o rotulo (texto) daquele elemento. Uma imagem pode ter varias caixas.
4. **Salvar** — ao salvar, cada imagem e redimensionada para a resolucao definida nela (largura x altura em pixels), as marcacoes sao ajustadas proporcionalmente (mantendo a posicao correta) e os arquivos sao gravados em `data/images/` e `data/labels/`. Se o navegador nao permitir gravacao direta na pasta, o dataset e baixado como `.zip` para voce extrair em `data/`.
5. **Visualizar** — abra `view-dataset.html`, selecione a pasta `data/` (que contem `images/` e `labels/`) e confira as imagens com os rotulos: cada elemento tem um retangulo laranja ao redor e o texto do rotulo exibido ao lado/acima do retangulo. Os rotulos sao lidos de `data/labels/`.

## Servidor local

A API de acesso a arquivos do navegador exige contexto seguro. Sirva os arquivos localmente, por exemplo:

```bash
python -m http.server 8000
```

Abra `http://localhost:8000/create-dataset.html` (ou `view-dataset.html`).

## Formato do arquivo de rotulo

Cada linha de um arquivo `.txt` em `data/labels/` representa um elemento:

```text
x1 y1 x2 y2 texto
```

Exemplo:

```text
12 40 45 78 F
48 40 80 78 E
82 40 115 78 1
```

Coordenadas em pixels da imagem redimensionada (na resolucao definida para aquela imagem), origem no canto superior-esquerdo.

## Etapa 6 - Treinamento (`src/train.py`)

Converte o dataset de `data/images/` + `data/labels/` no formato do Tesseract
(imagens `.tif` em escala de cinza + arquivos `.box` com origem no canto
inferior-esquerdo) e executa o pipeline de treinamento:
`unicharset_extractor` → `mftraining` → `cntraining` → `combine_tessdata`,
gerando `model/fe_engschrift.traineddata`.

```bash
python src/train.py --images data/images --labels data/labels --output model --lang fe_engschrift
```

Se as ferramentas de treinamento do Tesseract não estiverem instaladas, o
script ainda gera todos os arquivos de entrada em `model/work/` e dois
scripts para completar o treino manualmente: `commands.sh` (Linux/macOS) e
`commands.bat` (Windows). Use o adequado ao seu ambiente.

## Etapa 7 - Reconhecimento (`src/ocr.py`)

Reconhece o texto em uma imagem recortada e devolve o texto puro, sem filtragem
nem regex (linha única, `--psm 7`):

```bash
python src/ocr.py dados/imagem_recortada.png --lang fe_engschrift
```

Requisitos Python: `pip install -r requirements.txt` (além do binário do
Tesseract-OCR instalado no sistema; as ferramentas de treinamento são
necessárias apenas para a etapa 6).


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


