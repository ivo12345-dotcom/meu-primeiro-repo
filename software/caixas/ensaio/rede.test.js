'use strict'
// Guardas sobre a rede do piloto automático na caixa 1 (caixa1/rede.h), lidas do código, e os ensaios com
// a placa ligada por USB (sem o módulo de linha montado: é como ela está até se ligar ao piloto).
//   1. a caixa arranca sempre com a rede desligada, e só o comando "rede" do portátil a liga;
//   2. só se escreve no modo 2, só enquanto se ouve alguém na rede, e com um teto por segundo;
//   3. uma ordem nunca fica guardada à espera de a rede acordar;
//   4. a linha $AQN que a caixa manda é a que o portátil lê, e a que o portátil manda é a que a caixa lê;
//   5. os dois pinos não são de mais ninguém, e a caixa 2 continua sem poder escrever na linha do motor.
// O que isto NÃO prova: a conversa com o piloto verdadeiro. Essa só se prova ligada a ele.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { abrir, comPlaca } = require('./placa')
const { ler, escrever } = require('../../signalk-arlequin-caixas/lib/linhas')

const RAIZ = path.join(__dirname, '..')
const semComentarios = (texto) => texto.replace(/\r\n/g, '\n').split('\n').map(l => l.replace(/\/\/.*$/, '')).join('\n')
const fonte = (nome) => semComentarios(fs.readFileSync(path.join(RAIZ, nome), 'utf8'))
const fontes = (pasta) => fs.readdirSync(path.join(RAIZ, pasta)).filter(n => /\.(h|ino|cpp)$/.test(n)).map(n => `${pasta}/${n}`)
const escapar = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function corpo (codigo, assinatura) {
  const achado = new RegExp(`${escapar(assinatura)} \\{\\n([\\s\\S]*?)\\n\\}`).exec(codigo)
  assert.ok(achado, `falta a função: ${assinatura}`)
  return achado[1]
}
const vezes = (texto, pedaco) => texto.split(pedaco).length - 1
const numero = (codigo, nome) => {
  const achado = new RegExp(`${nome} = (\\d+)`).exec(codigo)
  assert.ok(achado, `falta o valor de ${nome}`)
  return Number(achado[1])
}

const REDE = fonte('caixa1/rede.h')
const PROGRAMA = fonte('caixa1/caixa1.ino')

test('a rede arranca desligada, e só o comando "rede" do portátil a liga', () => {
  assert.match(REDE, /inline uint8_t redeModoAtual = REDE_DESLIGADA;/)
  assert.match(REDE, /static bool redeMontada = false;/)
  // o controlador do chip só se monta num sítio, dentro do redeModo
  assert.equal(vezes(REDE, 'twai_driver_install('), 1)
  assert.equal(vezes(corpo(REDE, 'inline bool redeModo(long modo)'), 'twai_driver_install('), 1)
  // e o redeModo só é chamado pelo comando do portátil
  assert.equal(vezes(PROGRAMA, 'redeModo('), 1)
  assert.match(PROGRAMA, /strcmp\(nome, "rede"\) == 0 && quantos == 1[\s\S]{0,200}redeModo\(v\[0\]\)/)
  // no arranque (setup) não há nada da rede
  assert.doesNotMatch(corpo(PROGRAMA, 'void setup()'), /rede[A-Z]/)
})

test('só o rede.h mexe no controlador da linha e nos dois pinos dela', () => {
  for (const nome of fontes('caixa1')) {
    if (nome === 'caixa1/rede.h') continue
    const codigo = fonte(nome)
    assert.doesNotMatch(codigo, /\btwai_/, `${nome} mexe no controlador da linha`)
    if (nome !== 'caixa1/pinos.h') assert.doesNotMatch(codigo, /PINO_REDE_/, `${nome} mexe nos pinos da rede`)
  }
  assert.doesNotMatch(REDE, /pinMode|digitalWrite|digitalRead/, 'o rede.h mexe em pinos à mão')
})

test('os pinos da rede (D4 a ler, D25 a escrever) não são de mais nada na caixa 1', () => {
  const pinos = fonte('caixa1/pinos.h')
  const todos = [...pinos.matchAll(/const \w+ (PINO_\w+) = (\d+);/g)].map(m => [m[1], Number(m[2])])
  const de = Object.fromEntries(todos)
  assert.equal(de.PINO_REDE_LE, 4)
  assert.equal(de.PINO_REDE_ESCREVE, 25)
  for (const [nome, n] of todos) {
    if (nome.startsWith('PINO_REDE_')) continue
    assert.ok(n !== 4 && n !== 25, `${nome} usa o pino ${n}, que é da rede do piloto`)
  }
})

