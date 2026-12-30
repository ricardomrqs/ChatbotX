// Monta no ChatbotX tudo o que é próprio do escritório: horário, dados do cliente,
// etiquetas, quadro de acompanhamento, respostas prontas e os fluxos do WhatsApp.
// Pode rodar de novo: o que já existe é reaproveitado e os fluxos são republicados.
//
//   CHATBOTX_URL=https://... CHATBOTX_TOKEN=cbx_ws_... node montar.mjs
import { readFileSync } from "node:fs"

const URL_BASE = (process.env.CHATBOTX_URL || "http://localhost:3123").replace(
  /\/$/,
  "",
)
const TOKEN = process.env.CHATBOTX_TOKEN
if (!TOKEN) {
  throw new Error(
    "Defina CHATBOTX_TOKEN (Configurações > Integrações > Token do espaço de trabalho).",
  )
}
const e = JSON.parse(
  readFileSync(new URL("./escritorio.json", import.meta.url), "utf8"),
)

async function api(method, path, body) {
  const r = await fetch(`${URL_BASE}/api/v1${path}`, {
    method,
    headers: {
      authorization: `Bearer ${TOKEN}`,
      "content-type": "application/json",
    },
    body: body && JSON.stringify(body),
  })
  const text = await r.text()
  if (!r.ok) {
    throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 1500)}`)
  }
  return text ? JSON.parse(text) : null
}
const list = async (path) => {
  const r = await api(
    "GET",
    `${path}${path.includes("?") ? "&" : "?"}perPage=50`,
  )
  return Array.isArray(r) ? r : (r.data ?? r.items)
}
const ensure = async (path, key, value, body) =>
  (await list(path)).find((x) => x[key] === value) ??
  (await api("POST", path, { [key]: value, ...body }))

// ---------- cadastros ----------
const minutes = (t) => t.split(":").reduce((h, m) => Number(h) * 60 + Number(m))
const intervals = e.horario.dias.flatMap((weekday) =>
  e.horario.periodos.map(([a, b]) => ({
    weekday,
    startMinute: minutes(a),
    endMinute: minutes(b),
  })),
)
const horario = await ensure("/working-hours", "name", "Atendimento", {
  intervals,
})
await api("PATCH", `/working-hours/${horario.id}`, { intervals })

const campo = {}
for (const [name, type] of [
  ["Nome completo", "shortText"],
  ["Assunto", "shortText"],
  ["Prazo ou audiência", "shortText"],
  ["Resumo do caso", "longText"],
  ["Forma de atendimento", "shortText"],
]) {
  campo[name] = (await ensure("/custom-fields", "name", name, { type })).id
}
for (const [name, color] of [
  ["Urgente", "#dc2626"],
  ["Cliente", "#15803d"],
  ["Primeiro contato", "#1d4ed8"],
  ...e.areas.map((a) => [a.etiqueta, "#6b7280"]),
]) {
  await ensure("/tags", "name", name, { color })
}
for (const r of e.respostasProntas) {
  const old = (await list("/saved-replies")).find(
    (x) => x.shortcut === r.atalho,
  )
  if (!old) {
    await api("POST", "/saved-replies", { shortcut: r.atalho, text: r.texto })
  }
}

let quadro = await ensure("/pipelines", "name", "Novos casos", {
  type: "opportunity",
})
quadro = await api("GET", `/pipelines/${quadro.id}`)
const etapas = quadro.stages
for (const [i, name] of e.etapas.entries()) {
  if (etapas.some((s) => s.name === name)) {
    continue
  }
  const livre = etapas.find((s) => !e.etapas.includes(s.name))
  if (livre) {
    await api("PATCH", `/pipelines/${quadro.id}/stages/${livre.id}`, { name })
    livre.name = name
  } else {
    etapas.push(
      await api("POST", `/pipelines/${quadro.id}/stages`, {
        name,
        position: i,
      }),
    )
  }
}
const primeiraEtapa = etapas.find((s) => s.name === e.etapas[0]).id

// ---------- peças dos fluxos ----------
let seq = BigInt(Date.now()) * 1000n
const SET = "O01" // operação "definir valor" do ChatbotX
const novoId = () => {
  seq += 1n
  return String(seq)
}

function criarFluxo() {
  const ids = new Map()
  const nodes = []
  const edges = []
  const id = (k) => ids.get(k) ?? ids.set(k, novoId()).get(k)
  const liga = (de, handle, para) =>
    edges.push({
      id: novoId(),
      source: id(de),
      sourceHandle: handle,
      target: id(para),
      targetHandle: id(para),
    })
  const node = (k, type, name, x, y, details) =>
    nodes.push({
      id: id(k),
      type,
      position: { x, y },
      measured: { width: 288, height: 100 },
      data: { name, isStartNode: nodes.length === 0, details },
    })
  const passo = (stepType, props) => ({ id: novoId(), stepType, ...props })
  const canal = () => passo("chooseChannel", { channel: "omnichannel" })
  const irPara = (k) => passo("startAnotherNode", { nodeId: id(k) })
  const texto = (text) => passo("sendText", { text, buttons: [] })

  return {
    nodes,
    edges,
    passo,
    texto,
    etiqueta: (...tags) => passo("addContactTag", { tags }),
    guarda: (nome, value) =>
      passo("setCustomField", {
        inputFieldId: campo[nome],
        operation: SET,
        value,
      }),
    mensagem(k, name, x, y, text, proximo) {
      node(k, "sendMessage", name, x, y, {
        beforeStep: canal(),
        steps: [texto(text)],
        quickReplies: [],
      })
      if (proximo) {
        liga(k, id(k), proximo)
      }
    },
    // Quem escreve em vez de tocar recebe as opções mais uma vez; se escrever de novo, vai para a equipe.
    menu(k, name, x, y, text, opcoes, desiste) {
      const quickReplies = opcoes.map(([label, para, steps = []]) => {
        const b = {
          id: novoId(),
          label,
          buttonType: "startAnotherNode",
          beforeStep: irPara(para),
          steps,
        }
        liga(k, b.id, para)
        return b
      })
      const retry = {
        id: novoId(),
        enabled: true,
        message: e.textos.repete,
        maxRetries: 1,
        target: { buttonType: "startAnotherNode", beforeStep: irPara(desiste) },
      }
      liga(k, retry.id, desiste)
      node(k, "sendMessage", name, x, y, {
        beforeStep: canal(),
        steps: [texto(text)],
        quickReplies,
        quickReplySettings: {
          followUp: {
            id: novoId(),
            enabled: false,
            duration: 1,
            unit: "days",
            target: null,
          },
          retry,
        },
      })
    },
    pergunta(
      k,
      name,
      x,
      y,
      message,
      nomeCampo,
      retryMessage,
      proximo,
      replyFormat = "RF02",
    ) {
      const ok = { id: novoId(), stateType: "success" }
      const pula = { id: novoId(), stateType: "skip" }
      node(k, "sendMessage", name, x, y, {
        beforeStep: canal(),
        steps: [
          passo("getUserData", {
            message,
            replyFormat,
            outputFieldId: campo[nomeCampo],
            retryMessage,
            skipButtonLabel: "",
            showHint: false,
            autoSkip: true,
            autoSkipTimeUnit: "hours",
            autoSkipTimeValue: 12,
            autoSkipFailAttempts: 3,
            states: [ok, pula],
          }),
        ],
        quickReplies: [],
      })
      liga(k, ok.id, proximo)
      liga(k, pula.id, proximo)
    },
    acao(k, name, x, y, steps, proximo) {
      node(k, "performAction", name, x, y, { steps })
      if (proximo) {
        liga(k, id(k), proximo)
      }
    },
    noHorario(k, x, y, sim, nao) {
      const caso = novoId()
      const senao = novoId()
      node(k, "condition", "Está no horário?", x, y, {
        steps: [
          passo("condition", {
            cases: [
              {
                id: caso,
                operator: "and",
                conditions: [
                  {
                    field: "isWithinWorkingHours",
                    operator: "in",
                    value: [horario.id],
                  },
                ],
              },
            ],
            otherwiseId: senao,
          }),
        ],
      })
      liga(k, caso, sim)
      liga(k, senao, nao)
    },
    quadro: (title, description) =>
      passo("pipeline", {
        pipelineId: quadro.id,
        action: "addToPipeline",
        title,
        description,
        assigneeMemberIds: [],
        assigneeInboxTeamIds: [],
        status: "open",
        stageId: primeiraEtapa,
        dueDate: { mode: "none" },
        fieldValues: [],
        states: ["success", "error", "skip"].map((stateType) => ({
          id: novoId(),
          stateType,
        })),
      }),
  }
}

async function publicar(name, f) {
  const flow = await ensure("/flows", "name", name, { folderId: null })
  await api("PUT", `/flows/${flow.id}/draft`, {
    nodes: f.nodes,
    edges: f.edges,
  })
  await api("POST", `/flows/${flow.id}/publish`, {
    nodes: f.nodes,
    edges: f.edges,
  })
  await api("PATCH", `/flows/${flow.id}`, { active: true, enableInInbox: true })
  return flow.id
}

const resumo = [
  "Nome: {{Nome completo}}",
  "Assunto: {{Assunto}}",
  "Prazo ou audiência: {{Prazo ou audiência}}",
  "Atendimento: {{Forma de atendimento}}",
  "Resumo: {{Resumo do caso}}",
].join("\n")
const pausa = (f) =>
  f.passo("disableBot", {
    botPauseDuration: { unit: "days", amount: e.diasDePausaDoRobo },
  })

// Final comum: avisa o cliente conforme o horário e deixa a conversa com a equipe.
function encerrar(f, x, y) {
  f.noHorario("horas", x, y, "aberto", "fechado")
  f.mensagem(
    "aberto",
    "Aviso no horário",
    x + 360,
    y - 120,
    e.textos.aberto,
    "equipe",
  )
  f.mensagem(
    "fechado",
    "Aviso fora do horário",
    x + 360,
    y + 120,
    e.textos.fechado,
    "equipe",
  )
  f.acao("equipe", "Passar para a equipe", x + 720, y, [
    f.passo("markConversationAsUnread", {}),
    pausa(f),
  ])
}

// ---------- fluxo 1: triagem ----------
const t = criarFluxo()
t.menu(
  "inicio",
  "Boas-vindas",
  0,
  300,
  e.textos.boasVindas,
  [
    ["Primeiro contato", "nome", [t.etiqueta("Primeiro contato")]],
    ["Já sou cliente", "nomeCliente", [t.etiqueta("Cliente")]],
    ["Horário e endereço", "endereco"],
  ],
  "horas",
)
t.mensagem("endereco", "Horário e endereço", 360, 700, e.textos.endereco)

t.pergunta(
  "nome",
  "Nome",
  360,
  200,
  "Para começar, qual é o seu nome completo?",
  "Nome completo",
  "Pode escrever o seu nome, por favor?",
  "area",
)
t.menu(
  "area",
  "Assunto",
  720,
  200,
  "O seu caso tem a ver com o quê?",
  e.areas.map((a) => [
    a.opcao,
    "prazo",
    [t.guarda("Assunto", a.etiqueta), t.etiqueta(a.etiqueta)],
  ]),
  "ficha",
)
t.menu(
  "prazo",
  "Prazo",
  1080,
  200,
  "Você recebeu alguma intimação, ou tem prazo ou audiência marcada?",
  [
    [
      "Sim",
      "caso",
      [t.guarda("Prazo ou audiência", "Sim"), t.etiqueta("Urgente")],
    ],
    ["Não", "caso", [t.guarda("Prazo ou audiência", "Não")]],
    ["Não sei", "caso", [t.guarda("Prazo ou audiência", "Não sabe")]],
  ],
  "ficha",
)
t.pergunta(
  "caso",
  "Resumo do caso",
  1440,
  200,
  "Conte em poucas palavras o que aconteceu e, se houver prazo, a data. Os documentos ficam para depois.",
  "Resumo do caso",
  "Pode escrever em uma mensagem o que aconteceu?",
  "forma",
)
t.menu(
  "forma",
  "Forma de atendimento",
  1800,
  200,
  e.textos.forma,
  [
    [
      "No escritório",
      "ficha",
      [t.guarda("Forma de atendimento", "No escritório")],
    ],
    ["Por vídeo", "ficha", [t.guarda("Forma de atendimento", "Por vídeo")]],
    ["Tanto faz", "ficha", [t.guarda("Forma de atendimento", "Tanto faz")]],
  ],
  "ficha",
)
t.acao(
  "ficha",
  "Registrar o caso",
  2160,
  200,
  [
    t.passo("addContactNotes", { content: resumo }),
    t.quadro("{{Nome completo}} - {{Assunto}}", resumo),
  ],
  "horas",
)

t.pergunta(
  "nomeCliente",
  "Nome do cliente",
  360,
  450,
  "Que bom falar com você de novo. Qual é o seu nome completo?",
  "Nome completo",
  "Pode escrever o seu nome, por favor?",
  "pedido",
)
t.menu(
  "pedido",
  "O que precisa",
  720,
  450,
  "O que você precisa?",
  [
    [
      "Andamento do caso",
      "detalhe",
      [t.guarda("Assunto", "Andamento do caso")],
    ],
    [
      "Enviar documento",
      "documento",
      [t.guarda("Assunto", "Enviar documento")],
    ],
    ["Outro assunto", "detalhe", [t.guarda("Assunto", "Outro assunto")]],
  ],
  "horas",
)
t.pergunta(
  "detalhe",
  "Detalhe do pedido",
  1080,
  400,
  "Escreva sua dúvida e, se souber, o número do processo.",
  "Resumo do caso",
  "Pode escrever sua dúvida em uma mensagem?",
  "anota",
)
t.mensagem(
  "documento",
  "Pedir documento",
  1080,
  560,
  "Pode enviar o documento ou a foto por aqui. A equipe confere e confirma o recebimento.",
  "horas",
)
t.acao(
  "anota",
  "Anotar o pedido",
  1440,
  450,
  [
    t.passo("addContactNotes", {
      content:
        "Cliente: {{Nome completo}}\nPedido: {{Assunto}}\nMensagem: {{Resumo do caso}}",
    }),
  ],
  "horas",
)
encerrar(t, 2520, 400)
const triagem = await publicar("Triagem do escritório", t)

// ---------- fluxos 2 e 3: endereço e pessoa ----------
const h = criarFluxo()
h.mensagem("a", "Horário e endereço", 0, 0, e.textos.endereco)
const endereco = await publicar("Horário e endereço", h)

const p = criarFluxo()
encerrar(p, 0, 200)
const pessoa = await publicar("Falar com a equipe", p)

// ---------- quando cada fluxo roda ----------
const regras = await list("/keywords?type=inbound")
for (const [flowId, operator, values] of [
  [endereco, "is", e.palavras.endereco],
  [pessoa, "contains", e.palavras.equipe],
]) {
  const regra = { type: "inbound", flowId, conditions: [{ operator, values }] }
  const atual = regras.find((r) => String(r.flowId) === String(flowId))
  await (atual
    ? api("PATCH", `/keywords/${atual.id}`, regra)
    : api("POST", "/keywords", regra))
}
await api("PATCH", "/workspace/settings", {
  defaultReply: triagem,
  defaultReplyFrequency: "allTime",
  language: "pt-BR",
  timezone: "America/Sao_Paulo",
  targetCountry: "BR",
})
console.log(JSON.stringify({ triagem, endereco, pessoa, quadro: quadro.id }))
