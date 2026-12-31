import { afterEach, beforeEach, expect, test, vi } from "vitest"

const reads = vi.hoisted(() => ({
  countNewContacts: vi.fn(async () => 3),
  countNewContactsByTag: vi.fn(async () => []),
  countNewItemsByPipeline: vi.fn(async () => [
    { id: "9", name: "New cases", items: 2 },
  ]),
}))

vi.mock("@chatbotx.io/database/repositories", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@chatbotx.io/database/repositories")
  >()),
  ...reads,
}))

const { getConversationDaySummary } = await import(
  "../src/conversation/day-summary"
)

const summarise = (day: string) =>
  getConversationDaySummary({
    workspaceId: "1",
    timezone: "America/Sao_Paulo",
    day,
  })

beforeEach(() => {
  vi.clearAllMocks()
  // Still 31 December in the workspace, already 1 January in UTC.
  vi.useFakeTimers({ now: new Date("2027-01-01T01:30:00Z") })
})

afterEach(() => {
  vi.useRealTimers()
})

test.each([
  ["today", "2026-12-31", "2026-12-31T03:00:00Z", "2027-01-01T03:00:00Z"],
  ["yesterday", "2026-12-30", "2026-12-30T03:00:00Z", "2026-12-31T03:00:00Z"],
  ["2026-02-28", "2026-02-28", "2026-02-28T03:00:00Z", "2026-03-01T03:00:00Z"],
])("%s covers one day of the workspace", async (day, date, since, until) => {
  await expect(summarise(day)).resolves.toEqual({
    date,
    newContacts: 3,
    tags: [],
    pipelines: [{ id: "9", name: "New cases", items: 2 }],
  })
  for (const read of Object.values(reads)) {
    expect(read).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: "1",
        since: new Date(since),
        until: new Date(until),
      }),
    )
  }
})
