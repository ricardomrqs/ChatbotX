import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import type { WhatsappAuthValue } from "../src/schema"

const auth = {
  clientSecret: "s",
  tokens: { accessToken: "t" },
} as WhatsappAuthValue

const calledUrl = async (): Promise<string> => {
  const fetchMock = vi.fn((_url: string) =>
    Promise.resolve(Response.json({ id: "1" })),
  )
  vi.stubGlobal("fetch", fetchMock)
  const { getWhatsappClient } = await import("../src/client")
  await getWhatsappClient(auth).retrieveMedia("55")
  return fetchMock.mock.calls[0][0]
}

describe("WHATSAPP_GRAPH_URL", () => {
  beforeEach(() => {
    vi.resetModules()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  test("calls Meta when it is not set", async () => {
    vi.stubEnv("WHATSAPP_GRAPH_URL", "")
    expect(await calledUrl()).toContain("https://graph.facebook.com/v23.0/55")
  })

  test("moves the SDK's own calls to the configured server", async () => {
    vi.stubEnv("WHATSAPP_GRAPH_URL", "http://127.0.0.1:9200")
    expect(await calledUrl()).toContain("http://127.0.0.1:9200/v23.0/55")
  })
})
