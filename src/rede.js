// Rede neural convolucional escrita do zero:
// 32x16 -> conv(8) -> pool -> conv(16) -> pool -> densa(64) -> 36 classes
const fs = require('fs')

const CLASSES = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const FORMAS = {
  k1: 8 * 9, b1: 8,
  k2: 16 * 8 * 9, b2: 16,
  w3: 64 * 512, b3: 64,
  w4: 36 * 64, b4: 36
}

function gauss() {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())
}

function criarPesos() {
  const fanIn = { k1: 9, k2: 72, w3: 512, w4: 64 }
  const p = {}
  for (const [nome, n] of Object.entries(FORMAS)) {
    p[nome] = new Float32Array(n)
    if (fanIn[nome]) {
      const s = Math.sqrt(2 / fanIn[nome])
      for (let i = 0; i < n; i++) p[nome][i] = gauss() * s
    }
  }
  return p
}

const zeros = () => Object.fromEntries(
  Object.entries(FORMAS).map(([k, n]) => [k, new Float32Array(n)]))

// Convolução 3x3 (mesmo tamanho) + ReLU.
function conv(x, ci, h, w, k, b, co) {
  const y = new Float32Array(co * h * w)
  for (let o = 0; o < co; o++)
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++) {
        let s = b[o]
        for (let i = 0; i < ci; i++)
          for (let dr = -1; dr <= 1; dr++) {
            const rr = r + dr
            if (rr < 0 || rr >= h) continue
            for (let dc = -1; dc <= 1; dc++) {
              const cc = c + dc
              if (cc < 0 || cc >= w) continue
              s += k[((o * ci + i) * 3 + dr + 1) * 3 + dc + 1] * x[(i * h + rr) * w + cc]
            }
          }
        if (s > 0) y[(o * h + r) * w + c] = s
      }
  return y
}

function convVolta(dy, y, x, ci, h, w, k, gk, gb, co) {
  const dx = new Float32Array(x.length)
  for (let o = 0; o < co; o++)
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++) {
        const p = (o * h + r) * w + c
        const d = y[p] > 0 ? dy[p] : 0
        if (d === 0) continue
        gb[o] += d
        for (let i = 0; i < ci; i++)
          for (let dr = -1; dr <= 1; dr++) {
            const rr = r + dr
            if (rr < 0 || rr >= h) continue
            for (let dc = -1; dc <= 1; dc++) {
              const cc = c + dc
              if (cc < 0 || cc >= w) continue
              const q = ((o * ci + i) * 3 + dr + 1) * 3 + dc + 1
              const t = (i * h + rr) * w + cc
              gk[q] += d * x[t]
              dx[t] += d * k[q]
            }
          }
      }
  return dx
}

// Max pooling 2x2, guardando a posição do máximo.
function pool(x, canais, h, w) {
  const y = new Float32Array(canais * (h / 2) * (w / 2))
  const pos = new Int32Array(y.length)
  let n = 0
  for (let k = 0; k < canais; k++)
    for (let r = 0; r < h; r += 2)
      for (let c = 0; c < w; c += 2, n++) {
        const i = (k * h + r) * w + c
        let m = i
        for (const j of [i + 1, i + w, i + w + 1]) if (x[j] > x[m]) m = j
        y[n] = x[m]
        pos[n] = m
      }
  return { y, pos }
}

function densa(x, W, b, n) {
  const y = new Float32Array(n)
  for (let o = 0; o < n; o++) {
    let s = b[o]
    for (let i = 0; i < x.length; i++) s += W[o * x.length + i] * x[i]
    y[o] = s
  }
  return y
}

function densaVolta(dy, x, W, gW, gb) {
  const dx = new Float32Array(x.length)
  for (let o = 0; o < dy.length; o++) {
    const d = dy[o]
    if (d === 0) continue
    gb[o] += d
    for (let i = 0; i < x.length; i++) {
      gW[o * x.length + i] += d * x[i]
      dx[i] += d * W[o * x.length + i]
    }
  }
  return dx
}

function frente(p, x, treino = false) {
  const a1 = conv(x, 1, 32, 16, p.k1, p.b1, 8)
  const p1 = pool(a1, 8, 32, 16)
  const a2 = conv(p1.y, 8, 16, 8, p.k2, p.b2, 16)
  const p2 = pool(a2, 16, 16, 8)
  const a3 = densa(p2.y, p.w3, p.b3, 64)
  for (let i = 0; i < 64; i++) {
    a3[i] = Math.max(0, a3[i])
    if (treino) a3[i] = Math.random() < 0.2 ? 0 : a3[i] / 0.8 // dropout
  }
  const z = densa(a3, p.w4, p.b4, 36)
  const max = Math.max(...z)
  const prob = z.map(v => Math.exp(v - max))
  const soma = prob.reduce((s, v) => s + v, 0)
  for (let i = 0; i < 36; i++) prob[i] /= soma
  return { x, a1, p1, a2, p2, a3, prob }
}

// Retropropagação: acumula os gradientes em g e devolve o erro (entropia cruzada).
function tras(p, g, f, alvo) {
  const d4 = Float32Array.from(f.prob)
  d4[alvo] -= 1
  const d3 = densaVolta(d4, f.a3, p.w4, g.w4, g.b4)
  for (let i = 0; i < 64; i++) d3[i] = f.a3[i] > 0 ? d3[i] / 0.8 : 0
  const dp2 = densaVolta(d3, f.p2.y, p.w3, g.w3, g.b3)
  const da2 = new Float32Array(f.a2.length)
  f.p2.pos.forEach((j, i) => { da2[j] += dp2[i] })
  const dp1 = convVolta(da2, f.a2, f.p1.y, 8, 16, 8, p.k2, g.k2, g.b2, 16)
  const da1 = new Float32Array(f.a1.length)
  f.p1.pos.forEach((j, i) => { da1[j] += dp1[i] })
  convVolta(da1, f.a1, f.x, 1, 32, 16, p.k1, g.k1, g.b1, 8)
  return -Math.log(f.prob[alvo] + 1e-9)
}

function criarAdam(p, taxa = 0.002) {
  const m = zeros(), v = zeros()
  let t = 0
  return (g, lote, fator = 1) => {
    t++
    const c1 = 1 - 0.9 ** t, c2 = 1 - 0.999 ** t
    for (const k in p)
      for (let i = 0; i < p[k].length; i++) {
        const gi = g[k][i] / lote
        m[k][i] = 0.9 * m[k][i] + 0.1 * gi
        v[k][i] = 0.999 * v[k][i] + 0.001 * gi * gi
        p[k][i] -= taxa * fator * (m[k][i] / c1) / (Math.sqrt(v[k][i] / c2) + 1e-8)
        g[k][i] = 0
      }
  }
}

function salvar(arquivo, pesos, classesTreinadas) {
  const dados = { classes: CLASSES, classesTreinadas, pesos: {} }
  for (const k in pesos) dados.pesos[k] = Array.from(pesos[k])
  fs.writeFileSync(arquivo, JSON.stringify(dados))
}

function carregar(arquivo) {
  const d = JSON.parse(fs.readFileSync(arquivo, 'utf8'))
  for (const k in FORMAS) d.pesos[k] = Float32Array.from(d.pesos[k])
  return d
}

module.exports = { CLASSES, criarPesos, zeros, frente, tras, criarAdam, salvar, carregar }
