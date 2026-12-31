// Ponte entre o robô e a Dualhook, a parceira da Meta que mantém o número também no celular.
// Saída: o robô chama esta ponte como se fosse a Meta, e ela repassa à Dualhook.
// Entrada: a Meta entrega as mensagens aqui; a ponte confere e entrega ao robô.
import { createHmac, timingSafeEqual } from "node:crypto"
import { createServer } from "node:http"
import { pathToFileURL } from "node:url"

const VERSAO_DA_PARCEIRA = "v25.0"
const LIMITE_ENTRADA = 4 * 1024 * 1024
const LIMITE_SAIDA = 110 * 1024 * 1024
const ESPERA_MS = 60_000
const VERSAO_NO_CAMINHO = /^\/v\d+\.\d+(?=\/)/
const TIPOS_DE_ARQUIVO = ["image", "video", "audio", "document", "sticker"]
const CAMPOS_DO_NUMERO =
  "id,verified_name,display_phone_number,quality_rating,code_verification_status,name_status,platform_type,is_on_biz_app"

const responde = (res, status, corpo) => {
  const texto = typeof corpo === "string"
  res.writeHead(status, {
    "Content-Type": texto ? "text/plain" : "application/json",
  })
  res.end(texto ? corpo : JSON.stringify(corpo))
}

const erroDaMeta = (res, status, message) =>
  responde(res, status, { error: { message, type: "PonteException", code: 2 } })

async function leCorpo(req, limite) {
  const partes = []
  let total = 0
  for await (const parte of req) {
    total += parte.length
    if (total > limite) {
      throw Object.assign(new Error("Corpo grande demais"), { status: 413 })
    }
    partes.push(parte)
  }
  return Buffer.concat(partes)
}

const iguais = (a, b) => {
  const [x, y] = [a, b].map((v) =>
    createHmac("sha256", "ponte")
      .update(v ?? "")
      .digest(),
  )
  return timingSafeEqual(x, y)
}

/** Só passa o que for desta conta e deste número. */
export function entregaValida(corpo, { waba, telefone }) {
  if (
    corpo?.object !== "whatsapp_business_account" ||
    !Array.isArray(corpo.entry) ||
    corpo.entry.length === 0
  ) {
    return false
  }
  return corpo.entry.every(
    (entrada) =>
      entrada?.id === waba &&
      Array.isArray(entrada.changes) &&
      entrada.changes.every((mudanca) => {
        const numero = mudanca?.value?.metadata?.phone_number_id
        return numero === undefined
          ? mudanca?.field !== "messages"
          : numero === telefone
      }),
  )
}

/** Acha, em qualquer nível, os arquivos que só abrem neste computador. */
function arquivosLocais(valor, armazenamento, achados = []) {
  if (typeof valor !== "object" || valor === null) {
    return achados
  }
  for (const [chave, filho] of Object.entries(valor)) {
    if (
      TIPOS_DE_ARQUIVO.includes(chave) &&
      typeof filho?.link === "string" &&
      filho.link.startsWith(`${armazenamento}/`)
    ) {
      achados.push({ tipo: chave, arquivo: filho })
    } else {
      arquivosLocais(filho, armazenamento, achados)
    }
  }
  return achados
}

