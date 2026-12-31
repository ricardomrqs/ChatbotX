import { beforeEach, describe, expect, test, vi } from "vitest"

const { countConversationsByResponder, countNewContactsByTag } = vi.hoisted(
  () => ({
    countConversationsByResponder: vi.fn(),
    countNewContactsByTag: vi.fn(),
  }),
)

vi.mock("@chatbotx.io/database/repositories", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@chatbotx.io/database/repositories")
  >()),
  countConversationsByResponder,
  countNewContactsByTag,
}))

const { getConversationOverview } = await import("../src/conversation/overview")

const counts = {
  bot: 1,
  assigned: 2,
  waiting: 3,
  archived: 4,
  newContacts: 5,
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ now: new Date("2027-01-31T12:00:00Z") })
  countConversationsByResponder.mockResolvedValue(counts)
  countNewContactsByTag.mockResolvedValue([])
})

describe("getConversationOverview", () => {
  test("reads the workspace's counts since the start of the period", async () => {
    await expect(
      getConversationOverview({ workspaceId: "1", days: 30 }),
    ).resolves.toEqual({ days: 30, counts, tags: [] })
    const since = new Date("2027-01-01T12:00:00Z")
    for (const read of [countConversationsByResponder, countNewContactsByTag]) {
      expect(read).toHaveBeenCalledWith(
        expect.objectContaining({ workspaceId: "1", since, scope: undefined }),
      )
    }
  })

  test("limits a member to the conversations they can open", async () => {
    await getConversationOverview({
      workspaceId: "1",
      days: 30,
      scope: { userId: "7", teamIds: [] } as never,
    })
    expect(countConversationsByResponder.mock.calls[0]?.[0].scope).toBeDefined()
  })
})
