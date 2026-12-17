// Uso: node src/reconhecer.js <imagem> [--label=arquivo.txt]
const fs = require('fs')
const path = require('path')
const { lerCinza, recortar } = require('./imagem')
const R = require('./rede')

// Binarização adaptativa (média local via imagem integral) + componentes conectados.
function componentes(img, janela, t) {
  const { px, w, h } = img
  const W = w + 1
  const I = new Float64Array(W * (h + 1))
  for (let y = 0; y < h; y++) {
    let linha = 0
    for (let x = 0; x < w; x++) {
      linha += px[y * w + x]
      I[(y + 1) * W + x + 1] = I[y * W + x + 1] + linha
    }
  }
  const s = Math.max(4, Math.round(w * janela / 2))
  const bin = new Uint8Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - s), b = Math.min(w, x + s)
      const c = Math.max(0, y - s), d = Math.min(h, y + s)
      const media = (I[d * W + b] - I[c * W + b] - I[d * W + a] + I[c * W + a]) / ((b - a) * (d - c))
      bin[y * w + x] = px[y * w + x] < media * (1 - t) ? 1 : 0
    }

  const caixas = [], pilha = []
  for (let i = 0; i < bin.length; i++) {
    if (!bin[i]) continue
    let x1 = w, y1 = h, x2 = 0, y2 = 0, area = 0
    bin[i] = 0
    pilha.push(i)
    while (pilha.length) {
      const p = pilha.pop(), x = p % w, y = (p / w) | 0
      area++
      if (x < x1) x1 = x
      if (x > x2) x2 = x
      if (y < y1) y1 = y
      if (y > y2) y2 = y
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && bin[ny * w + nx]) {
            bin[ny * w + nx] = 0
            pilha.push(ny * w + nx)
          }
        }
    }
    const bw = x2 - x1 + 1, bh = y2 - y1 + 1
    if (bh > h * 0.1 && bh < h * 0.9 && bw / bh > 0.06 && bw / bh < 1.1 && area / (bw * bh) > 0.15)
      caixas.push([x1, y1, x2 + 1, y2 + 1])
  }
  return caixas
}

// Grupos de até 7 caixas de altura parecida e alinhadas (a placa pode estar inclinada).
function grupos(caixas) {
  const cx = b => (b[0] + b[2]) / 2, cy = b => (b[1] + b[3]) / 2, alt = b => b[3] - b[1]
  const achados = new Map()
  for (const a of caixas)
    for (const b of caixas) {
      if (cx(b) - cx(a) < alt(a) * 0.15) continue
      const m = (cy(b) - cy(a)) / (cx(b) - cx(a))
      if (Math.abs(m) > 0.8) continue
      const linha = caixas.filter(c =>
        alt(c) > alt(a) * 0.7 && alt(c) < alt(a) * 1.35 &&
        Math.abs(cy(c) - cy(a) - m * (cx(c) - cx(a))) < alt(a) * 0.2
      ).sort((p, q) => cx(p) - cx(q))
      for (let i = 0; i === 0 || i + 7 <= linha.length; i++) {
        const g = linha.slice(i, i + 7)
        if (g.length >= 4) achados.set(g.join('|'), g)
      }
    }
  return [...achados.values()]
}

// Lê as caixas. Com 7 caracteres, aplica o formato brasileiro:
// Mercosul LLLNLNN ou antigo LLLNNNN.
function classificar(modelo, img, caixas) {
  const probs = caixas.map(c => R.frente(modelo.pesos, recortar(img, c)).prob)
  const escolher = formato => {
    let texto = '', conf = 0
    const chars = probs.map((p, i) => {
      let melhor = -1
      for (let k = 0; k < 36; k++) {
        const tipo = k < 10 ? 'N' : 'L'
        if (formato && formato[i] !== tipo) continue
        if (!modelo.classesTreinadas.includes(R.CLASSES[k])) continue
        if (melhor < 0 || p[k] > p[melhor]) melhor = k
      }
      const c = melhor < 0 ? '?' : R.CLASSES[melhor]
      const pc = melhor < 0 ? 0 : p[melhor]
      texto += c
      conf += pc
      return { char: c, confianca: Number(pc.toFixed(3)), caixa: caixas[i] }
    })
    return { texto, confianca: conf / probs.length, chars }
  }
  if (caixas.length !== 7) return escolher(null)
  return ['LLLNLNN', 'LLLNNNN'].map(escolher).sort((a, b) => b.confianca - a.confianca)[0]
}

async function reconhecer(caminho, modelo, caixasProntas) {
  const img = await lerCinza(caminho)
  if (caixasProntas) return classificar(modelo, img, caixasProntas)
  const candidatos = new Map()
  for (const janela of [0.12, 0.25, 0.5])
    for (const t of [0.1, 0.2, 0.35])
      for (const g of grupos(componentes(img, janela, t))) candidatos.set(g.join('|'), g)
  let melhor = null, nota = -1
  for (const g of candidatos.values()) {
    const r = classificar(modelo, img, g)
    const altura = g.reduce((s, b) => s + b[3] - b[1], 0) / g.length
    // Prefere 7 caracteres, alta confiança e letras grandes.
    const n = r.confianca * (g.length / 7) ** 2 * Math.sqrt(altura / img.h)
    if (n > nota) { nota = n; melhor = r }
  }
  return melhor || { texto: '', confianca: 0, chars: [] }
}

async function main() {
  const imagem = process.argv[2]
  if (!imagem) return console.log('Uso: node src/reconhecer.js <imagem> [--label=arquivo.txt]')
  const modelo = R.carregar(path.join(__dirname, '..', 'pesos.json'))
  const label = process.argv.find(a => a.startsWith('--label='))
  const caixas = label && fs.readFileSync(label.slice(8), 'utf8').split(/\r?\n/)
    .filter(l => l.trim()).map(l => l.trim().split(/\s+/).slice(0, 4).map(Number))
  console.log(JSON.stringify(await reconhecer(imagem, modelo, caixas), null, 2))
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1) })
module.exports = { reconhecer, componentes, grupos }
