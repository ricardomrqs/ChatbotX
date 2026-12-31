import { zodBigintAsString } from "@chatbotx.io/utils"
import z from "zod"

const MAX_REASON_LENGTH = 60
const MAX_CLOSED_AT_ONCE = 100
const IDLE_DEFAULT_DAYS = 7
const IDLE_MAX_DAYS = 365
const IDLE_DEFAULT_ROWS = 20
const IDLE_MAX_ROWS = 100

export const closeReason = z
  .string()
  .trim()
  .min(1)
  .max(MAX_REASON_LENGTH)
  .describe(
    "Why the conversation ended. Get the workspace's reasons from `conversations.listCloseReasons`; a new one is added to them.",
  )

export const closeConversationsRequest = z.object({
  ids: z.array(zodBigintAsString()).min(1).max(MAX_CLOSED_AT_ONCE),
  reason: closeReason,
})

export const closeReasonsPrivateRequest = z.object({
  workspaceId: zodBigintAsString(),
})

export const closeReasonsResponse = z.object({
  reasons: z
    .array(z.string())
    .describe("The workspace's reasons, in alphabetical order (up to 50)."),
})

export const idleConversationsRequest = z.object({
  days: z.coerce
    .number()
    .int()
    .min(1)
    .max(IDLE_MAX_DAYS)
    .default(IDLE_DEFAULT_DAYS)
    .describe("Days without any message or other activity."),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(IDLE_MAX_ROWS)
    .default(IDLE_DEFAULT_ROWS)
    .describe("Most conversations to return; `total` counts them all."),
})

export const idleConversationsResponse = z.object({
  total: z.number().int().describe("Every idle open conversation."),
  conversations: z.array(
    z.object({
      id: z.string(),
      contactId: z.string(),
      fullName: z.string().nullable(),
      phoneNumber: z.string().nullable(),
      email: z.string().nullable(),
      lastActivityAt: z.date(),
    }),
  ),
})

export type IdleConversationsResource = z.infer<
  typeof idleConversationsResponse
>
