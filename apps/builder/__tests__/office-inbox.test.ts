import { beforeEach, describe, expect, it, vi } from "vitest"

const service = vi.hoisted(() => ({
  assignByContactIds: vi.fn(),
  setBotEnabledByIds: vi.fn(),
}))
const loggerError = vi.hoisted(() => vi.fn())

vi.mock("server-only", () => ({}))
vi.mock("@chatbotx.io/business", () => ({
  conversationService: service,
  conversationAssigneeId: (conversation: {
    assignedUserId: string | null
    assignedInboxTeamId: string | null
  }) => conversation.assignedUserId ?? conversation.assignedInboxTeamId,
}))
vi.mock("@/lib/log", () => ({ logger: { error: loggerError } }))

import {
  filtersOfState,
  inboxUrlOfState,
  OFFICE_CONVERSATION_STATES,
  stateOfFilters,
} from "@/features/office-inbox/lib/conversation-state"
import {
  isAudioTranscript,
  messageSenderOf,
} from "@/features/office-inbox/lib/message-sender"
import {
  crmContactUrl,
  crmImageEditorUrl,
} from "@/features/office-inbox/lib/office-inbox-settings"
import { responderOf } from "@/features/office-inbox/lib/responder"
import {
  signedText,
  takeOverAnsweredConversation,
} from "@/features/office-inbox/lib/take-over-conversation"
import { toneOf } from "@/features/office-inbox/lib/tone-of"
import {
  takeOneOffReply,
  useOneOffReplyStore,
} from "@/features/office-inbox/one-off-reply-store"
import { splitOriginTags } from "@/features/office-shell/lib/origin-tags"
import { progressOf } from "@/features/office-shell/lib/progress-tags"

const conversation = {
  id: "10",
  contactId: "20",
  assignedUserId: null as string | null,
  assignedInboxTeamId: null,
  assignedUser: null,
  botEnabled: true,
  botResumeAt: null as Date | null,
}
const inOneDay = () => new Date(Date.now() + 86_400_000)

beforeEach(() => {
  vi.clearAllMocks()
})

describe("messageSenderOf", () => {
  const outgoing = {
    messageType: "outgoing",
    senderType: "bot",
    senderId: null,
    contentAttributes: null,
  } as const

  it.each([
    [{}, { kind: "bot" }],
    [
      { senderType: "user", senderId: "7" },
      { kind: "member", userId: "7" },
    ],
    [
      { contentAttributes: { sentByUserId: "7" } },
      { kind: "member", userId: "7" },
    ],
    [{ senderType: "user" }, { kind: "phone" }],
    [{ senderType: "api" }, { kind: "api" }],
    [{ messageType: "incoming", senderType: "contact" }, null],
  ])("names the sender of %j", (change, expected) => {
    expect(messageSenderOf({ ...outgoing, ...change } as never)).toEqual(
      expected,
    )
  })

  it("recognises only a flagged transcript", () => {
    expect(isAudioTranscript({ transcription: true })).toBe(true)
    expect(isAudioTranscript({ transcription: "x" })).toBe(false)
    expect(isAudioTranscript(null)).toBe(false)
  })
})

describe("responderOf", () => {
  const names = new Map([["7", "Ana"]])

  it("says the robot while the bot is on, even with someone assigned", () => {
    expect(
      responderOf({ ...conversation, assignedUserId: "7" }, names),
    ).toEqual({ kind: "robot" })
  })

  it("says the assigned person, or nobody, while the bot is paused", () => {
    const paused = {
      ...conversation,
      botEnabled: false,
      botResumeAt: inOneDay(),
    }
    expect(responderOf({ ...paused, assignedUserId: "7" }, names)).toEqual({
      kind: "member",
      userId: "7",
      name: "Ana",
    })
    expect(responderOf(paused, names)).toEqual({ kind: "nobody" })
  })
})

describe("CRM addresses", () => {
  it("point at the contact and at the message's image", () => {
    expect(crmContactUrl("http://localhost:3400", "20")).toBe(
      "http://localhost:3400/whatsapp/contato?contato=20",
    )
    expect(
      crmImageEditorUrl("http://localhost:3400/", {
        contactId: "20",
        messageId: "30",
      }),
    ).toBe("http://localhost:3400/whatsapp/imagens?contato=20&mensagem=30")
  })
})

