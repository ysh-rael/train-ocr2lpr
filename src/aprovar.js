// Depois de APAGAR em revisar/ as prévias .jpg erradas, rode: node src/aprovar.js
// As que sobraram vão para data/.
const fs = require('fs')
const path = require('path')

const raiz = path.join(__dirname, '..')
const revisar = path.join(raiz, 'revisar')
let ok = 0
for (const arq of fs.readdirSync(revisar).filter(a => a.endsWith('.jpg'))) {
  const base = arq.slice(0, -4)
  const origem = fs.readFileSync(path.join(revisar, base + '.origem'), 'utf8')
  fs.copyFileSync(origem, path.join(raiz, 'data', 'images', base + path.extname(origem)))
  fs.copyFileSync(path.join(revisar, base + '.txt'), path.join(raiz, 'data', 'labels', base + '.txt'))
  // O .txt fica em revisar/ para a imagem não ser anotada de novo.
  fs.unlinkSync(path.join(revisar, arq))
  ok++
}
console.log(`${ok} anotações aprovadas`)
