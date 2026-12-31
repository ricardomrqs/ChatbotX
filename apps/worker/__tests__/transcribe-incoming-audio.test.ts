import type { IncomingMessage } from "@chatbotx.io/sdk"
import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  env: {
    AUDIO_TRANSCRIPTION_URL: "http://127.0.0.1:9400" as string | undefined,
  },
  getObject: vi.fn(),
  json: vi.fn(),
  post: vi.fn(),
}))
vi.mock("../src/env", () => ({ env: mocks.env }))
vi.mock("../src/lib/logger", () => ({ logger: { warn: vi.fn() } }))
vi.mock("@chatbotx.io/filesystem", () => ({
  uploader: { getObject: mocks.getObject },
}))
vi.mock("ky", () => ({ default: { post: mocks.post } }))

const { isTranscribedMessage, transcribeIncomingAudio } = await import(
  "../src/integration/handlers/transcribe-incoming-audio"
)

const voice = (over: Partial<IncomingMessage> = {}): IncomingMessage => ({
  sourceId: "m1",
  messageType: "incoming",
  contentType: "text",
  attachments: [
    {
      sourceId: "a1",
      fileType: "audio",
      mimeType: "audio/ogg",
      originPath: "w/1/a",
      size: 10,
    },
  ],
  ...over,
})

describe("transcribeIncomingAudio", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.env.AUDIO_TRANSCRIPTION_URL = "http://127.0.0.1:9400"
    mocks.getObject.mockResolvedValue(Buffer.from("audio"))
    mocks.json.mockResolvedValue({ text: " Fui demitida. " })
    mocks.post.mockReturnValue({ json: mocks.json })
  })

  test("keeps the punctuation of a longer message", async () => {
    mocks.json.mockResolvedValueOnce({
      text: "Fui demitida. Preciso de ajuda.",
    })
    expect((await transcribeIncomingAudio(voice())).text).toBe(
      "Fui demitida. Preciso de ajuda.",
    )
  })

  test("adds the heard text and keeps the audio", async () => {
    const result = await transcribeIncomingAudio(voice())
    expect(result.text).toBe("Fui demitida")
    expect(result.attachments).toHaveLength(1)
    expect(isTranscribedMessage(result)).toBe(true)
    expect(mocks.getObject).toHaveBeenCalledWith("w/1/a")
  })

  test.each([
    ["typed text", voice({ text: "oi" })],
    ["the business's own audio", voice({ messageType: "outgoing" })],
    ["a comment", voice({ type: "comment" })],
    ["no attachment", voice({ attachments: [] })],
  ])("leaves %s alone", async (_name, message) => {
    expect(await transcribeIncomingAudio(message)).toBe(message)
    expect(mocks.post).not.toHaveBeenCalled()
  })

  test("is off without a server", async () => {
    mocks.env.AUDIO_TRANSCRIPTION_URL = undefined
    const message = voice()
    expect(await transcribeIncomingAudio(message)).toBe(message)
  })

  test("stores the message as it came when transcription fails or hears nothing", async () => {
    const message = voice()
    mocks.json.mockRejectedValueOnce(new Error("down"))
    expect(await transcribeIncomingAudio(message)).toBe(message)
    mocks.json.mockResolvedValueOnce({ text: " " })
    expect(await transcribeIncomingAudio(message)).toBe(message)
  })
})
