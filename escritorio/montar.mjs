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
// Só para um CRM em outro servidor, com endereço público. No mesmo computador, deixe sem:
// o CRM busca os cartões dos quadros "Novos casos" e "Pedidos de clientes" pela API.
const CRM_URL = process.env.CRM_URL?.replace(/\/$/, "")
const CRM_CHAVE = process.env.CRM_CHAVE
if (Boolean(CRM_URL) !== Boolean(CRM_CHAVE)) {
  throw new Error("Para ligar o CRM, defina CRM_URL e CRM_CHAVE.")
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
  if (r.status === 429) {
    const segundos = Number(r.headers.get("retry-after")) || 10
    await new Promise((segue) => setTimeout(segue, segundos * 1000))
    return api(method, path, body)
  }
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

// Os campos das perguntas de acidente que a triagem comum ainda não tem.
const CAMPOS_COMUNS = [
  "Resumo do caso",
  "Prazo ou audiência",
  "Forma de atendimento",
]
const CAMPOS_DE_ACIDENTE = [
  ...new Set([
    ...e.acidentes.fluxos.flatMap((f) =>
      f.perguntas.flatMap((q) => q.campo ?? []),
    ),
    "Avaliar também",
    "Respondeu tudo",
  ]),
].filter((nome) => !CAMPOS_COMUNS.includes(nome))
const campo = {}
for (const [name, type] of [
  ["Nome completo", "shortText"],
  ["Assunto", "shortText"],
  ["Prazo ou audiência", "shortText"],
  ["Resumo do caso", "longText"],
  ["Forma de atendimento", "shortText"],
  ["CPF", "shortText"],
  ["RG", "shortText"],
  ["Nacionalidade", "shortText"],
  ["Estado civil", "shortText"],
  ["Profissão", "shortText"],
  ["Endereço", "longText"],
  ["E-mail", "shortText"],
  ["Dados conferidos", "shortText"],
  // De qual canal a pessoa veio, para a ficha do CRM.
  ["Origem", "shortText"],
  ["Mensagem de entrada", "longText"],
  // O CRM escreve nestes dois quando o advogado aprova o andamento; o robô só lê.
  ["andamento_processo", "longText"],
  ["andamento_data", "shortText"],
  ...CAMPOS_DE_ACIDENTE.map((nome) => [nome, "longText"]),
]) {
  campo[name] = (await ensure("/custom-fields", "name", name, { type })).id
}
const META = "Meta"
const DIRETO = "Direto"
const ORIGENS = [...e.origens.canais.map((c) => c.nome), META, DIRETO]
for (const [name, color] of [
  ...ORIGENS.map((nome) => [`Origem: ${nome}`, "#0e7490"]),
  ["Urgente", "#dc2626"],
  ["Cliente", "#15803d"],
  ["Primeiro contato", "#1d4ed8"],
  // O botão "Encerrar" da caixa de entrada oferece os motivos que começam assim.
  ...e.encerramento.motivos.map((m) => [`Encerrada: ${m}`, "#475569"]),
  ...e.encerramento.nota.opcoes.map((n) => [`Nota: ${n}`, "#a16207"]),
  ...e.acidentes.fluxos.map((f) => [f.nome, "#6b7280"]),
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

const pedidos = await ensure("/pipelines", "name", "Pedidos de clientes", {
  type: "opportunity",
})
const etapaPedidos = (await api("GET", `/pipelines/${pedidos.id}`)).stages[0].id

const dadosDoc = await ensure("/pipelines", "name", "Dados para documentos", {
  type: "opportunity",
})
const etapaDados = (await api("GET", `/pipelines/${dadosDoc.id}`)).stages[0].id

// ---------- vídeos curtos ----------
// `videos.mjs` guarda cada um na biblioteca de mídia como "robo-LUGAR.mp4"; vale o mais novo.
// Sem o vídeo, o fluxo segue como se o lugar não existisse.
const videos = {}
for (const lugar of Object.keys(e.videos)) {
  const name = `robo-${lugar}.mp4`
  const [atual] = (await list(`/media-library/files?filter=all&search=${name}`))
    .filter((x) => x.name === name && x.status === "ready")
    .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? 1 : -1))
  if (atual) {
    videos[lugar] = atual.url
  }
}
const porVideo = (lugar, proximo) =>
  videos[lugar] ? `video:${lugar}` : proximo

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
    id,
    passo,
    texto,
    etiqueta: (...tags) => passo("addContactTag", { tags }),
    guarda: (nome, value) =>
      passo("setCustomField", {
        inputFieldId: campo[nome],
        operation: SET,
        value,
      }),
    // Quem volta a escrever começa sem as respostas da vez anterior.
    limpa: (
      nomes = [
        "Assunto",
        "Prazo ou audiência",
        "Resumo do caso",
        "Forma de atendimento",
      ],
    ) =>
      nomes.map((nome) =>
        passo("clearCustomField", { inputFieldId: campo[nome] }),
      ),
    // Manda a ficha ao CRM. Se ele não responder, segue por `falhou`.
    crm(k, tipo, campos, sim, falhou) {
      const ok = { id: novoId(), stateType: "success" }
      const erro = { id: novoId(), stateType: "error" }
      liga(k, ok.id, sim)
      liga(k, erro.id, falhou)
      return passo("callApi", {
        method: "POST",
        url: `${CRM_URL}/api/whatsapp/atendimentos`,
        headers: [{ key: "Authorization", value: `Bearer ${CRM_CHAVE}` }],
        body: {
          bodyType: "json",
          jsonBody: JSON.stringify({
            tipo,
            contato_id: "{{user_id}}",
            telefone: "{{phone}}",
            nome: "{{Nome completo}}",
            ...campos,
          }),
        },
        mapping: [],
        states: [ok, erro],
      })
    },
    // Quem liga para cá usa porVideo(lugar, proximo).
    video(lugar, x, y, proximo) {
      if (!videos[lugar]) {
        return
      }
      const k = `video:${lugar}`
      const { nome, legenda } = e.videos[lugar]
      node(k, "sendMessage", `Vídeo: ${nome}`, x, y, {
        beforeStep: canal(),
        // Legenda dentro do vídeo não vale para todos os canais; por isso o texto vai antes.
        steps: [
          texto(legenda),
          passo("sendVideo", {
            mode: "file",
            url: videos[lugar],
            buttons: [],
          }),
        ],
        quickReplies: [],
      })
      if (proximo) {
        liga(k, id(k), proximo)
      }
    },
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
    // Quem para de responder recebe a pergunta mais uma vez e, se continuar em silêncio, ganha a
    // etiqueta "Parou de responder" e segue para `silencio` (os tempos estão em escritorio.json;
    // sem `silencio`, o fluxo termina; com `false`, não há lembrete).
    // Uma opção pode levar a um passo de outro fluxo: { flowId, nodeId }.
    menu(
      k,
      name,
      x,
      y,
      text,
      opcoes,
      desiste,
      silencio = desiste,
      ultima = false,
    ) {
      const quickReplies = opcoes.map(([label, para, steps = []]) => {
        if (para.flowId) {
          return {
            id: novoId(),
            label,
            buttonType: "startExternalNode",
            beforeStep: passo("startExternalNode", para),
            steps,
          }
        }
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
      const comLembrete = silencio !== false
      const { avisaEm, desisteEm, texto: chamada } = e.lembrete
      const depois = ultima ? `parou ${k}` : `${k} de novo`
      const followUp = {
        id: novoId(),
        enabled: comLembrete,
        duration: ultima ? desisteEm : avisaEm,
        unit: "hours",
        target: comLembrete
          ? { buttonType: "startAnotherNode", beforeStep: irPara(depois) }
          : null,
      }
      if (comLembrete) {
        liga(k, followUp.id, depois)
      }
      if (comLembrete && ultima) {
        this.parou(depois, x, y, silencio)
      }
      node(k, "sendMessage", name, x, y, {
        beforeStep: canal(),
        steps: [texto(text)],
        quickReplies,
        quickReplySettings: {
          followUp,
          retry,
        },
      })
      if (comLembrete && !ultima) {
        // Só a pergunta: o aviso e o texto de boas-vindas já foram.
        const insiste = `${chamada}\n\n${text.split("\n\n").at(-1)}`
        const lembrete = `${name} (lembrete)`
        this.menu(
          depois,
          lembrete,
          x,
          y - 160,
          insiste,
          opcoes,
          desiste,
          silencio,
          true,
        )
      }
    },
    // Sem resposta, repete a pergunta com o lembrete e depois etiqueta "Parou de responder" e
    // vai para `desiste` (null: termina ali). Sem `desiste`, só pula para a próxima em 12 horas.
    pergunta(
      k,
      name,
      x,
      y,
      message,
      nomeCampo,
      retryMessage,
      proximo,
      desiste,
      replyFormat = "RF02",
      ultima = false,
    ) {
      const comLembrete = desiste !== undefined
      const { avisaEm, desisteEm, texto: chamada } = e.lembrete
      const depois = ultima ? `parou ${k}` : `${k} de novo`
      const espera = ultima ? desisteEm : avisaEm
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
            autoSkipTimeValue: comLembrete ? espera : 12,
            autoSkipFailAttempts: 3,
            states: [ok, pula],
          }),
        ],
        quickReplies: [],
      })
      liga(k, ok.id, proximo)
      liga(k, pula.id, comLembrete ? depois : proximo)
      if (comLembrete && ultima) {
        this.parou(depois, x, y, desiste)
      } else if (comLembrete) {
        this.pergunta(
          depois,
          `${name} (lembrete)`,
          x,
          y - 160,
          `${chamada}\n\n${message}`,
          nomeCampo,
          retryMessage,
          proximo,
          desiste,
          replyFormat,
          true,
        )
      }
    },
    parou(k, x, y, para) {
      const marca = this.etiqueta("Parou de responder")
      this.acao(k, "Parou de responder", x + 180, y - 240, [marca], para)
    },
    acao(k, name, x, y, steps, proximo) {
      node(k, "performAction", name, x, y, { steps })
      if (proximo) {
        liga(k, id(k), proximo)
      }
    },
    // Cada caso é [condições, para]; com `algum`, basta uma das condições.
    decide(k, name, x, y, casos, nenhum) {
      const senao = novoId()
      const cases = casos.map(([conditions, para, algum]) => {
        const caso = novoId()
        liga(k, caso, para)
        return { id: caso, operator: algum ? "or" : "and", conditions }
      })
      node(k, "condition", name, x, y, {
        steps: [passo("condition", { cases, otherwiseId: senao })],
      })
      liga(k, senao, nenhum)
    },
    noHorario(k, x, y, sim, nao) {
      const aberto = {
        field: "isWithinWorkingHours",
        operator: "in",
        value: [horario.id],
      }
      this.decide(k, "Está no horário?", x, y, [[[aberto], sim]], nao)
    },
    outroFluxo(k, name, x, y, flowId) {
      node(k, "startFlow", name, x, y, {
        beforeStep: passo("startExternalFlow", { flowId }),
      })
    },
    quadro: (title, description, pipelineId, stageId) =>
      passo("pipeline", {
        pipelineId,
        action: "addToPipeline",
        title,
        description,
        assigneeMemberIds: [],
        assigneeInboxTeamIds: [],
        status: "open",
        stageId,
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

const temNoCampo = (nome, operator, value) => ({
  field: "customField",
  customFieldId: campo[nome],
  customFieldType: "longText",
  valueType: "text",
  operator,
  ...(value && { value }),
})

// Antes da ficha: quem entrou pela mensagem de um anúncio já tem a origem. Para os outros,
// vale o clique que o Google ou a Meta mandam junto com a conversa.
function descobrirOrigem(f, k, x, y, proximo) {
  const marca = (nome) => {
    f.acao(
      nome,
      `Origem: ${nome}`,
      x + 180,
      y + 180 * (ORIGENS.indexOf(nome) + 1),
      [f.guarda("Origem", nome), f.etiqueta(`Origem: ${nome}`)],
      proximo,
    )
    return nome
  }
  const clicou = (field) => [{ field, operator: "eq", value: "true" }]
  f.decide(
    k,
    "De onde veio?",
    x,
    y,
    [
      [
        [
          temNoCampo("Origem", "isNotEmpty"),
          temNoCampo("Origem", "ne", DIRETO),
        ],
        proximo,
      ],
      [clicou("fromGoogleAd"), marca("Google Ads")],
      [clicou("fromCtwaAd"), marca(META)],
    ],
    marca(DIRETO),
  )
}

const resumo = [
  "Nome: {{Nome completo}}",
  "Assunto: {{Assunto}}",
  "Prazo ou audiência: {{Prazo ou audiência}}",
  "Atendimento: {{Forma de atendimento}}",
  "Origem: {{Origem}}",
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
  passarParaEquipe(f, x + 720, y)
}

function passarParaEquipe(f, x, y) {
  f.acao("equipe", "Passar para a equipe", x, y, [
    f.passo("markConversationAsUnread", {}),
    // A IA não lê as respostas da triagem quando o robô voltar.
    f.passo("aiDeleteMessageHistory", { provider: "gemini" }),
    pausa(f),
  ])
}

// ---------- acidentes: auxílio-acidente e indenização ----------
// As perguntas estão em escritorio.json. Cada fluxo começa pela palavra-chave, pela caixa de
// entrada ou, sem repetir o nome, pela triagem. O CRM lê "Tipo de caso" e "Data do acidente"
// em linhas próprias; as outras respostas vão no relato, que é sempre o último campo.
const SEM_RESPOSTA = "-"
const POR_VIDEO = "Por vídeo"
async function fluxoDeAcidente(f) {
  const t = criarFluxo()
  const chave = (q) => q.chave ?? q.campo
  const campos = [...new Set(f.perguntas.flatMap((q) => q.campo ?? []))]
  t.mensagem("aviso", "Aviso", -720, 0, e.textos.casoNovo, "limpa")
  t.acao(
    "limpa",
    "Limpar a marca",
    -540,
    180,
    [t.guarda("Avaliar também", SEM_RESPOSTA)],
    porVideo("boasVindas", "nome"),
  )
  t.video("boasVindas", -540, 360, "nome")
  t.pergunta(
    "nome",
    "Nome",
    -360,
    0,
    "Para começar, qual é o seu nome completo?",
    "Nome completo",
    "Pode escrever o seu nome, por favor?",
    "comeco",
    null,
  )
  t.acao(
    "comeco",
    "Começar a ficha",
    0,
    0,
    [
      t.etiqueta("Primeiro contato", f.assunto, f.nome),
      t.guarda("Assunto", f.assunto),
      ...t.limpa(["Prazo ou audiência", "Forma de atendimento"]),
      ...campos
        .filter(
          (nome) =>
            !["Prazo ou audiência", "Forma de atendimento"].includes(nome),
        )
        .map((nome) => t.guarda(nome, SEM_RESPOSTA)),
      t.guarda("Respondeu tudo", "Não"),
    ],
    "inicio",
  )
  t.mensagem("inicio", "Explicação", 360, 0, f.inicio, chave(f.perguntas[0]))
  for (const [i, q] of f.perguntas.entries()) {
    const x = 360 * (i + 2)
    const proximo = f.perguntas[i + 1] ? chave(f.perguntas[i + 1]) : "completa"
    if (q.aviso) {
      t.mensagem(chave(q), "Aviso", x, 200, q.aviso, proximo)
    } else if (q.opcoes) {
      const opcoes = q.opcoes.map((o) => {
        const { opcao, valor, vai, etiqueta, avaliar } =
          typeof o === "string" ? { opcao: o } : o
        const segue = vai ?? proximo
        const deLonge = opcao === POR_VIDEO
        if (deLonge) {
          t.video("deLonge", x + 180, 360, segue)
        }
        return [
          opcao,
          deLonge ? porVideo("deLonge", segue) : segue,
          [
            t.guarda(q.campo, valor ?? opcao),
            ...(etiqueta ? [t.etiqueta(etiqueta)] : []),
            ...(avaliar ? [t.guarda("Avaliar também", avaliar)] : []),
          ],
        ]
      })
      t.menu(chave(q), q.campo, x, 0, q.texto, opcoes, "ficha")
    } else {
      const repete = `Não entendi. ${q.texto}`
      t.pergunta(
        chave(q),
        q.campo,
        x,
        0,
        q.texto,
        q.campo,
        repete,
        proximo,
        "ficha",
      )
    }
  }
  const x = 360 * (f.perguntas.length + 2)
  t.acao(
    "completa",
    "Respondeu tudo",
    x,
    0,
    [t.guarda("Respondeu tudo", "Sim")],
    "ficha",
  )
  const relato = [
    "{{Resumo do caso}}",
    ...campos
      .filter((nome) => !["Data do acidente", ...CAMPOS_COMUNS].includes(nome))
      .map((nome) => `${nome}: {{${nome}}}`),
    "Avaliar também: {{Avaliar também}}",
    "Respondeu tudo: {{Respondeu tudo}}",
  ]
  const ficha = [
    "Nome: {{Nome completo}}",
    "Assunto: {{Assunto}}",
    `Tipo de caso: ${f.nome}`,
    "Data do acidente: {{Data do acidente}}",
    "Prazo ou audiência: {{Prazo ou audiência}}",
    "Atendimento: {{Forma de atendimento}}",
    "Origem: {{Origem}}",
    `Resumo: ${relato.join("\n")}`,
  ].join("\n")
  const nota = t.passo("addContactNotes", { content: ficha })
  const cartao = t.quadro(
    `{{Nome completo}} - ${f.nome}`,
    ficha,
    quadro.id,
    primeiraEtapa,
  )
  descobrirOrigem(t, "ficha", x + 360, 0, "grava")
  if (CRM_URL) {
    const envio = {
      assunto: "{{Assunto}}",
      prazo: "{{Prazo ou audiência}}",
      forma: "{{Forma de atendimento}}",
      resumo: [
        `Tipo de caso: ${f.nome}`,
        "Data do acidente: {{Data do acidente}}",
        ...relato,
      ].join("\n"),
    }
    t.acao("grava", "Enviar o caso ao CRM", x + 720, 0, [
      t.etiqueta("Caso registrado"),
      nota,
      t.crm("grava", "novo", envio, "confere", "cartao"),
    ])
    t.acao("cartao", "CRM não respondeu", x + 720, -180, [cartao], "confere")
  } else {
    t.acao(
      "grava",
      "Registrar o caso",
      x + 720,
      0,
      [t.etiqueta("Caso registrado"), nota, cartao],
      "confere",
    )
  }
  const confere = e.textos.confere.replace("{{Assunto}}", f.nome)
  t.mensagem("confere", "Conferir os dados", x + 1080, 0, confere, "horas")
  encerrar(t, x + 1440, 0)
  return { flowId: await publicar(f.nome, t), nodeId: t.id("comeco") }
}
const acidentes = {}
for (const f of e.acidentes.fluxos) {
  acidentes[f.nome] = await fluxoDeAcidente(f)
}

// ---------- triagem: pelo menu, ou direto quando a IA já entendeu o pedido ----------
const daArea = (t, a) => [
  a.opcao,
  "prazo",
  [t.guarda("Assunto", a.etiqueta), t.etiqueta(a.etiqueta)],
]
// Só para o andamento que o advogado aprovou no CRM, e só no WhatsApp, onde o número da
// pessoa é o do cadastro. O texto sai como foi aprovado, sem IA. Sem texto aprovado, segue
// para `semTexto`, sem dizer se existe processo.
function andamento(f, x, y, duvida, semTexto) {
  f.decide(
    "andamento",
    "Há andamento aprovado?",
    x,
    y,
    [
      [
        [
          { field: "currentChannel", operator: "in", value: ["whatsapp"] },
          temNoCampo("andamento_processo", "isNotEmpty"),
        ],
        "informa",
      ],
    ],
    semTexto,
  )
  const { texto, duvida: pergunta, fim } = e.andamento
  f.mensagem("informa", "Andamento aprovado", x + 360, y, texto, "esquece")
  // A IA da recepção não lê o andamento quando a conversa continuar.
  f.acao(
    "esquece",
    "Tirar do histórico da IA",
    x + 720,
    y,
    [f.passo("aiDeleteMessageHistory", { provider: "gemini" })],
    "duvida",
  )
  f.menu(
    "duvida",
    "Ficou dúvida?",
    x + 1080,
    y,
    pergunta,
    [
      ["Falar com a equipe", duvida],
      ["Não, obrigado", "fim"],
    ],
    duvida,
    false,
  )
  f.mensagem("fim", "Fim", x + 1440, y, fim)
}

function casoNovo(t) {
  t.video("boasVindas", 180, 380, "nome")
  t.video("deLonge", 1980, 380, "ficha")
  t.pergunta(
    "nome",
    "Nome",
    360,
    200,
    "Para começar, qual é o seu nome completo?",
    "Nome completo",
    "Pode escrever o seu nome, por favor?",
    "area",
    null,
  )
  t.menu(
    "area",
    "Assunto",
    720,
    200,
    "O seu caso tem a ver com o quê?",
    [
      ...e.areas.slice(0, 2).map((a) => daArea(t, a)),
      ["Acidente", "acidente"],
      ...e.areas.slice(2).map((a) => daArea(t, a)),
    ],
    "ficha",
  )
  t.menu(
    "acidente",
    "Acidente",
    1080,
    -60,
    e.acidentes.pergunta,
    e.acidentes.opcoes.map(({ opcao, fluxo, avaliar }) => [
      opcao,
      acidentes[fluxo],
      [t.guarda("Avaliar também", avaliar ?? SEM_RESPOSTA)],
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
    "ficha",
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
      [
        POR_VIDEO,
        porVideo("deLonge", "ficha"),
        [t.guarda("Forma de atendimento", POR_VIDEO)],
      ],
      ["Tanto faz", "ficha", [t.guarda("Forma de atendimento", "Tanto faz")]],
    ],
    "ficha",
  )
  // Quem responde por áudio passa por transcrição, que pode errar um nome.
  t.mensagem(
    "confere",
    "Conferir os dados",
    2880,
    200,
    e.textos.confere,
    "horas",
  )
  const nota = t.passo("addContactNotes", { content: resumo })
  const cartao = t.quadro(
    "{{Nome completo}} - {{Assunto}}",
    resumo,
    quadro.id,
    primeiraEtapa,
  )
  descobrirOrigem(t, "ficha", 2160, 200, "grava")
  if (!CRM_URL) {
    t.acao(
      "grava",
      "Registrar o caso",
      2520,
      200,
      [t.etiqueta("Caso registrado"), nota, cartao],
      "confere",
    )
    return
  }
  const campos = {
    assunto: "{{Assunto}}",
    prazo: "{{Prazo ou audiência}}",
    forma: "{{Forma de atendimento}}",
    resumo: "{{Resumo do caso}}",
  }
  t.acao("grava", "Enviar o caso ao CRM", 2520, 200, [
    t.etiqueta("Caso registrado"),
    nota,
    t.crm("grava", "novo", campos, "confere", "cartao"),
  ])
  t.acao("cartao", "CRM não respondeu", 2520, 20, [cartao], "confere")
}

function casoDeCliente(t) {
  const cartao = t.quadro(
    "{{Nome completo}} - {{Assunto}}",
    [
      "Nome: {{Nome completo}}",
      "Assunto: {{Assunto}}",
      "Resumo: {{Resumo do caso}}",
    ].join("\n"),
    pedidos.id,
    etapaPedidos,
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
    null,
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
        "andamento",
        [t.guarda("Assunto", "Andamento do caso")],
      ],
      [
        "Enviar documento",
        "documento",
        [t.guarda("Assunto", "Enviar documento")],
      ],
      ["Outro assunto", "detalhe", [t.guarda("Assunto", "Outro assunto")]],
    ],
    "registra",
  )
  andamento(t, 1080, 760, "detalhe", "detalhe")
  t.pergunta(
    "detalhe",
    "Detalhe do pedido",
    1080,
    400,
    "Escreva sua dúvida e, se souber, o número do processo.",
    "Resumo do caso",
    "Pode escrever sua dúvida em uma mensagem?",
    "anota",
    "anota",
  )
  t.mensagem(
    "documento",
    "Pedir documento",
    1080,
    560,
    "Pode enviar o documento ou a foto por aqui. A equipe confere e confirma o recebimento.",
    "registra",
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
    "registra",
  )
  if (!CRM_URL) {
    t.acao("registra", "Registrar o pedido", 1800, 450, [cartao], "horas")
    return
  }
  const campos = { assunto: "{{Assunto}}", resumo: "{{Resumo do caso}}" }
  t.acao("registra", "Enviar o pedido ao CRM", 1800, 450, [
    t.crm("registra", "cliente", campos, "horas", "cartao"),
  ])
  t.acao("cartao", "CRM não respondeu", 1800, 620, [cartao], "horas")
}

const t = criarFluxo()
t.menu(
  "inicio",
  "Boas-vindas",
  0,
  300,
  e.textos.boasVindas,
  [
    [
      "Primeiro contato",
      porVideo("boasVindas", "nome"),
      [t.etiqueta("Primeiro contato"), ...t.limpa()],
    ],
    ["Já sou cliente", "nomeCliente", [t.etiqueta("Cliente"), ...t.limpa()]],
    ["Horário e endereço", "endereco"],
  ],
  "horas",
  null,
)
t.mensagem("endereco", "Horário e endereço", 360, 700, e.textos.endereco)
casoNovo(t)
casoDeCliente(t)
encerrar(t, 2520, 400)
const triagem = await publicar("Triagem do escritório", t)

async function entradaPelaIA(name, texto, etiqueta, montar, pergunta) {
  const f = criarFluxo()
  f.mensagem("aviso", "Aviso", -360, 300, texto, "marca")
  f.acao(
    "marca",
    "Etiqueta",
    0,
    300,
    [f.etiqueta(etiqueta), ...f.limpa()],
    pergunta,
  )
  montar(f)
  encerrar(f, 2520, 400)
  return await publicar(name, f)
}
const novo = await entradaPelaIA(
  "Caso novo (pela IA)",
  e.textos.casoNovo,
  "Primeiro contato",
  casoNovo,
  porVideo("boasVindas", "nome"),
)
const cliente = await entradaPelaIA(
  "Já é cliente (pela IA)",
  e.textos.cliente,
  "Cliente",
  casoDeCliente,
  "nomeCliente",
)

// ---------- endereço e pessoa ----------
const h = criarFluxo()
h.mensagem("a", "Horário e endereço", 0, 0, e.textos.endereco)
const endereco = await publicar("Horário e endereço", h)

const p = criarFluxo()
encerrar(p, 0, 200)
const pessoa = await publicar("Falar com a equipe", p)

// ---------- andamento do processo ----------
const m = criarFluxo()
andamento(m, 0, 0, "horas", "passa")
m.mensagem("passa", "Sem andamento", 360, 360, e.andamento.semTexto, "horas")
encerrar(m, 1440, 360)
const meuProcesso = await publicar("Andamento do meu processo", m)

// ---------- vídeos que a pessoa pede ou a equipe manda pela caixa de entrada ----------
const pedidosDeVideo = []
for (const [lugar, { nome, palavras, semVideo }] of Object.entries(e.videos)) {
  if (!palavras) {
    continue
  }
  const name = `Vídeo: ${nome}`
  if (videos[lugar] || semVideo) {
    const f = criarFluxo()
    if (videos[lugar]) {
      f.video(lugar, 0, 0)
    } else {
      f.mensagem("texto", nome, 0, 0, semVideo)
    }
    pedidosDeVideo.push([await publicar(name, f), "is", palavras])
    continue
  }
  // O vídeo foi apagado da biblioteca: o fluxo e as palavras deixam de valer.
  const antigo = (await list("/flows")).find((x) => x.name === name)
  if (antigo) {
    await api("PATCH", `/flows/${antigo.id}`, {
      active: false,
      enableInInbox: false,
    })
    for (const regra of await list("/keywords?type=inbound")) {
      if (String(regra.flowId) === String(antigo.id)) {
        await api("DELETE", `/keywords/${regra.id}?type=inbound`)
      }
    }
  }
}

// ---------- fim do atendimento ----------
// O botão "Encerrar" manda este fluxo quando a equipe marca "Pedir uma nota" (o nome não pode mudar).
const { nota: avaliacao, agradecimento } = e.encerramento
const n = criarFluxo()
const notas = avaliacao.opcoes.map((nota) => `Nota: ${nota}`)
n.menu(
  "nota",
  "Como foi?",
  0,
  0,
  avaliacao.pergunta,
  avaliacao.opcoes.map((nota) => [
    nota,
    avaliacao.chamaEquipe.includes(nota) ? "ruim" : "obrigado",
    [
      n.passo("removeContactTag", {
        tags: notas.filter((outra) => outra !== `Nota: ${nota}`),
      }),
      n.etiqueta(`Nota: ${nota}`),
    ],
  ]),
  "equipe",
  false,
)
n.mensagem("obrigado", "Obrigado", 360, -120, avaliacao.obrigado, "arquiva")
n.acao("arquiva", "Arquivar de novo", 720, -120, [
  n.passo("archiveConversation", {}),
])
n.mensagem("ruim", "Obrigado por contar", 360, 120, avaliacao.ruim, "equipe")
passarParaEquipe(n, 720, 120)
await publicar("Nota do atendimento", n)

// Um "obrigado" solto, depois do fim, não recomeça as perguntas.
const g = criarFluxo()
g.mensagem("a", "Agradecimento", 0, 0, agradecimento.texto)
const obrigado = await publicar("Agradecimento", g)

// ---------- alguém se passando pelo escritório ----------
const alerta = criarFluxo()
alerta.mensagem("aviso", "Não pague nada", 0, 0, e.golpe.texto, "urgente")
alerta.acao(
  "urgente",
  "Marcar como urgente",
  360,
  0,
  [alerta.etiqueta("Urgente")],
  "equipe",
)
passarParaEquipe(alerta, 720, 0)
const golpe = await publicar("Alerta de golpe", alerta)

// ---------- quem chega por um anúncio ----------
// O anúncio abre o WhatsApp com uma mensagem pronta ("Vim do Google e quero saber sobre ...").
// Ela diz o canal e o assunto; sem assunto conhecido, a pessoa entra como caso novo.
const entradas = []
for (const { nome, frase } of e.origens.canais) {
  const f = criarFluxo()
  f.acao(
    "marca",
    "Marcar a origem",
    0,
    0,
    [
      f.guarda("Origem", nome),
      f.guarda("Mensagem de entrada", "{{last_text_input}}"),
      f.etiqueta(`Origem: ${nome}`),
    ],
    "assunto",
  )
  f.decide(
    "assunto",
    "Qual assunto?",
    360,
    0,
    e.origens.assuntos.map(({ fluxo, palavras }) => [
      palavras.map((v) => temNoCampo("Mensagem de entrada", "contains", v)),
      fluxo,
      true,
    ]),
    "novo",
  )
  for (const [i, { fluxo }] of e.origens.assuntos.entries()) {
    f.outroFluxo(fluxo, fluxo, 720, 180 * i - 180, acidentes[fluxo].flowId)
  }
  f.outroFluxo("novo", "Caso novo", 720, 180 * e.origens.assuntos.length, novo)
  entradas.push([await publicar(`Anúncio: ${nome}`, f), "contains", [frase]])
}

// ---------- dados para procuração e contrato ----------
// Começa pela caixa de entrada (ou pela API, a partir do CRM), quando o escritório aceita o caso.
const QUALIFICACAO = [
  ["Nome completo", "Qual é o seu nome completo, como está no documento?"],
  ["CPF", "Qual é o seu CPF?"],
  [
    "RG",
    "Qual é o número do seu RG e o órgão que emitiu? Exemplo: MG-00.000.000, SSP/MG.",
  ],
  ["Nacionalidade", "Qual é a sua nacionalidade?"],
  ["Estado civil", "Qual é o seu estado civil?"],
  ["Profissão", "Qual é a sua profissão?"],
  [
    "Endereço",
    "Qual é o seu endereço completo, com número, bairro, cidade, estado e CEP?",
  ],
  ["E-mail", "Qual é o seu e-mail?"],
]
const ESTADOS_CIVIS = [
  "Solteiro(a)",
  "Casado(a)",
  "União estável",
  "Divorciado(a)",
  "Viúvo(a)",
]
const linhas = QUALIFICACAO.map(([nome]) => `${nome}: {{${nome}}}`)
const d = criarFluxo()
d.acao(
  "comeco",
  "Limpar respostas antigas",
  -360,
  0,
  d.limpa([...QUALIFICACAO.map(([nome]) => nome), "Dados conferidos"]),
  "aviso",
)
d.mensagem("aviso", "Aviso", 0, 0, e.textos.dadosInicio, "Nome completo")
for (const [i, [nome, texto]] of QUALIFICACAO.entries()) {
  const x = 360 * (i + 1)
  const proximo = QUALIFICACAO[i + 1]?.[0] ?? "confere"
  if (nome === "Estado civil") {
    const opcoes = ESTADOS_CIVIS.map((v) => [v, proximo, [d.guarda(nome, v)]])
    d.menu(nome, nome, x, 0, texto, opcoes, proximo, "registra")
  } else {
    // No e-mail, três respostas que não servem também pulam: aí não é silêncio.
    const [formato, desiste] =
      nome === "E-mail" ? ["RF03"] : ["RF02", "registra"]
    const repete = `Não entendi. ${texto}`
    d.pergunta(nome, nome, x, 0, texto, nome, repete, proximo, desiste, formato)
  }
}
d.menu(
  "confere",
  "Conferir",
  3240,
  0,
  `Confira os seus dados:\n\n${linhas.join("\n")}\n\nEstá tudo certo?`,
  [
    ["Está certo", "registra", [d.guarda("Dados conferidos", "Sim")]],
    ["Corrigir", "Nome completo"],
  ],
  "registra",
)
d.acao(
  "registra",
  "Entregar ao CRM",
  3600,
  0,
  [
    d.quadro(
      "{{Nome completo}} - Dados para documentos",
      ["Conferidos: {{Dados conferidos}}", ...linhas].join("\n"),
      dadosDoc.id,
      etapaDados,
    ),
  ],
  "fotos",
)
d.mensagem("fotos", "Pedir fotos", 3960, 0, e.textos.dadosFotos, "equipe")
passarParaEquipe(d, 4320, 0)
const dados = await publicar("Dados para procuração e contrato", d)

// ---------- quando cada fluxo roda ----------
const regras = await list("/keywords?type=inbound")
for (const [flowId, operator, values] of [
  [endereco, "is", e.palavras.endereco],
  [pessoa, "contains", e.palavras.equipe],
  [golpe, "contains", e.golpe.palavras],
  [obrigado, "is", agradecimento.palavras],
  [meuProcesso, "contains", e.andamento.palavras],
  ...entradas,
  ...pedidosDeVideo,
  ...e.acidentes.fluxos.map((f) => [
    acidentes[f.nome].flowId,
    "is",
    f.palavras,
  ]),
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

// ---------- IA da recepção ----------
// Sem o Gemini conectado, ou se ele falhar, a triagem com botões responde no lugar da IA.
const gemini = await api("GET", "/integrations/ai/gemini").catch((erro) => {
  if (erro.message.includes(": 404 ")) {
    return null
  }
  throw erro
})
const ligada = Boolean(e.ia.ligada && gemini)
const funcoes = []
for (const [name, flowId] of [
  ["caso_novo", novo],
  ["ja_e_cliente", cliente],
  ["andamento_do_processo", meuProcesso],
  ["falar_com_a_equipe", pessoa],
]) {
  const funcao = {
    name,
    purpose: e.ia.funcoes[name],
    dataCollect: [],
    triggerFlowId: flowId,
  }
  const { id } = await ensure("/ai-functions", "name", name, funcao)
  await api("PUT", `/ai-functions/${id}`, funcao)
  funcoes.push(`fn:${id}`)
}
const agente = {
  prompt: [...e.ia.instrucoes, `- ${e.textos.endereco}`].join("\n"),
  messages: [],
  models: e.ia.modelos.map((model) => ({ provider: "gemini", model })),
  temperature: 0.2,
  maxOutputTokens: 1024,
  tools: funcoes,
  isDefault: ligada,
}
const { id: agenteId } = await ensure("/ai-agents", "name", "Recepção", agente)
await api("PATCH", `/ai-agents/${agenteId}`, agente)
if (gemini) {
  await api("PATCH", "/integrations/ai/gemini", { autoReply: ligada })
}

console.log(
  JSON.stringify({
    triagem,
    endereco,
    pessoa,
    novo,
    cliente,
    dados,
    acidentes,
    andamento: meuProcesso,
    anuncios: entradas.map(([flowId]) => flowId),
    agenteId,
  }),
)
console.log(
  ligada
    ? "IA da recepção: ligada."
    : "IA da recepção: desligada. O atendimento segue pelo menu. Para ligar, conecte o Gemini (chave de conta paga) em Configurações > Integrações e rode de novo.",
)
console.log(
  CRM_URL
    ? "CRM: os casos vão para o CRM."
    : "CRM: os casos ficam nos quadros do ChatbotX, de onde o CRM pode buscar.",
)
