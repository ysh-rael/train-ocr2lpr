// Anota placas automaticamente usando o texto que está no nome do arquivo.
// Uso: node src/anotar.js <pasta> "<padrão>" [--limite=2000] [--minimo=0.6]
// Padrão: {{placa}} marca a placa, {{qualquer_nome}} e * aceitam qualquer texto.
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const sharp = require('sharp')
const { lerCinza, recortar } = require('./imagem')
const { componentes, grupos } = require('./reconhecer')
const R = require('./rede')

const raiz = path.join(__dirname, '..')
const dir = (...p) => { const d = path.join(raiz, ...p); fs.mkdirSync(d, { recursive: true }); return d }
const opcao = (nome, padrao) => {
  const a = process.argv.find(v => v.startsWith(`--${nome}=`))
  return a ? Number(a.split('=')[1]) : padrao
}

function criarRegex(padrao) {
  if (!padrao.includes('{{placa}}')) throw new Error('O padrão precisa conter {{placa}}')
  const partes = padrao.split(/(\{\{\w+\}\}|\*)/).map(p => {
    if (p === '{{placa}}') return '(?<placa>[A-Z]{3}[- _]?\\d[A-Z0-9]\\d{2})'
    if (p === '*' || /^\{\{\w+\}\}$/.test(p)) return '.*?'
    return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  })
  return new RegExp(`^${partes.join('')}$`, 'i')
}

function* listar(pasta) {
  for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
    const p = path.join(pasta, e.name)
    if (e.isDirectory()) yield* listar(p)
    else if (/\.(png|jpe?g|webp)$/i.test(e.name)) yield p
  }
}

// Confere se as 7 caixas têm cara de placa: alturas parecidas e espaçamento regular.
function geometriaBoa(g) {
  const h = g.map(b => b[3] - b[1])
  const dist = g.slice(1).map((b, i) => (b[0] + b[2] - g[i][0] - g[i][2]) / 2)
  return Math.min(...h) / Math.max(...h) > 0.8 && Math.max(...dist) / Math.min(...dist) < 2.2
}

// Entre os grupos de 7 caixas, escolhe o que melhor combina com a placa do nome.
function localizar(img, placa, modelo) {
  const candidatos = new Map()
  for (const janela of [0.12, 0.25, 0.5])
    for (const t of [0.1, 0.2, 0.35])
      for (const g of grupos(componentes(img, janela, t)))
        if (g.length === 7) candidatos.set(g.join('|'), g)

  let melhor = null
  for (const g of candidatos.values()) {
    let soma = 0, pior = 1, conhecidos = 0
    g.forEach((caixa, i) => {
      if (!modelo.classesTreinadas.includes(placa[i])) { soma += 0.5; return }
      const p = R.frente(modelo.pesos, recortar(img, caixa)).prob[R.CLASSES.indexOf(placa[i])]
      soma += p
      pior = Math.min(pior, p)
      conhecidos++
    })
    const altura = g.reduce((s, b) => s + b[3] - b[1], 0) / 7
    const nota = (soma / 7) * Math.sqrt(altura / img.h) * (geometriaBoa(g) ? 1 : 0.5)
    if (!melhor || nota > melhor.nota) melhor = { caixas: g, nota, pior, conhecidos }
  }
  return melhor
}

// Folga lateral para ficar parecido com a anotação manual.
function comFolga(img, [x1, y1, x2, y2]) {
  const f = Math.round((x2 - x1) * 0.1)
  return [Math.max(0, x1 - f), y1, Math.min(img.w, x2 + f), y2]
}

async function previa(origem, destino, img, caixas, placa) {
  const esp = Math.max(1, Math.round(img.w / 300))
  const fonte = Math.max(10, Math.round(img.h / 18))
  const formas = caixas.map(([x1, y1, x2, y2], i) =>
    `<rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" fill="none" stroke="red" stroke-width="${esp}"/>` +
    `<text x="${x1}" y="${Math.max(fonte, y1 - 4)}" font-size="${fonte}" fill="yellow">${placa[i]}</text>`).join('')
  const svg = `<svg width="${img.w}" height="${img.h}" xmlns="http://www.w3.org/2000/svg">${formas}</svg>`
  await sharp(origem).flatten().composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 80 }).toFile(destino)
}

async function main() {
  const [pasta, padrao] = process.argv.slice(2)
  if (!pasta || !padrao) return console.log('Uso: node src/anotar.js <pasta> "<padrão>" [--limite=N] [--minimo=0.6]')
  const regex = criarRegex(padrao)
  const modelo = R.carregar(path.join(raiz, 'pesos.json'))
  const limite = opcao('limite', Infinity), minimo = opcao('minimo', 0.6)
  const imagens = dir('data', 'images'), labels = dir('data', 'labels')
  const revisar = dir('revisar'), amostra = dir('amostra')

  // Embaralha para que --limite pegue dias e câmeras variados.
  const arquivos = [...listar(pasta)]
  for (let i = arquivos.length - 1; i > 0; i--) {
    const j = Math.random() * (i + 1) | 0
    ;[arquivos[i], arquivos[j]] = [arquivos[j], arquivos[i]]
  }
  console.log(`${arquivos.length} imagens encontradas`)

  const total = { aceitas: 0, revisar: 0, semPlacaNoNome: 0, semCaixas: 0, jaFeitas: 0, erro: 0 }
  let feitas = 0
  for (const origem of arquivos) {
    if (feitas >= limite) break
    const nome = path.basename(origem), ext = path.extname(nome)
    const m = nome.match(regex)
    if (!m) { total.semPlacaNoNome++; continue }
    // Sufixo evita colisão entre arquivos de mesmo nome em subpastas diferentes.
    const id = crypto.createHash('md5').update(path.resolve(origem)).digest('hex').slice(0, 8)
    const base = `${path.parse(nome).name}_${id}`
    if (fs.existsSync(path.join(labels, base + '.txt')) || fs.existsSync(path.join(revisar, base + '.txt'))) {
      total.jaFeitas++
      continue
    }
    try {
      const placa = m.groups.placa.toUpperCase().replace(/[^A-Z0-9]/g, '')
      const img = await lerCinza(origem)
      const r = localizar(img, placa, modelo)
      feitas++
      if (!r) { total.semCaixas++; fs.appendFileSync(path.join(raiz, 'sem_caixas.txt'), origem + '\n'); continue }
      const caixas = r.caixas.map(c => comFolga(img, c))
      const texto = caixas.map((c, i) => `${c.join(' ')} ${placa[i]}`).join('\n') + '\n'
      const aceita = geometriaBoa(r.caixas) && r.conhecidos >= 2 && r.pior >= minimo
      if (aceita) {
        fs.copyFileSync(origem, path.join(imagens, base + ext))
        fs.writeFileSync(path.join(labels, base + '.txt'), texto)
        if (total.aceitas++ % 50 === 0) await previa(origem, path.join(amostra, base + '.jpg'), img, caixas, placa)
      } else {
        fs.writeFileSync(path.join(revisar, base + '.txt'), texto)
        fs.writeFileSync(path.join(revisar, base + '.origem'), path.resolve(origem))
        await previa(origem, path.join(revisar, base + '.jpg'), img, caixas, placa)
        total.revisar++
      }
    } catch (e) {
      total.erro++
      console.warn(origem, e.message)
    }
    if (feitas % 100 === 0) console.log(feitas, total)
  }
  console.log(total)
}

main().catch(e => { console.error(e.message); process.exit(1) })