test('só se escreve na rede no modo 2, enquanto se ouve alguém nela, e com um teto por segundo', () => {
  assert.equal(vezes(REDE, 'twai_transmit('), 1)
  const linha = corpo(REDE, 'inline bool redeLinha(const char *linha, uint32_t agora)')
  const recusa = linha.indexOf('if (!redeMontada || redeModoAtual != REDE_ESCREVE || calada || redeNaJanela >= REDE_TETO) {')
  const escreve = linha.indexOf('twai_transmit(')
  assert.ok(recusa > 0 && escreve > recusa, 'a recusa tem de vir antes de se escrever')
  assert.match(linha.slice(recusa, escreve), /redeRecusadas\+\+;\s*return true;\s*\}/)
  assert.match(linha, /const bool calada = !redeOuviu \|\| agora - redeOuvidaEm > REDE_CALADA_MS;/)
  // nunca se espera pela linha: sem espaço, a trama perde-se
  assert.match(linha, /twai_transmit\(&m, 0\)/)
  // só tramas de identificador comprido, que são as desta rede
  assert.match(linha, /m\.extd = 1;/)
  assert.match(linha, /if \(id > 0x1FFFFFFFUL\) return false;/)
  // o teto: 300 por segundo; e o silêncio: 2 s, o mesmo que o portátil usa
  assert.equal(numero(REDE, 'REDE_TETO') * (1000 / numero(REDE, 'REDE_JANELA_MS')), 300)
  assert.equal(numero(REDE, 'REDE_CALADA_MS'), 2000)
  const doPortatil = fs.readFileSync(path.join(RAIZ, '..', 'signalk-arlequin-caixas', 'lib', 'rede.js'), 'utf8')
  assert.match(doPortatil, /const CALADA = 2000 /)
})

test('uma ordem não fica guardada à espera de a rede acordar: calada com tramas por sair, deitam-se fora', () => {
  const corre = corpo(REDE, 'inline void redeCorre(uint32_t agora)')
  assert.match(corre, /redeOuviu = true;\s*redeOuvidaEm = agora;/)
  assert.match(corre, /redeModoAtual == REDE_ESCREVE && s\.msgs_to_tx > 0 && \(!redeOuviu \|\| agora - redeOuvidaEm > REDE_CALADA_MS\)\) \{\s*twai_stop\(\);\s*twai_start\(\);\s*redeLargadas\+\+;/)
  // ao ligar a rede, começa-se sem ter ouvido ninguém
  assert.match(corpo(REDE, 'inline bool redeModo(long modo)'), /redeOuviu = false;/)
})

test('em escuta a caixa não confirma as tramas dos outros nem escreve', () => {
  assert.match(corpo(REDE, 'inline bool redeModo(long modo)'), /modo == REDE_ESCREVE \? TWAI_MODE_NORMAL : TWAI_MODE_LISTEN_ONLY/)
  assert.match(REDE, /TWAI_TIMING_CONFIG_250KBITS\(\)/)
})

test('a linha $AQN que a caixa manda é a que o portátil lê, e a que o portátil manda é a que a caixa lê', () => {
  const corre = corpo(REDE, 'inline void redeCorre(uint32_t agora)')
  assert.match(corre, /snprintf\(id, sizeof\(id\), "%08lX"/)
  assert.match(corre, /snprintf\(dados \+ 2 \* k, 3, "%02X", m\.data\[k\]\)/)
  assert.match(corre, /AqLinha\("N"\)\.t\(id\)\.t\(dados\)\.manda\(Serial\);/)
  // a mesma linha, feita pelo portátil: 8 letras de identificador, uma vírgula na posição 13, até 8 bytes
  const exemplo = escrever('N', ['1DEFCC23', '40163B9FF0818621'])
  assert.deepEqual(ler(exemplo), { tipo: 'rede', id: 0x1DEFCC23, dados: '40163B9FF0818621' })
  assert.equal(exemplo.indexOf(','), 4)
  assert.equal(exemplo[13], ',')
  const linha = corpo(REDE, 'inline bool redeLinha(const char *linha, uint32_t agora)')
  assert.match(linha, /strncmp\(linha, "\$AQN,", 5\) != 0\) return false;/)
  assert.match(linha, /if \(linha\[13\] != ','\) return false;/)
  assert.match(linha, /aqSoma\(linha \+ 1, n - 4\)/)
})

