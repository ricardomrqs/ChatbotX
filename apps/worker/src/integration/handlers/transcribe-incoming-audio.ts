import { uploader } from "@chatbotx.io/filesystem"
import type { IncomingMessage } from "@chatbotx.io/sdk"
import ky from "ky"
import { z } from "zod"
import { env } from "../../env"
import { logger } from "../../lib/logger"

/** Longest wait before the message is stored without its transcription. */
const TRANSCRIPTION_TIMEOUT_MS = 120_000
const MAX_AUDIO_BYTES = 25 * 1024 * 1024

const transcriptionResponse = z.object({ text: z.string() })

const SENTENCE_END = /[.!?]/g

/** A one-sentence answer ("Maria Souza.") is a value, not prose: no final dot. */
const withoutLoneFinalDot = (text: string): string =>
  text.endsWith(".") && text.match(SENTENCE_END)?.length === 1
    ? text.slice(0, -1)
    : text

/** Set on a message whose text is what was heard in its audio, not typed. */
export const isTranscribedMessage = (
  message: Pick<IncomingMessage, "contentAttributes"> | null | undefined,
): boolean =>
  (message?.contentAttributes as { transcription?: unknown } | undefined)
    ?.transcription === true

/**
 * Turns a contact's voice message into text through the server at
 * `AUDIO_TRANSCRIPTION_URL` (unset = off), so everything that reads a typed
 * message (pending questions, Keywords, AI, API) also understands it. The
 * audio stays attached. Best effort: any failure stores the message as it came.
 */
export async function transcribeIncomingAudio<
  T extends IncomingMessage | null | undefined,
>(message: T): Promise<T> {
  const url = env.AUDIO_TRANSCRIPTION_URL
  const audio = message?.attachments?.[0]
  if (
    !(url && message && audio) ||
    message.attachments?.length !== 1 ||
    audio.fileType !== "audio" ||
    audio.size > MAX_AUDIO_BYTES ||
    message.messageType !== "incoming" ||
    message.type === "comment" ||
    message.text
  ) {
    return message
  }

  try {
    const body = await uploader.getObject(audio.originPath)
    const { text } = transcriptionResponse.parse(
      await ky
        .post(url, {
          body: new Uint8Array(body),
          retry: 0,
          timeout: TRANSCRIPTION_TIMEOUT_MS,
        })
        .json(),
    )
    if (!text.trim()) {
      return message
    }
    return {
      ...message,
      text: withoutLoneFinalDot(text.trim()),
      contentAttributes: { ...message.contentAttributes, transcription: true },
    }
  } catch (error) {
    logger.warn(
      { err: error, sourceId: message.sourceId },
      "Audio transcription failed; the message is stored without it",
    )
    return message
  }
}
