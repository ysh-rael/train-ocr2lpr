// Uso: node src/treinar.js [--epocas=30] [--amostras=200] [--continuar]
const fs = require('fs')
const path = require('path')
const { lerCinza, recortar } = require('./imagem')
const R = require('./rede')

const raiz = path.join(__dirname, '..')
const ARQ_PESOS = path.join(raiz, 'pesos.json')
const arg = (nome, padrao) => {
  const a = process.argv.find(v => v.startsWith(`--${nome}=`))
  return a ? Number(a.split('=')[1]) : padrao
}

// Label: uma linha por caractere -> x1 y1 x2 y2 C
function lerLabel(arquivo) {
  return fs.readFileSync(arquivo, 'utf8').split(/\r?\n/).filter(l => l.trim()).map((l, n) => {
    const [x1, y1, x2, y2, c] = l.trim().split(/\s+/)
    const caixa = [x1, y1, x2, y2].map(Number)
    const classe = R.CLASSES.indexOf((c || '').toUpperCase())
    if (classe < 0 || c.length !== 1 || !caixa.every(Number.isFinite) || caixa[2] <= caixa[0] || caixa[3] <= caixa[1])
      throw new Error(`${arquivo}, linha ${n + 1} inválida: "${l}"`)
    return { caixa, classe }
  })
}

async function carregarDados() {
  const dirImg = path.join(raiz, 'data', 'images')
  const dirLab = path.join(raiz, 'data', 'labels')
  const imagens = []
  for (const nome of fs.readdirSync(dirImg).filter(n => /\.(png|jpe?g|webp)$/i.test(n)).sort()) {
    const label = path.join(dirLab, path.parse(nome).name + '.txt')
    if (!fs.existsSync(label)) { console.warn('Sem label, ignorada:', nome); continue }
    const img = await lerCinza(path.join(dirImg, nome))
    imagens.push(lerLabel(label).map(a => ({ ...a, img })))
  }
  if (!imagens.length) throw new Error('Nenhum par imagem + label encontrado em data/.')
  return imagens
}

const embaralhar = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.random() * (i + 1) | 0
      ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

async function main() {
  const imagens = embaralhar(await carregarDados())
  // A validação separa IMAGENS inteiras, que a rede nunca vê no treino.
  const nVal = imagens.length >= 5 ? Math.ceil(imagens.length * 0.15) : 0
  const validacao = imagens.slice(0, nVal).flat()
  const porClasse = new Map()
  for (const a of imagens.slice(nVal).flat()) {
    if (!porClasse.has(a.classe)) porClasse.set(a.classe, [])
    porClasse.get(a.classe).push(a)
  }
  const continuar = process.argv.includes('--continuar')
  const anterior = continuar ? R.carregar(ARQ_PESOS) : null
  if (continuar) fs.copyFileSync(ARQ_PESOS, path.join(raiz, 'pesos.anterior.json'))
  // Ao continuar, mantém as classes que os pesos já conheciam.
  const treinadas = [...R.CLASSES].filter((c, i) =>
    porClasse.has(i) || anterior?.classesTreinadas.includes(c)).join('')
  const faltam = [...R.CLASSES].filter(c => !treinadas.includes(c)).join('')
  console.log(`Imagens: ${imagens.length} (validação: ${nVal})`)
  console.log(`Classes no treino: ${treinadas}`)
  if (faltam) console.log(`ATENÇÃO, sem exemplos de: ${faltam}`)
  if (!nVal) console.log('ATENÇÃO: menos de 5 imagens, não há como medir acerto real.')

  const pesos = anterior ? anterior.pesos : R.criarPesos()
  const g = R.zeros()
  const passo = R.criarAdam(pesos, continuar ? 0.0005 : 0.002)
  const epocas = arg('epocas', 30), amostras = arg('amostras', 200), LOTE = 16
  let melhor = Infinity

  for (let e = 1; e <= epocas; e++) {
    // Classes balanceadas: mesma quantidade de amostras para cada caractere.
    const fila = []
    for (const lista of porClasse.values())
      for (let i = 0; i < amostras; i++) fila.push(lista[Math.random() * lista.length | 0])
    embaralhar(fila)

    const fator = e > epocas * 0.7 ? 0.2 : 1
    let erro = 0, certos = 0
    for (let i = 0; i < fila.length; i++) {
      const a = fila[i]
      const f = R.frente(pesos, recortar(a.img, a.caixa, true), true)
      if (f.prob.indexOf(Math.max(...f.prob)) === a.classe) certos++
      erro += R.tras(pesos, g, f, a.classe)
      if ((i + 1) % LOTE === 0 || i === fila.length - 1) passo(g, (i % LOTE) + 1, fator)
    }

    let linha = `época ${e}/${epocas}  erro=${(erro / fila.length).toFixed(4)}  treino=${(100 * certos / fila.length).toFixed(1)}%`
    let criterio = erro / fila.length
    if (validacao.length) {
      let ok = 0, ev = 0
      for (const a of validacao) {
        const { prob } = R.frente(pesos, recortar(a.img, a.caixa))
        if (prob.indexOf(Math.max(...prob)) === a.classe) ok++
        ev -= Math.log(prob[a.classe] + 1e-9)
      }
      criterio = ev / validacao.length
      linha += `  validação=${(100 * ok / validacao.length).toFixed(1)}%`
    }
    if (!validacao.length || criterio < melhor) {
      melhor = criterio
      R.salvar(ARQ_PESOS, pesos, treinadas)
      linha += '  (salvo)'
    }
    console.log(linha)
  }
  console.log('Pesos gravados em', ARQ_PESOS)
}

main().catch(e => { console.error(e.message); process.exit(1) })