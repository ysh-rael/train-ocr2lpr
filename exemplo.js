
/**
 * 
 * Código para testes e validações da ideia
 * Ideia inicial: detectar a letra W em placas Mercosul.
 * ===========================
 * Problema: identificar a letra W em placas onde a LPR reconhece como H. Físicamente não é possível mover a câmera e a iluminação é uma solução, mas nem sempre resolverá o problema..
 * 
 *============================
 * Identifica W em uma matriz 16x8.
 * Comparação por similaridade estrutural com W e H.
 *
 * Entrada: matriz 16x8 ou vetor de 128 números.
 * Valores maiores representam traços mais escuros.
 */

function detectMercosulW(input, opts = {}) {
    const {
        darkIsHigh = true,
        threshold = 0.65,
        minMargin = 0.05
    } = opts

    // Templates de referência 16x8.
    // Valores entre 0 e 1.
    const templates = {
        W: [
            [1, 0.5, 0, 0, 0, 0, 0.5, 1],
            [1, 0.7, 0, 0, 0, 0, 0.7, 1],
            [0.9, 0.8, 0, 0, 0, 0, 0.8, 0.9],
            [0.8, 1, 0.2, 0, 0, 0.2, 1, 0.8],
            [0.7, 1, 0.5, 0, 0, 0.5, 1, 0.7],
            [0.6, 1, 0.8, 0.3, 0.3, 0.8, 1, 0.6],
            [0.5, 1, 1, 0.7, 0.7, 1, 1, 0.5],
            [0.4, 1, 1, 1, 1, 1, 1, 0.4],
            [0.3, 1, 1, 1, 1, 1, 1, 0.3],
            [0.3, 1, 1, 0.7, 0.7, 1, 1, 0.3],
            [0.2, 1, 0.9, 0.3, 0.3, 0.9, 1, 0.2],
            [0.2, 0.9, 0.7, 0, 0, 0.7, 0.9, 0.2],
            [0.1, 0.8, 0.5, 0, 0, 0.5, 0.8, 0.1],
            [0.1, 0.7, 0.3, 0, 0, 0.3, 0.7, 0.1],
            [0, 0.5, 0.2, 0, 0, 0.2, 0.5, 0],
            [0, 0.3, 0, 0, 0, 0, 0.3, 0]
        ],

        H: [
            [1, 0.7, 0, 0, 0, 0, 0.7, 1],
            [1, 0.7, 0, 0, 0, 0, 0.7, 1],
            [1, 0.7, 0, 0, 0, 0, 0.7, 1],
            [1, 0.7, 0, 0, 0, 0, 0.7, 1],
            [1, 0.7, 0, 0, 0, 0, 0.7, 1],
            [1, 0.7, 0, 0, 0, 0, 0.7, 1],
            [1, 0.7, 0.2, 0.3, 0.3, 0.2, 0.7, 1],
            [1, 0.7, 0.5, 0.8, 0.8, 0.5, 0.7, 1],
            [1, 0.7, 0.8, 1, 1, 0.8, 0.7, 1],
            [1, 0.7, 0.5, 0.8, 0.8, 0.5, 0.7, 1],
            [1, 0.7, 0.2, 0.3, 0.3, 0.2, 0.7, 1],
            [1, 0.7, 0, 0, 0, 0, 0.7, 1],
            [1, 0.7, 0, 0, 0, 0, 0.7, 1],
            [1, 0.7, 0, 0, 0, 0, 0.7, 1],
            [1, 0.7, 0, 0, 0, 0, 0.7, 1],
            [1, 0.7, 0, 0, 0, 0, 0.7, 1]
        ]
    }

    // Converte entrada.
    let grid

    if (input.length === 128) {
        grid = Array.from(
            { length: 16 },
            (_, r) => input.slice(r * 8, r * 8 + 8)
        )
    } else if (
        input.length === 16 &&
        input.every(row => row.length === 8)
    ) {
        grid = input
    } else {
        throw new Error("Matriz deve possuir 16 linhas e 8 colunas.")
    }

    // Normalização.
    const values = grid.flat()
    const min = Math.min(...values)
    const max = Math.max(...values)
    const span = max - min

    if (span === 0) {
        throw new Error("Matriz sem variação.")
    }

    const normalized = grid.map(row =>
        row.map(value => {
            const v = (value - min) / span
            return darkIsHigh ? v : 1 - v
        })
    )

    // Similaridade Dice ponderada.
    function compare(a, b) {
        let intersection = 0
        let sumA = 0
        let sumB = 0

        for (let r = 0; r < 16; r++) {
            for (let c = 0; c < 8; c++) {
                intersection += Math.min(a[r][c], b[r][c])
                sumA += a[r][c]
                sumB += b[r][c]
            }
        }

        return (2 * intersection) / (sumA + sumB || 1)
    }

    const scoreW = compare(normalized, templates.W)
    const scoreH = compare(normalized, templates.H)

    const margin = scoreW - scoreH

    const isW =
        scoreW >= threshold &&
        margin >= minMargin

    return {
        isW,
        character: isW ? "W" : null,
        score: Number(scoreW.toFixed(4)),
        scoreH: Number(scoreH.toFixed(4)),
        margin: Number(margin.toFixed(4)),
        details: {
            threshold,
            minMargin
        }
    }
}

// ==================================================
// TESTE
// ==================================================

// Aqui coloca outro template de teste, por exemplo, a letra H.
const templateH16x8 = [...templates.H]
const templateW16x8 = [...templates.W]


const result = detectMercosulW(templateW16x8)

console.log("MATRIZ 16x8:")
console.table(templateW16x8)

console.log("RESULTADO:")
console.log(result)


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