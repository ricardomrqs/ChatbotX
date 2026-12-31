// node --test escritorio/windows/imagem/ponte.test.mjs
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { createServer } from "node:http"
import { after, before, beforeEach, test } from "node:test"
import { criaPonte } from "./ponte.mjs"

const PDF = Buffer.from("%PDF-1.4 teste")
const chamadas = { parceira: [], robo: [] }
let robo200 = true
const servidores = []
const sobe = async (servidor) => {
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok))
  servidores.push(servidor)
  return `http://127.0.0.1:${servidor.address().port}`
}
const grava = (lista, trata) =>
  createServer(async (req, res) => {
    const partes = []
    for await (const p of req) {
      partes.push(p)
    }
    const c = {
      metodo: req.method,
      url: req.url,
      headers: req.headers,
      corpo: Buffer.concat(partes),
    }
    lista?.push(c)
    trata(c, res)
  })
const json = (res, status, corpo) => {
  res.writeHead(status, { "Content-Type": "application/json" })
  res.end(JSON.stringify(corpo))
}

let saida
let entrada
let arquivos
before(async () => {
  arquivos = await sobe(
    grava(null, (c, res) => {
      res.writeHead(c.url === "/ok.pdf" ? 200 : 404, {
        "Content-Type": "application/pdf",
      })
      res.end(PDF)
    }),
  )
  const api = await sobe(
    grava(chamadas.parceira, (c, res) => {
      if (c.url.endsWith("/media")) {
        return json(res, 200, { id: "M1" })
      }
      if (c.url.includes("webhook_configuration")) {
        return json(res, 400, { error: { message: "campo", code: 100 } })
      }
      if (c.url.endsWith("/recusa")) {
        return json(res, 401, { error: { message: "chave", code: 190 } })
      }
      return json(res, 200, { id: "222", messages: [{ id: "wamid.1" }] })
    }),
  )
  const robo = await sobe(
    grava(chamadas.robo, (_c, res) => json(res, robo200 ? 200 : 500, {})),
  )
  const ponte = criaPonte({
    api,
    robo,
    armazenamento: arquivos,
    waba: "111",
    telefone: "222",
    segredo: "caminho",
    verificacao: "verifica",
    segredoDoApp: "assina",
  })
  saida = await sobe(ponte.saida)
  entrada = await sobe(ponte.entrada)
})
after(() => {
  for (const s of servidores) {
    s.closeAllConnections()
    s.close()
  }
})
beforeEach(() => {
  chamadas.parceira.length = 0
  chamadas.robo.length = 0
  robo200 = true
})

const envia = (corpo) =>
  fetch(`${saida}/v23.0/222/messages`, {
    method: "POST",
    headers: { Authorization: "Bearer k", "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  })
const entrega = (waba, telefone, caminho = "caminho", field = "messages") =>
  fetch(`${entrada}/whatsapp/${caminho}`, {
    method: "POST",
    body: JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          id: waba,
          changes: [
            { field, value: { metadata: { phone_number_id: telefone } } },
          ],
        },
      ],
    }),
  })

test("texto passa com a chave e na versão da parceira", async () => {
  const r = await envia({ type: "text", text: { body: "Olá, ação" } })
  assert.equal((await r.json()).messages[0].id, "wamid.1")
  const [c] = chamadas.parceira
  assert.equal(c.url, "/v25.0/222/messages")
  assert.equal(c.headers.authorization, "Bearer k")
  assert.equal(JSON.parse(c.corpo).text.body, "Olá, ação")
})

test("documento do computador sobe antes e vai pelo número", async () => {
  await envia({
    type: "document",
    document: { link: `${arquivos}/ok.pdf`, filename: "Procuração.pdf" },
  })
  const [media, mensagem] = chamadas.parceira
  assert.equal(media.url, "/v25.0/222/media")
  assert.ok(media.corpo.includes(PDF))
  assert.deepEqual(JSON.parse(mensagem.corpo).document, {
    filename: "Procuração.pdf",
    id: "M1",
  })
})

test("arquivo dentro de um modelo também sobe; link de fora fica como está", async () => {
  const fora = "https://exemplo.com/a.png"
  await envia({
    template: {
      components: [
        { parameters: [{ document: { link: `${arquivos}/ok.pdf` } }] },
      ],
    },
    image: { link: fora },
  })
  const corpo = JSON.parse(chamadas.parceira.at(-1).corpo)
  assert.equal(corpo.template.components[0].parameters[0].document.id, "M1")
  assert.equal(corpo.image.link, fora)
})

test("arquivo que não abre não vira mensagem", async () => {
  const r = await envia({ document: { link: `${arquivos}/nao.pdf` } })
  assert.equal(r.status, 502)
  assert.equal(chamadas.parceira.length, 0)
})

test("responde o que a parceira não atende e repassa os erros dela", async () => {
  const lista = await (await fetch(`${saida}/v23.0/111/phone_numbers`)).json()
  assert.equal(lista.data[0].id, "222")
  const assina = await fetch(`${saida}/v23.0/111/subscribed_apps`, {
    method: "POST",
  })
  assert.deepEqual(await assina.json(), { success: true })
  const numero = await fetch(
    `${saida}/v23.0/222?fields=id,webhook_configuration`,
  )
  assert.equal(numero.status, 200)
  const recusa = await fetch(`${saida}/v23.0/222/recusa`)
  assert.equal(recusa.status, 401)
  assert.equal((await recusa.json()).error.code, 190)
})

test("mensagem recebida chega ao robô com assinatura", async () => {
  assert.equal((await entrega("111", "222")).status, 200)
  const [c] = chamadas.robo
  assert.equal(c.url, "/integrations/whatsapp/webhook")
  assert.equal(
    c.headers["x-hub-signature-256"],
    `sha256=${createHmac("sha256", "assina").update(c.corpo).digest("hex")}`,
  )
})

test("recusa caminho, conta e número errados, e corpo sem número", async () => {
  assert.equal((await entrega("111", "222", "outro")).status, 404)
  assert.equal((await entrega("999", "222")).status, 403)
  assert.equal((await entrega("111", "999")).status, 403)
  assert.equal((await entrega("111", undefined)).status, 403)
  assert.equal(chamadas.robo.length, 0)
})

test("falha do robô volta como erro, para a Meta mandar de novo", async () => {
  robo200 = false
  assert.equal((await entrega("111", "222")).status, 503)
})

test("verificação do endereço só com a senha certa", async () => {
  const pede = (senha) =>
    fetch(
      `${entrada}/whatsapp/caminho?hub.mode=subscribe&hub.verify_token=${senha}&hub.challenge=77`,
    )
  assert.equal(await (await pede("verifica")).text(), "77")
  assert.equal((await pede("errada")).status, 403)
})