export function criaPonte(config) {
  const { api, robo, armazenamento, waba, telefone, segredo } = config
  const base = `${api}/${VERSAO_DA_PARCEIRA}`

  const chama = (caminho, opcoes) =>
    fetch(`${base}${caminho}`, {
      ...opcoes,
      redirect: "error",
      signal: AbortSignal.timeout(ESPERA_MS),
    })

  // A Meta não alcança os arquivos deste computador: eles sobem antes, e a mensagem leva o número do arquivo.
  async function sobeArquivos(mensagem, autorizacao) {
    for (const { tipo, arquivo } of arquivosLocais(mensagem, armazenamento)) {
      const origem = await fetch(arquivo.link, {
        redirect: "error",
        signal: AbortSignal.timeout(ESPERA_MS),
      })
      if (!origem.ok) {
        throw new Error(`O arquivo não abriu (${origem.status})`)
      }
      const mime = (
        origem.headers.get("content-type") ?? "application/octet-stream"
      ).split(";")[0]
      const formulario = new FormData()
      formulario.set("messaging_product", "whatsapp")
      formulario.set("type", mime)
      formulario.set(
        "file",
        new Blob([await origem.arrayBuffer()], { type: mime }),
        arquivo.filename ?? tipo,
      )
      const envio = await chama(`/${telefone}/media`, {
        method: "POST",
        headers: { Authorization: autorizacao },
        body: formulario,
      })
      const resposta = await envio.json().catch(() => ({}))
      if (!(envio.ok && resposta.id)) {
        throw Object.assign(new Error("A parceira recusou o arquivo"), {
          status: envio.status,
          resposta,
        })
      }
      arquivo.link = undefined
      arquivo.id = resposta.id
    }
  }

  // Perguntas que a Dualhook não atende e que a ponte responde por ela.
  async function respondePelaParceira(req, res, caminho, autorizacao) {
    if (caminho === `/${waba}/phone_numbers`) {
      const numero = await chama(`/${telefone}?fields=${CAMPOS_DO_NUMERO}`, {
        headers: { Authorization: autorizacao },
      })
      const corpo = await numero.json().catch(() => ({}))
      responde(res, numero.status, numero.ok ? { data: [corpo] } : corpo)
      return true
    }
    if (
      caminho === `/${waba}/subscribed_apps` ||
      caminho === `/${telefone}/register`
    ) {
      responde(
        res,
        200,
        req.method === "GET" ? { data: [] } : { success: true },
      )
      return true
    }
    return false
  }

  const saida = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://ponte")
      const caminho = url.pathname.replace(VERSAO_NO_CAMINHO, "")
      const autorizacao = req.headers.authorization ?? ""
      if (await respondePelaParceira(req, res, caminho, autorizacao)) {
        return
      }
      let corpo =
        req.method === "GET" || req.method === "HEAD"
          ? undefined
          : await leCorpo(req, LIMITE_SAIDA)
      if (req.method === "POST" && caminho === `/${telefone}/messages`) {
        const mensagem = JSON.parse(corpo.toString("utf8"))
        await sobeArquivos(mensagem, autorizacao)
        corpo = JSON.stringify(mensagem)
      }
      const headers = { Authorization: autorizacao }
      if (req.headers["content-type"]) {
        headers["Content-Type"] = req.headers["content-type"]
      }
      let resposta = await chama(`${caminho}${url.search}`, {
        method: req.method,
        headers,
        body: corpo,
      })
      // A parceira só aceita alguns campos do número; com a lista recusada, vale a dela.
      if (
        resposta.status === 400 &&
        req.method === "GET" &&
        caminho === `/${telefone}` &&
        url.searchParams.has("fields")
      ) {
        resposta = await chama(caminho, { headers })
      }
      res.writeHead(resposta.status, {
        "Content-Type":
          resposta.headers.get("content-type") ?? "application/json",
      })
      res.end(Buffer.from(await resposta.arrayBuffer()))
    } catch (erro) {
      console.error(`Ponte, envio: ${erro.message}`)
      if (erro.resposta?.error) {
        responde(res, erro.status, erro.resposta)
      } else {
        erroDaMeta(res, erro.status ?? 502, erro.message)
      }
    }
  })

  const entrada = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://ponte")
      if (!iguais(url.pathname, `/whatsapp/${segredo}`)) {
        return responde(res, 404, "")
      }
      if (req.method === "GET") {
        const certo =
          url.searchParams.get("hub.mode") === "subscribe" &&
          iguais(url.searchParams.get("hub.verify_token"), config.verificacao)
        return certo
          ? responde(res, 200, url.searchParams.get("hub.challenge") ?? "")
          : responde(res, 403, "")
      }
      if (req.method !== "POST") {
        return responde(res, 405, "")
      }
      const corpo = await leCorpo(req, LIMITE_ENTRADA)
      let lido
      try {
        lido = JSON.parse(corpo.toString("utf8"))
      } catch {
        return responde(res, 400, "")
      }
      if (!entregaValida(lido, config)) {
        console.warn("Ponte, entrega recusada: outra conta ou outro número")
        return responde(res, 403, "")
      }
      // A assinatura original é da Dualhook e não dá para conferir; o robô confere esta.
      const assinatura = createHmac("sha256", config.segredoDoApp)
        .update(corpo)
        .digest("hex")
      const resposta = await fetch(`${robo}/integrations/whatsapp/webhook`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Hub-Signature-256": `sha256=${assinatura}`,
        },
        body: corpo,
        signal: AbortSignal.timeout(ESPERA_MS),
      })
      // Se o robô falhou, a Meta precisa saber para mandar de novo.
      responde(res, resposta.ok ? 200 : 503, "")
    } catch (erro) {
      console.error(`Ponte, entrada: ${erro.message}`)
      responde(res, erro.status ?? 503, "")
    }
  })
  return { saida, entrada }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const e = process.env
  const { saida, entrada } = criaPonte({
    api: e.PARCEIRA_API || "https://api.dualhook.com",
    robo: "http://127.0.0.1:3123",
    armazenamento: e.S3_ENDPOINT,
    waba: e.PARCEIRA_WABA,
    telefone: e.PARCEIRA_TELEFONE,
    segredo: e.PARCEIRA_SEGREDO,
    verificacao: e.PARCEIRA_VERIFICACAO,
    segredoDoApp: e.PARCEIRA_ASSINATURA,
  })
  saida.listen(9200, "127.0.0.1")
  entrada.listen(9300, "0.0.0.0")
}
