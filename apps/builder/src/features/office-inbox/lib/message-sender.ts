import {
  resolveMessageAuthorUserId,
  senderTypes,
} from "@chatbotx.io/database/partials"
import type { MessageResource } from "@/features/messages/schema/resource"

export type MessageSender =
  | { kind: "bot" }
  | { kind: "member"; userId: string }
  /** Typed on the office's phone, which reports no name. */
  | { kind: "phone" }
  /** Sent by another program through the public API (the CRM). */
  | { kind: "api" }

/** Who wrote an outgoing message, for the team only; null for any other. */
export const messageSenderOf = (
  message: Pick<
    MessageResource,
    "messageType" | "senderType" | "senderId" | "contentAttributes"
  >,
): MessageSender | null => {
  if (message.messageType !== "outgoing") {
    return null
  }
  const userId = resolveMessageAuthorUserId(message)
  if (userId) {
    return { kind: "member", userId }
  }
  switch (message.senderType) {
    case senderTypes.enum.bot:
      return { kind: "bot" }
    case senderTypes.enum.user:
      return { kind: "phone" }
    case senderTypes.enum.api:
      return { kind: "api" }
    default:
      return null
  }
}

/** Whether the text is the automatic transcript of the message's audio. */
export const isAudioTranscript = (contentAttributes: unknown): boolean =>
  typeof contentAttributes === "object" &&
  contentAttributes !== null &&
  "transcription" in contentAttributes &&
  contentAttributes.transcription === true
