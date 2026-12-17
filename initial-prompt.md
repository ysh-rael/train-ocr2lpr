# TRAIN OCR to LPR
Esse projeto tem como objetivo treinar um modelo de OCR que permita reconhecer a font FE Engschrift utilizada em placas de veículos mercosul. O foco é a font FE Engschrift.

O sistema  não precisa reconhecer a placa, a imagem enviada já será o recorte, precisa somente ler o conteudo e devolver o texto reconhecido.

Precisa permitir retreinar o modelo com novos dados.

Em produção ocorreção que o peso será retroalimentado com seus proprios erros. Quando ele errar a placa, o usuário ira corrigir o texto da placa, criar uma anotação do carrectare e isso sera utilizado para retreinar o modelo. Assim, o modelo melhora continuamente com base nas correções feitas pelos usuários.

## Estrutura do Projeto
```plaintext
project/
├── data/
│   ├── images/
│   └── labels/
├── src/
│   ├── train
│   └── ocr
├── requirements.txt
├── pesos.json
├── view-dataset.html
├── create-dataset.html
└── README.md
```

Apos o treinamento, deve gerar um modelo treinado (pesos.json) que possa ser utilizado para reconhecer o texto em novas imagens recortadas de placas.

As imagens recortadas das placas devem ser armazenadas na pasta `data/images/` e os respectivos rótulos de texto devem ser armazenados na pasta `data/labels/`. Cada arquivo de rótulo deve ter o mesmo nome da imagem correspondente, mas com a extensão `.txt`.

## Criar dataset
Pagina html que permite abrir uma pasta e suas subpastas e visualizar suas imagens. 

Permitir selecionar mais de um elemento por imagem, assim, uma imagem de uma placa pode ter mais de uma letra dentro dela. após concluir a etapa, permite salvar, o que vai redimencionar as imagens para um tamanho padrão, mantendo a marcação correta e alimentar as pastas `data/images/` e `data/labels/` com os arquivos correspondentes.

## Visualizar dataset

Página HTML que permita abrir a pasta `data/images/` e suas subpastas para visualizar as imagens armazenadas. A página deve exibir as imagens juntamente com os rótulos correspondentes da pasta `data/labels/`.

Na imagem, desenha um retangulo laranja em torno de cada letra ou elemento selecionado. e exibe o rótulo correspondente em cima ou próximo ao retangulo.

## Etapas do desenvolvimento
1. Criar estrutura de pastas do projeto.
2. Implementar a página HTML para criação do dataset.
3. Implementar a funcionalidade de redimensionamento das imagens e manutenção das marcações.
4. Implementar a alimentação das pastas `data/images/` e `data/labels/` com os arquivos correspondentes.
5. Implementar a página HTML para visualização do dataset.
6. Implementar o treinamento do modelo de OCR utilizando Terceract.
7. Implementar a funcionalidade de reconhecimento de texto em novas imagens recortadas de placas.