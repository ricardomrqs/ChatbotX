// Primeira configuração: cria a conta do dono, o espaço de trabalho e a chave da API.
// Recebe {email, senha, nome} pela entrada e responde {espaco, token} em uma linha.
// Com {dono}, cria só o acesso de mais uma pessoa da equipe daquele dono.
// Pode rodar de novo: o que já existe é mantido, e uma senha nova substitui a anterior.
import { readFileSync } from "node:fs"
import {
  workspaceApiTokenService,
  workspaceMemberService,
  workspaceService,
} from "@chatbotx.io/business"
import { platformAdminService } from "@chatbotx.io/business/platform-admin"
import { generateWorkspaceToken } from "@chatbotx.io/business/workspace-api-token/credentials"
import { FULL_WORKSPACE_MEMBER_PERMISSIONS } from "@chatbotx.io/business/workspace-member/permissions"
import { and, db, eq } from "@chatbotx.io/database/client"
import { workspaceMemberRoles } from "@chatbotx.io/database/partials"
import { accountModel, userModel } from "@chatbotx.io/database/schema"
import { hashPassword } from "better-auth/crypto"

const NOME_DA_CHAVE = "Escritório"
// As mesmas preferências de quem entra por convite.
const DEFAULT_MEMBER_NOTIFICATION_TYPES = {
  notifyAdmin: true,
  newMessageToHuman: true,
  newOrder: true,
  postFailed: true,
  postNeedsReview: true,
  publishConnection: true,
}
const DEFAULT_MEMBER_NOTIFICATION_CHANNELS = {
  messenger: true,
  email: true,
  telegram: true,
  browser: true,
}

/** Cria o acesso de mais uma pessoa da equipe, no espaço do dono. */
async function adicionarPessoa(dono: string, userId: string) {
  const chefe = await db.query.userModel.findFirst({ where: { email: dono } })
  const espaco =
    chefe &&
    (await db.query.workspaceModel.findFirst({ where: { ownerId: chefe.id } }))
  if (!espaco) {
    throw new Error("O robô ainda não foi preparado.")
  }
  const membro = await db.query.workspaceMemberModel.findFirst({
    where: { userId, workspaceId: espaco.id },
  })
  if (!membro) {
    await workspaceMemberService.create({
      data: {
        userId,
        workspaceId: espaco.id,
        role: workspaceMemberRoles.enum.agent,
        // A edição livre do ChatbotX dá a todos as mesmas permissões.
        permissions: FULL_WORKSPACE_MEMBER_PERMISSIONS,
        notificationTypes: DEFAULT_MEMBER_NOTIFICATION_TYPES,
        notificationChannels: DEFAULT_MEMBER_NOTIFICATION_CHANNELS,
      },
    })
  }
  return { espaco: espaco.id }
}

// O PowerShell do Windows põe esta marca invisível antes do texto que envia.
const BOM = /^\uFEFF/

async function preparar() {
  const { email, senha, nome, dono } = JSON.parse(
    readFileSync(0, "utf8").replace(BOM, ""),
  ) as {
    email: string
    senha?: string
    nome: string
    dono?: string
  }
  let user = await db.query.userModel.findFirst({ where: { email } })
  if (!user) {
    if (!senha) {
      throw new Error("Falta a senha da conta nova.")
    }
    ;[user] = await db
      .insert(userModel)
      .values({ email, name: nome, emailVerified: true })
      .returning()
    await db.insert(accountModel).values({
      accountId: user.id,
      providerId: "credential",
      userId: user.id,
      password: await hashPassword(senha),
    })
  } else if (senha) {
    await db
      .update(accountModel)
      .set({ password: await hashPassword(senha) })
      .where(
        and(
          eq(accountModel.userId, user.id),
          eq(accountModel.providerId, "credential"),
        ),
      )
  }
  if (process.env.SO_SENHA) {
    return { senha: "trocada" }
  }
  if (dono) {
    return await adicionarPessoa(dono, user.id)
  }
  await platformAdminService.provisionBootstrapAdmin({ email })

  const espaco =
    (await db.query.workspaceModel.findFirst({
      where: { ownerId: user.id },
    })) ??
    (await workspaceService.create({
      data: { name: nome, ownerId: user.id, timezone: "America/Sao_Paulo" },
      createdBy: user.id,
    }))

  // A chave só aparece quando é criada; ao preparar de novo, a antiga sai.
  for (const antiga of await workspaceApiTokenService.listTokens({
    workspaceId: espaco.id,
  })) {
    if (antiga.name === NOME_DA_CHAVE) {
      await workspaceApiTokenService.deleteToken({
        id: antiga.id,
        workspaceId: espaco.id,
      })
    }
  }
  const { token, tokenHash, tokenPrefix } = await generateWorkspaceToken()
  await workspaceApiTokenService.createToken({
    workspaceId: espaco.id,
    name: NOME_DA_CHAVE,
    permission: "full",
    tokenHash,
    tokenPrefix,
    scopes: null,
  })
  return { espaco: espaco.id, token }
}

preparar().then(
  (resposta) => {
    process.stdout.write(`\nPREPARADO ${JSON.stringify(resposta)}\n`)
    process.exit(0)
  },
  (erro) => {
    process.stderr.write(`${erro?.stack ?? erro}\n`)
    process.exit(1)
  },
)
