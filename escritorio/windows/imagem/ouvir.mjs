// Transcreve os áudios dentro deste computador; nada sai daqui.
// O modelo ocupa cerca de 1 GB de memória, então fica em um processo que fecha quando ninguém usa.
import { fork, spawn } from "node:child_process"
import { createServer } from "node:http"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"

const TAXA = 16_000
const PARADO_MS = 10 * 60_000
const LIMITE_BYTES = 25 * 1024 * 1024
const LIMITE_SEGUNDOS = 15 * 60
const TRECHO = 28 * TAXA
const JANELA = TAXA / 20

/** Corta áudios longos no ponto mais silencioso perto do fim de cada trecho. */
export function trechos(amostras, tamanho = TRECHO) {
  const partes = []
  let inicio = 0
  while (amostras.length - inicio > tamanho) {
    const fim = inicio + tamanho
    let corte = fim
    let menor = Number.POSITIVE_INFINITY
    for (let i = fim - tamanho / 4; i + JANELA <= fim; i += JANELA) {
      let energia = 0
      for (let j = i; j < i + JANELA; j++) {
        energia += amostras[j] ** 2
      }
      if (energia < menor) {
        menor = energia
        corte = i + JANELA / 2
      }
    }
    partes.push(amostras.subarray(inicio, corte))
    inicio = corte
  }
  partes.push(amostras.subarray(inicio))
  return partes
}

// ---------- processo que carrega o modelo ----------
function reconhece() {
  const pasta = process.env.OUVIR_MODELO
  const { OfflineRecognizer } = createRequire(import.meta.url)(
    "sherpa-onnx-node",
  )
  const modelo = new OfflineRecognizer({
    featConfig: { sampleRate: TAXA, featureDim: 80 },
    modelConfig: {
      transducer: {
        encoder: `${pasta}/encoder.int8.onnx`,
        decoder: `${pasta}/decoder.int8.onnx`,
        joiner: `${pasta}/joiner.int8.onnx`,
      },
      tokens: `${pasta}/tokens.txt`,
      modelType: "nemo_transducer",
      numThreads: 2,
    },
  })
  process.on("message", (pcm) => {
    const amostras = new Float32Array(pcm.length / 2)
    const inteiros = Buffer.from(pcm)
    for (let i = 0; i < amostras.length; i++) {
      amostras[i] = inteiros.readInt16LE(i * 2) / 32_768
    }
    const texto = trechos(amostras).map((parte) => {
      const fluxo = modelo.createStream()
      fluxo.acceptWaveform({ samples: parte, sampleRate: TAXA })
      modelo.decode(fluxo)
      return modelo.getResult(fluxo).text.trim()
    })
    process.send({ texto: texto.filter(Boolean).join(" ") })
  })
}

// ---------- quem atende os pedidos ----------
let filho
let relogio

function transcreve(pcm) {
  clearTimeout(relogio)
  if (!filho) {
    const novo = fork(fileURLToPath(import.meta.url), ["reconhece"], {
      serialization: "advanced",
      env: { ...process.env, NODE_OPTIONS: "" },
    })
    novo.on("exit", () => {
      if (filho === novo) {
        filho = undefined
      }
    })
    filho = novo
  }
  const atual = filho
  return new Promise((resolve, reject) => {
    const caiu = () => reject(new Error("A transcrição parou no meio"))
    atual.once("exit", caiu)
    atual.once("message", (resposta) => {
      atual.off("exit", caiu)
      relogio = setTimeout(() => atual.kill(), PARADO_MS)
      relogio.unref()
      resolve(resposta.texto)
    })
    atual.send(pcm)
  })
}

function paraPcm(audio) {
  return new Promise((resolve, reject) => {
    const p = spawn(
      process.env.OUVIR_FFMPEG,
      `-v error -protocol_whitelist pipe -i pipe:0 -vn -t ${LIMITE_SEGUNDOS} -ac 1 -ar ${TAXA} -f s16le pipe:1`.split(
        " ",
      ),
      { stdio: ["pipe", "pipe", "ignore"] },
    )
    const partes = []
    p.stdout.on("data", (parte) => partes.push(parte))
    p.stdin.on("error", () => undefined)
    p.on("error", reject)
    p.on("close", (codigo) =>
      codigo === 0
        ? resolve(Buffer.concat(partes))
        : reject(
            Object.assign(new Error("Áudio em formato que não abre"), {
              status: 422,
            }),
          ),
    )
    p.stdin.end(audio)
  })
}

// Um áudio por vez, para não travar o computador.
let fila = Promise.resolve()

const servidor = createServer(async (req, res) => {
  const responde = (status, corpo) => {
    res.writeHead(status, { "Content-Type": "application/json" })
    res.end(JSON.stringify(corpo))
  }
  try {
    const partes = []
    let total = 0
    for await (const parte of req) {
      total += parte.length
      if (total > LIMITE_BYTES) {
        return responde(413, { erro: "Áudio grande demais" })
      }
      partes.push(parte)
    }
    const vez = fila.then(async () => {
      if (res.destroyed) {
        return ""
      }
      const pcm = await paraPcm(Buffer.concat(partes))
      return pcm.length > 0 ? await transcreve(pcm) : ""
    })
    fila = vez.catch(() => undefined)
    responde(200, { text: await vez })
  } catch (erro) {
    console.error(`Transcrição: ${erro.message}`)
    responde(erro.status ?? 500, { erro: erro.message })
  }
})

if (process.argv[2] === "reconhece") {
  reconhece()
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  servidor.listen(Number(process.env.OUVIR_PORTA || 9400), "127.0.0.1")
}
