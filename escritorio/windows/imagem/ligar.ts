// Liga o número do WhatsApp do escritório, pela parceira, ao espaço de trabalho.
// Recebe {email, chave, nome, numero} pela entrada; os outros dados vêm de parceira.env.
// Pode rodar de novo: troca a chave do número que já está ligado.
import { readFileSync } from "node:fs"
import { integrationWhatsappService } from "@chatbotx.io/business"
import { platformCredentialService } from "@chatbotx.io/business/platform-credential"
import { and, db, eq } from "@chatbotx.io/database/client"
import { integrationWhatsappModel } from "@chatbotx.io/database/schema"
import { AuthType } from "@chatbotx.io/sdk"
import { createId } from "@chatbotx.io/utils"

const VERSAO = "v25.0"
const APLICATIVO = "dualhook"

function doAmbiente(nome: string): string {
  const valor = process.env[nome]
  if (!valor) {
    throw new Error(`Falta ${nome} em parceira.env.`)
  }
  return valor
}

type Aviso = { nome: string; texto: string; exemplos: string[] }

/** Manda à Meta, para aprovação, os textos dos avisos que ela ainda não tem. */
async function pedirAprovacaoDosAvisos(wabaId: string, chave: string) {
  const endereco = `http://127.0.0.1:9200/${VERSAO}/${wabaId}/message_templates`
  const headers = {
    Authorization: `Bearer ${chave}`,
    "Content-Type": "application/json",
  }
  const { avisos } = JSON.parse(
    readFileSync("escritorio/escritorio.json", "utf8"),
  ) as { avisos: Aviso[] }
  const lista = await fetch(`${endereco}?fields=name&limit=200`, { headers })
  if (!lista.ok) {
    throw new Error(`A lista de avisos não abriu (${lista.status}).`)
  }
  const { data } = (await lista.json()) as { data: { name: string }[] }
  const prontos = new Set(data.map((modelo) => modelo.name))
  const recusados: string[] = []
  for (const { nome, texto, exemplos } of avisos) {
    if (prontos.has(nome)) {
      continue
    }
    const pedido = await fetch(endereco, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: nome,
        language: "pt_BR",
        category: "UTILITY",
        components: [
          { type: "BODY", text: texto, example: { body_text: [exemplos] } },
        ],
      }),
    })
    if (!pedido.ok) {
      recusados.push(`${nome}: ${(await pedido.text()).slice(0, 300)}`)
    }
  }
  return recusados
}

// O PowerShell do Windows põe esta marca invisível antes do texto que envia.
const BOM = /^\uFEFF/

async function ligar() {
  const { email, chave, nome, numero } = JSON.parse(
    readFileSync(0, "utf8").replace(BOM, ""),
  ) as { email: string; chave: string; nome: string; numero: string }
  const telefone = doAmbiente("PARCEIRA_TELEFONE")
  const wabaId = doAmbiente("PARCEIRA_WABA")
  const clientSecret = doAmbiente("PARCEIRA_ASSINATURA")
  const verifyToken = doAmbiente("PARCEIRA_VERIFICACAO")

  const user = await db.query.userModel.findFirst({ where: { email } })
  const espaco =
    user &&
    (await db.query.workspaceModel.findFirst({ where: { ownerId: user.id } }))
  if (!(user && espaco)) {
    throw new Error("O robô ainda não foi preparado para esta conta.")
  }

  await platformCredentialService.upsertPlatform({
    type: "whatsapp",
    config: {
      clientId: APLICATIVO,
      version: VERSAO,
      configId: "",
      systemUserId: "",
      businessName: "",
      verifyToken,
      clientSecret,
      systemUserToken: "",
    },
  })

  const auth = {
    clientId: APLICATIVO,
    clientSecret,
    verifyToken,
    redirectUrl: "",
    authType: AuthType.oauth2,
    tokens: { accessToken: chave },
    metadata: {
      isManual: true,
      wabaId,
      businessId: "",
      webhookUrl: "",
      phoneNumber: {
        id: telefone,
        verified_name: nome,
        display_phone_number: numero,
      },
    },
  }
  const [ligado] = await db
    .select({ id: integrationWhatsappModel.id })
    .from(integrationWhatsappModel)
    .where(
      and(
        eq(integrationWhatsappModel.workspaceId, espaco.id),
        eq(integrationWhatsappModel.phoneNumberId, telefone),
      ),
    )
  if (ligado) {
    await integrationWhatsappService.updateAuth({
      id: ligado.id,
      workspaceId: espaco.id,
      auth,
    })
    return {
      canal: ligado.id,
      recusados: await pedirAprovacaoDosAvisos(wabaId, chave),
    }
  }
  const { integrationRow } =
    await integrationWhatsappService.connectPhoneNumber({
      actorUserId: user.id,
      ownerId: user.id,
      workspaceId: espaco.id,
      integrationId: createId(),
      phoneNumber: { id: telefone, name: nome, displayPhoneNumber: numero },
      wabaId,
      businessId: "",
      auth,
      isCoexist: true,
      platformType: "CLOUD_API",
    })
  return {
    canal: integrationRow.id,
    recusados: await pedirAprovacaoDosAvisos(wabaId, chave),
  }
}

ligar().then(
  (resposta) => {
    process.stdout.write(`\nLIGADO ${JSON.stringify(resposta)}\n`)
    process.exit(0)
  },
  (erro) => {
    process.stderr.write(`${erro?.stack ?? erro}\n`)
    process.exit(1)
  },
)
