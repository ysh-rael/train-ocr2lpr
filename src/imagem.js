// Leitura de imagem e recorte de caracteres.
const sharp = require('sharp')

const ALTURA = 32
const LARGURA = 16

async function lerCinza(caminho) {
  const { data, info } = await sharp(caminho)
    .flatten().grayscale().raw().toBuffer({ resolveWithObject: true })
  const px = new Float32Array(info.width * info.height)
  for (let i = 0; i < px.length; i++) px[i] = data[i * info.channels] / 255
  return { px, w: info.width, h: info.height }
}

// Interpolação bilinear.
function pixel(img, x, y) {
  x = Math.max(0, Math.min(img.w - 1.001, x))
  y = Math.max(0, Math.min(img.h - 1.001, y))
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0
  const i = y0 * img.w + x0, p = img.px
  return (p[i] * (1 - fx) + p[i + 1] * fx) * (1 - fy) +
         (p[i + img.w] * (1 - fx) + p[i + img.w + 1] * fx) * fy
}

/**
 * Recorta a caixa [x1,y1,x2,y2] para 32x16 e normaliza (traço escuro = positivo).
 * Com aumentar=true cria variações (rotação, inclinação, escala, borrão, ruído).
 */
function recortar(img, [x1, y1, x2, y2], aumentar = false) {
  const r = (a) => (aumentar ? (Math.random() * 2 - 1) * a : 0)
  const bw = x2 - x1, bh = y2 - y1
  const cx = (x1 + x2) / 2 + r(0.08) * bw
  const cy = (y1 + y2) / 2 + r(0.05) * bh
  const sw = bw * (aumentar ? 0.88 + r(0.2) : 1), sh = bh * (1 + r(0.08))
  const ang = r(0.12), cis = r(0.15)
  const cos = Math.cos(ang), sen = Math.sin(ang)
  const borrao = aumentar ? Math.random() * 0.04 * bw : 0
  const out = new Float32Array(ALTURA * LARGURA)

  for (let j = 0; j < ALTURA; j++) {
    for (let i = 0; i < LARGURA; i++) {
      const v = ((j + 0.5) / ALTURA - 0.5) * sh
      const u = ((i + 0.5) / LARGURA - 0.5) * sw + cis * v
      const x = cx + u * cos - v * sen
      const y = cy + u * sen + v * cos
      let s = pixel(img, x, y)
      if (borrao) {
        s = (s + pixel(img, x - borrao, y) + pixel(img, x + borrao, y) +
             pixel(img, x, y - borrao) + pixel(img, x, y + borrao)) / 5
      }
      out[j * LARGURA + i] = s
    }
  }

  let media = 0, desvio = 0
  for (const v of out) media += v
  media /= out.length
  for (const v of out) desvio += (v - media) ** 2
  desvio = Math.sqrt(desvio / out.length) || 1
  const contraste = 1 + r(0.3), brilho = r(0.3)
  for (let i = 0; i < out.length; i++) {
    out[i] = ((media - out[i]) / desvio) * contraste + brilho + r(0.15)
  }
  return out
}

module.exports = { lerCinza, recortar, ALTURA, LARGURA }
