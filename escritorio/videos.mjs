// Põe os vídeos curtos do escritório no robô: ajusta cada um para o WhatsApp e guarda na
// biblioteca de mídia. Depois, `montar.mjs` coloca nos fluxos o vídeo mais novo de cada lugar.
//
//   CHATBOTX_URL=... CHATBOTX_TOKEN=... node videos.mjs PASTA
//
// Na PASTA, o nome de cada arquivo é o lugar dele em escritorio.json ("videos"): boasVindas.mov.
import { execFile } from "node:child_process"
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, parse } from "node:path"
import { promisify } from "node:util"

const roda = promisify(execFile)
const URL_BASE = (process.env.CHATBOTX_URL || "http://localhost:3123").replace(
  /\/$/,
  "",
)
const TOKEN = process.env.CHATBOTX_TOKEN
const pasta = process.argv[2]
if (!(TOKEN && pasta)) {
  throw new Error("Uso: CHATBOTX_TOKEN=... node videos.mjs PASTA")
}
const { videos } = JSON.parse(
  await readFile(new URL("./escritorio.json", import.meta.url), "utf8"),
)

// O WhatsApp aceita até 16 MB; a folga cobre o que o MP4 acrescenta.
const LIMITE_BYTES = 16_000_000
const ALVO_BITS = 14_000_000 * 8
const AUDIO_BITS = 96_000
const MAXIMO_BITS = 1_800_000
const MAXIMO_SEGUNDOS = 180
const ESPERA_MS = 10 * 60_000
const DURACAO = /Duration: (\d+):(\d+):([\d.]+)/
const TEM_VIDEO = /Stream #.*Video:/
const HDR = /smpte2084|arib-std-b67/

async function api(method, path, body) {
  const r = await fetch(`${URL_BASE}/api/v1${path}`, {
    method,
    headers: {
      authorization: `Bearer ${TOKEN}`,
      "content-type": "application/json",
    },
    body: body && JSON.stringify(body),
  })
  const texto = await r.text()
  if (!r.ok) {
    throw new Error(`${method} ${path}: ${r.status} ${texto.slice(0, 500)}`)
  }
  return JSON.parse(texto)
}

// Só arquivos deste computador: um vídeo não pode mandar o ffmpeg buscar nada na internet.
const LOCAL = ["-nostdin", "-hide_banner", "-protocol_whitelist", "file,pipe"]

async function examina(arquivo) {
  // Sem arquivo de saída, o ffmpeg descreve a entrada e termina com erro: é o esperado.
  const { stderr } = await roda("ffmpeg", [...LOCAL, "-i", arquivo]).catch(
    (erro) => erro,
  )
  const tempo = DURACAO.exec(stderr)
  if (!(tempo && TEM_VIDEO.test(stderr))) {
    throw new Error("este arquivo não é um vídeo que eu consiga abrir")
  }
  return {
    segundos: tempo.slice(1).reduce((soma, n) => soma * 60 + Number(n), 0),
    // Vídeo HDR (comum em iPhone) fica lavado se não for convertido.
    hdr: HDR.test(stderr),
  }
}

async function ajusta(arquivo, saida) {
  const { segundos, hdr } = await examina(arquivo)
  if (segundos > MAXIMO_SEGUNDOS) {
    throw new Error("o vídeo passa de 3 minutos; grave um mais curto")
  }
  const bits = Math.floor(
    Math.min(MAXIMO_BITS, ALVO_BITS / Math.max(segundos, 1) - AUDIO_BITS),
  )
  const filtros = [
    "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)'",
    "crop=trunc(iw/2)*2:trunc(ih/2)*2",
    ...(hdr
      ? [
          "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv",
        ]
      : []),
    "fps=30",
    "format=yuv420p",
  ]
  await roda(
    "ffmpeg",
    [
      "-y",
      ...LOCAL,
      ...["-i", arquivo, "-map", "0:v:0", "-map", "0:a:0?"],
      ...["-vf", filtros.join(","), "-c:v", "libx264", "-preset", "veryfast"],
      ...["-profile:v", "high", "-crf", "23", "-g", "60"],
      ...["-maxrate", String(bits), "-bufsize", String(bits * 2)],
      ...["-c:a", "aac", "-b:a", String(AUDIO_BITS), "-ar", "48000"],
      ...["-ac", "2", "-map_metadata", "-1", "-movflags", "+faststart"],
      ...["-threads", "2", saida],
    ],
    { maxBuffer: 50_000_000 },
  )
  const bytes = await readFile(saida)
  if (bytes.length > LIMITE_BYTES) {
    throw new Error("o vídeo ficou grande demais para o WhatsApp")
  }
  return bytes
}

async function guarda(lugar, bytes) {
  const name = `robo-${lugar}.mp4`
  const mimeType = "video/mp4"
  const size = bytes.length
  const { path, uploadUrl } = await api(
    "POST",
    "/media-library/files/upload-url",
    { fileName: name, mimeType, size },
  )
  const envio = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "content-type": mimeType },
    body: bytes,
  })
  if (!envio.ok) {
    throw new Error(`não consegui guardar o vídeo (${envio.status})`)
  }
  let arquivo = await api("POST", "/media-library/files", {
    name,
    path,
    mimeType,
    size,
  })
  // A biblioteca confere o vídeo antes de liberar e pode trocar o endereço dele.
  const fim = Date.now() + ESPERA_MS
  while (arquivo.status === "processing" && Date.now() < fim) {
    await new Promise((segue) => setTimeout(segue, 2000))
    arquivo = await api("GET", `/media-library/files/${arquivo.id}`)
  }
  if (arquivo.status !== "ready") {
    throw new Error("a biblioteca não conseguiu preparar o vídeo")
  }
}

const temporaria = await mkdtemp(join(tmpdir(), "videos-"))
let falhas = 0
for (const nome of (await readdir(pasta)).sort()) {
  const video = videos[parse(nome).name]
  if (!video) {
    continue
  }
  try {
    const lugar = parse(nome).name
    const bytes = await ajusta(
      join(pasta, nome),
      join(temporaria, `${lugar}.mp4`),
    )
    await guarda(lugar, bytes)
    console.log(
      `VIDEO ${video.nome}: pronto (${(bytes.length / 1e6).toFixed(1)} MB)`,
    )
  } catch (erro) {
    falhas += 1
    console.log(
      `VIDEO ${video.nome}: não entrou, ${erro.stderr ? "não consegui converter o arquivo" : erro.message}`,
    )
  }
}
await rm(temporaria, { recursive: true, force: true })
console.log(`VIDEOS_FALHAS ${falhas}`)
