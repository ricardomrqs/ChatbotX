import { beforeEach, describe, expect, test, vi } from "vitest"

const repository = vi.hoisted(() => ({
  create: vi.fn(),
  listPaginated: vi.fn(),
  count: vi.fn(),
  findByIds: vi.fn(),
  updateWhileIn: vi.fn(),
  claimDue: vi.fn(),
  failInterrupted: vi.fn(),
}))
const conversations = vi.hoisted(() => ({
  findByOrFail: vi.fn(),
  resolveContactInboxForConversation: vi.fn(),
}))
const messages = vi.hoisted(() => ({
  assertManualSendWindowOpen: vi.fn(),
  createOutgoing: vi.fn(),
}))

vi.mock("@chatbotx.io/database/repositories", () => ({
  scheduledMessageRepository: repository,
}))
vi.mock("../src/conversation/service", () => ({
  conversationService: conversations,
}))
vi.mock("../src/conversation/member-scope", () => ({
  conversationMemberScope: {
    where: () => undefined,
    allows: (
      scope: { userId: string } | undefined,
      conversation: { assignedUserId: string | null },
    ) => !scope || conversation.assignedUserId === scope.userId,
  },
}))
vi.mock("../src/message/service", () => ({ messageService: messages }))
vi.mock("../src/base.service", () => ({ BaseService: class {} }))

const { messagingWindowClosedException } = await import("../src/errors")
const { scheduledMessageService } = await import(
  "../src/scheduled-message/service"
)

const NOW = new Date("2026-12-31T12:00:00Z")
const HOUR = 60 * 60 * 1000
const due = (over: Record<string, unknown> = {}) => ({
  id: "1",
  workspaceId: "w",
  conversationId: "c",
  createdById: "u",
  text: "Oi",
  sendAt: NOW,
  createdAt: new Date(NOW.getTime() - 5 * HOUR),
  cancelOnReply: false,
  ...over,
})
const outcome = () => repository.updateWhileIn.mock.calls[0]?.[0].set

beforeEach(() => {
  vi.resetAllMocks()
  repository.failInterrupted.mockResolvedValue(0)
  repository.updateWhileIn.mockResolvedValue([{ id: "1" }])
  conversations.findByOrFail.mockResolvedValue({ id: "c" })
  conversations.resolveContactInboxForConversation.mockResolvedValue({
    channel: "whatsapp",
    lastIncomingMessageAt: new Date(NOW.getTime() - HOUR),
  })
})

describe("sendDue", () => {
  test("sends a due message as the member who scheduled it", async () => {
    repository.claimDue.mockResolvedValue([due()])
    await scheduledMessageService.sendDue(NOW)
    expect(messages.createOutgoing).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        input: { text: "Oi" },
        sendFrom: "inbox",
        user: { id: "u" },
      }),
    )
    expect(outcome()).toMatchObject({ status: "sent", reason: null })
  })

  test("does not send one the server is more than three hours late for", async () => {
    repository.claimDue.mockResolvedValue([
      due({ sendAt: new Date(NOW.getTime() - 4 * HOUR) }),
    ])
    await scheduledMessageService.sendDue(NOW)
    expect(messages.createOutgoing).not.toHaveBeenCalled()
    expect(outcome()).toMatchObject({ status: "failed", reason: "tooLate" })
  })

  test("drops it when the contact wrote first and that was asked for", async () => {
    repository.claimDue.mockResolvedValue([due({ cancelOnReply: true })])
    await scheduledMessageService.sendDue(NOW)
    expect(messages.createOutgoing).not.toHaveBeenCalled()
    expect(outcome()).toMatchObject({ status: "cancelled", reason: "replied" })
  })

  test("says so when the messaging window closed", async () => {
    repository.claimDue.mockResolvedValue([due()])
    messages.assertManualSendWindowOpen.mockRejectedValue(
      messagingWindowClosedException("whatsapp"),
    )
    await scheduledMessageService.sendDue(NOW)
    expect(messages.createOutgoing).not.toHaveBeenCalled()
    expect(outcome()).toMatchObject({
      status: "failed",
      reason: "windowClosed",
    })
  })

  test("one failure does not stop the next message", async () => {
    repository.claimDue.mockResolvedValue([due(), due({ id: "2" })])
    messages.createOutgoing.mockRejectedValueOnce(new Error("boom"))
    await scheduledMessageService.sendDue(NOW)
    expect(
      repository.updateWhileIn.mock.calls.map(([call]) => call.set.status),
    ).toEqual(["failed", "sent"])
  })
})

describe("changes", () => {
  test("refuses a time that has passed", async () => {
    await expect(
      scheduledMessageService.create({
        workspaceId: "w",
        conversationId: "c",
        text: "Oi",
        sendAt: new Date(Date.now() - 1000),
        createdById: "u",
      }),
    ).rejects.toThrow("sendAt")
    expect(repository.create).not.toHaveBeenCalled()
  })

  test("cancels only messages of conversations the member may see", async () => {
    repository.findByIds.mockResolvedValue([
      { id: "1", conversation: { assignedUserId: "me" } },
      { id: "2", conversation: { assignedUserId: "other" } },
    ])
    await scheduledMessageService.cancel({
      workspaceId: "w",
      ids: ["1", "2"],
      scope: { chatScope: "assigned", teamIds: [], userId: "me" },
    })
    expect(repository.updateWhileIn).toHaveBeenCalledWith(
      expect.objectContaining({ ids: ["1"], from: ["pending"] }),
    )
  })
})