describe("takeOverAnsweredConversation", () => {
  const props = { conversation, userId: "7", workspaceId: "1" }

  it("pauses the robot and gives an unassigned conversation to the member", async () => {
    await takeOverAnsweredConversation(props)
    expect(service.setBotEnabledByIds).toHaveBeenCalledWith(
      expect.objectContaining({
        ids: ["10"],
        botEnabled: false,
        botPauseDuration: { unit: "days", amount: 7 },
      }),
    )
    expect(service.assignByContactIds).toHaveBeenCalledWith(
      expect.objectContaining({
        contactIds: ["20"],
        assignedId: "u_7",
        onlyFromAssignees: [null],
      }),
    )
  })

  it("keeps the assignee and a pause already running", async () => {
    await takeOverAnsweredConversation({
      ...props,
      conversation: {
        ...conversation,
        assignedUserId: "8",
        botEnabled: false,
        botResumeAt: inOneDay(),
      },
    })
    expect(service.setBotEnabledByIds).not.toHaveBeenCalled()
    expect(service.assignByContactIds).not.toHaveBeenCalled()
  })

  it("never fails a send that already happened", async () => {
    service.setBotEnabledByIds.mockRejectedValueOnce(new Error("down"))
    await expect(takeOverAnsweredConversation(props)).resolves.toBeUndefined()
    expect(loggerError).toHaveBeenCalled()
  })
})

describe("conversation states", () => {
  it("recognises the filters each tab sets", () => {
    for (const state of OFFICE_CONVERSATION_STATES) {
      expect(stateOfFilters(filtersOfState(state, ["1", "2"]))).toBe(state)
    }
  })

  it("shows no tab for another selection", () => {
    expect(stateOfFilters(filtersOfState(null, ["1"]))).toBeNull()
    expect(
      stateOfFilters({
        botCategory: "human",
        assignedIds: ["unassigned", "u_1"],
        resolution: undefined,
      }),
    ).toBeNull()
  })

  it("links to the conversations nobody is answering", () => {
    expect(inboxUrlOfState("9", "waiting", ["1"])).toBe(
      "/space/9/inbox?botCategory=human&assignedIds=unassigned",
    )
  })
})

describe("home page", () => {
  it("separates where contacts came from from their other tags", () => {
    const tags = [{ name: "Origem: Google Ads" }, { name: "Urgente" }]
    expect(splitOriginTags(tags)).toEqual({
      origins: [{ name: "Google Ads" }],
      others: [{ name: "Urgente" }],
    })
  })

  it("keeps the colour of a contact", () => {
    expect(toneOf("118475167")).toBe(toneOf("118475167"))
  })
})

describe("one-off reply", () => {
  it("covers only the next message of that conversation", () => {
    useOneOffReplyStore.getState().toggle("a")
    expect(takeOneOffReply("b", undefined)).toBe(false)
    expect(takeOneOffReply("a", undefined)).toBe(true)
    expect(takeOneOffReply("a", undefined)).toBe(false)
  })

  it("covers every part of a message with files", () => {
    useOneOffReplyStore.getState().toggle("a")
    expect(takeOneOffReply("a", "batch")).toBe(true)
    expect(takeOneOffReply("a", "batch")).toBe(true)
    expect(takeOneOffReply("a", "other")).toBe(false)
  })
})

describe("signature", () => {
  it("puts the sender's name on top, never breaking the bold", () => {
    expect(signedText("Bom dia", "Ricardo * Bessa")).toBe(
      "*Ricardo  Bessa:*\nBom dia",
    )
    expect(signedText("Bom dia", " ")).toBe("Bom dia")
  })
})

describe("progress of new contacts", () => {
  it("counts the robot's tags and leaves a missing one at zero", () => {
    expect(
      progressOf([{ id: "1", name: "Caso registrado", contacts: 4 }]),
    ).toEqual({
      started: { contacts: 0, tagId: null },
      registered: { contacts: 4, tagId: "1" },
      stopped: { contacts: 0, tagId: null },
    })
  })
})
