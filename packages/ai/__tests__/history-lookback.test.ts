import { afterEach, describe, expect, test, vi } from "vitest"

const HOUR_MS = 60 * 60 * 1000

const lookback = async (value: string | undefined) => {
  vi.resetModules()
  vi.stubEnv("AI_HISTORY_LOOKBACK_HOURS", value)
  return (await import("../src/constants")).AI_MESSAGE_HISTORY_LOOKBACK_MS
}

describe("AI_MESSAGE_HISTORY_LOOKBACK_MS", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test("reads the configured number of hours", async () => {
    expect(await lookback("12")).toBe(12 * HOUR_MS)
  })

  test.each([
    undefined,
    "",
    "0",
    "-1",
    "abc",
  ])("keeps one year for %s", async (value) => {
    expect(await lookback(value)).toBe(365 * 24 * HOUR_MS)
  })
})