test('uma trama para a rede não é uma ordem: vê-se antes das ordens, sem resposta e sem as fazer esperar', () => {
  const tramaEm = PROGRAMA.indexOf('if (redeLinha(linha, agora)) return false;')
  assert.ok(tramaEm > 0)
  assert.equal(vezes(PROGRAMA, 'redeLinha('), 1)
  assert.equal(vezes(PROGRAMA, 'redeCorre(agora);'), 1)
  assert.match(corpo(PROGRAMA, 'void loop()'), /redeCorre\(agora\);/)
})

test('o batimento da caixa 1 diz o modo da rede, e o portátil lê-o', () => {
  assert.match(PROGRAMA, /\.i\(redeModoAtual\)/)
  const b = ler(escrever('B', [1, 1000, '0.5.0', 0, 0, 0, 0, 0, 0, 2]))
  assert.equal(b.rede, 2)
})

test('a caixa 2 não tem nada da rede do piloto, e continua sem poder escrever na linha do motor', () => {
  for (const nome of fontes('caixa2')) {
    const codigo = fonte(nome)
    assert.doesNotMatch(codigo, /rede\.h|PINO_REDE_|\bredeModo\b/, `${nome} traz a rede do piloto`)
    assert.doesNotMatch(codigo, /twai_transmit|TWAI_MODE_NORMAL/, `${nome} pode escrever na linha do motor`)
  }
})

// --- Com a placa ligada (ARLEQUIN_CAIXA1=COMx), sem o módulo de linha montado ---------------------------
const PORTA = comPlaca('ARLEQUIN_CAIXA1')
const COM_PLACA = PORTA ? {} : { skip: 'sem a placa ligada: definir ARLEQUIN_CAIXA1=COMx' }
const batimento1 = (linha) => {
  const b = ler(linha)
  return b && b.tipo === 'batimento' && b.caixa === 1 ? b : null
}
async function comACaixa (ensaio) {
  const p = await abrir(PORTA)
  try {
    await ensaio(p)
  } finally {
    try { await p.manda('rede', 0) } catch {}
    await p.fechar()
  }
}
const estadoDaRede = async (p) => Object.fromEntries((await p.manda('rede-estado')).split(';').map(par => par.split('=')).map(([k, v]) => [k, Number(v)]))

test('placa: a rede vem desligada e o batimento di-lo; liga-se em escuta e desliga-se a pedido', COM_PLACA, () => comACaixa(async (p) => {
  assert.equal(await p.manda('rede', 0), 'ok')
  assert.equal((await p.ate(batimento1, 2500, 'o batimento')).rede, 0)
  assert.equal((await estadoDaRede(p)).linha, 9)
  assert.equal(await p.manda('rede', 1), 'ok')
  assert.equal((await p.ate((l) => { const b = batimento1(l); return b && b.rede === 1 ? b : null }, 3000, 'o batimento em escuta')).rede, 1)
  assert.equal((await estadoDaRede(p)).linha, 1, 'o controlador a correr')
  assert.equal(await p.manda('rede', 3), 'fora-dos-limites')
  assert.equal(await p.manda('rede', 0), 'ok')
  assert.equal((await estadoDaRede(p)).modo, 0)
}))

test('placa: sem ouvir ninguém na rede, a caixa não escreve nada do que o portátil lhe mandar, e não se cala', COM_PLACA, () => comACaixa(async (p) => {
  assert.equal(await p.manda('rede', 2), 'ok')
  const antes = await estadoDaRede(p)
  for (let i = 0; i < 20; i++) await p.escreve(escrever('N', ['1DEFCC23', '40163B9FF0818621']) + String.fromCharCode(10))
  const depois = await estadoDaRede(p)
  assert.equal(depois.tx, antes.tx, 'não se entregou nada ao controlador')
  assert.equal(depois.nao - antes.nao, 20, 'as vinte contam-se como recusadas')
  await p.ate(batimento1, 2500, 'o batimento depois das tramas')
}))
