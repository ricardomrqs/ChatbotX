import { beforeEach, expect, test, vi } from "vitest"

const calls = vi.hoisted(() => [] as string[])
const tagService = vi.hoisted(() => ({
  listOptions: vi.fn(),
  detachByNamesFromContacts: vi.fn(),
  attachByNamesToContacts: vi.fn(),
}))
const conversationService = vi.hoisted(() => ({
  findManyByIds: vi.fn(),
  setBotEnabledByIds: vi.fn(),
  archiveByIds: vi.fn(),
}))
vi.mock("../src/tag/service", () => ({ tagService }))
vi.mock("../src/conversation/service", () => ({ conversationService }))

const { closeConversations, listConversationCloseReasons } = await import(
  "../src/conversation/close"
)

const close = () =>
  closeConversations({
    workspaceId: "1",
    ids: ["10", "11"],
    reason: "Virou cliente",
    userId: "7",
    triggerHandler: "test",
  })

beforeEach(() => {
  vi.clearAllMocks()
  calls.length = 0
  for (const [name, fn] of Object.entries({
    ...tagService,
    ...conversationService,
  })) {
    fn.mockImplementation(async () => {
      calls.push(name)
    })
  }
  tagService.listOptions.mockResolvedValue({
    data: [
      { name: "Encerrada: Sem resposta" },
      { name: "Encerrada: Virou cliente" },
      { name: "Não Encerrada: outra" },
    ],
  })
  conversationService.findManyByIds.mockResolvedValue([
    { id: "10", contactId: "20" },
    { id: "11", contactId: "20" },
  ])
})

test("lists only the tags that start with the prefix, without it", async () => {
  await expect(
    listConversationCloseReasons({ workspaceId: "1" }),
  ).resolves.toEqual(["Sem resposta", "Virou cliente"])
})

test("replaces the earlier reason, gives the bot back and archives last", async () => {
  await close()

  expect(tagService.detachByNamesFromContacts).toHaveBeenCalledWith({
    workspaceId: "1",
    contactIds: ["20"],
    names: ["Encerrada: Sem resposta"],
  })
  expect(tagService.attachByNamesToContacts).toHaveBeenCalledWith({
    workspaceId: "1",
    contactIds: ["20"],
    names: ["Encerrada: Virou cliente"],
  })
  expect(conversationService.setBotEnabledByIds).toHaveBeenCalledWith(
    expect.objectContaining({ ids: ["10", "11"], botEnabled: true }),
  )
  expect(calls.at(-1)).toBe("archiveByIds")
})

test("does nothing when no conversation belongs to the workspace", async () => {
  conversationService.findManyByIds.mockResolvedValue([])
  await close()
  expect(tagService.attachByNamesToContacts).not.toHaveBeenCalled()
  expect(conversationService.archiveByIds).not.toHaveBeenCalled()
})
