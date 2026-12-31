import {
  scheduledMessageReasons,
  scheduledMessageStatuses,
} from "@chatbotx.io/database/partials"
import { zodBigintAsString } from "@chatbotx.io/utils"
import z from "zod"

const MAX_TEXT_LENGTH = 4096
const MAX_IDS = 100
const MAX_PER_PAGE = 100

const text = z
  .string()
  .trim()
  .min(1)
  .max(MAX_TEXT_LENGTH)
  .describe("The text to send.")
const sendAt = z.coerce
  .date()
  .describe("When to send it (ISO 8601 with offset), within the next year.")
const cancelOnReply = z
  .boolean()
  .describe("Drop the message if the contact writes before it is sent.")
const ids = z.array(zodBigintAsString()).min(1).max(MAX_IDS)
const workspace = z.object({ workspaceId: zodBigintAsString() })

export const createScheduledMessageRequest = z.object({
  conversationId: zodBigintAsString().describe(
    "Conversation id, from `conversations.list` or `contacts.get`.",
  ),
  text,
  sendAt,
  cancelOnReply: cancelOnReply.default(false),
})

export const updateScheduledMessageRequest = z.object({
  id: zodBigintAsString().describe(
    "Scheduled message id, from `scheduledMessages.list`.",
  ),
  text: text.optional(),
  sendAt: sendAt.optional(),
  cancelOnReply: cancelOnReply.optional(),
})

export const cancelScheduledMessagesRequest = z.object({
  ids: ids.describe("Scheduled message ids, from `scheduledMessages.list`."),
})

const statusList = z
  .preprocess(
    (value) => (typeof value === "string" ? value.split(",") : value),
    z.array(scheduledMessageStatuses),
  )
  .optional()

export const listScheduledMessagesRequest = z.object({
  status: statusList.describe(
    "Only these statuses, comma-separated. Omit for all of them.",
  ),
  conversationId: zodBigintAsString()
    .optional()
    .describe("Only messages scheduled in this conversation."),
  page: z.coerce
    .number()
    .int()
    .min(1)
    .default(1)
    .describe("Page number, starting at 1."),
  perPage: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PER_PAGE)
    .default(50)
    .describe("Messages per page."),
})

export const createScheduledMessagePrivateRequest =
  createScheduledMessageRequest.and(workspace)
export const updateScheduledMessagePrivateRequest =
  updateScheduledMessageRequest.and(workspace)
export const cancelScheduledMessagesPrivateRequest =
  cancelScheduledMessagesRequest.and(workspace)
export const listScheduledMessagesPrivateRequest =
  listScheduledMessagesRequest.and(workspace)

export const scheduledMessageResource = z.object({
  id: z.string(),
  conversationId: z.string(),
  text: z.string(),
  sendAt: z.date(),
  cancelOnReply: z.boolean(),
  status: scheduledMessageStatuses,
  reason: scheduledMessageReasons
    .nullable()
    .describe(
      "Why it was not sent: `windowClosed` (the channel's messaging window closed), `tooLate` (the server was off), `replied` (the contact wrote first), `interrupted` (it may or may not have gone) or `unknown`.",
    ),
  finishedAt: z.date().nullable(),
  createdAt: z.date(),
})

export const listedScheduledMessageResource = scheduledMessageResource.extend({
  createdBy: z
    .object({ id: z.string(), name: z.string().nullable() })
    .nullable(),
  conversation: z.object({
    contact: z.object({
      id: z.string(),
      firstName: z.string().nullable(),
      lastName: z.string().nullable(),
    }),
  }),
})
export type ListedScheduledMessage = z.infer<
  typeof listedScheduledMessageResource
>

export const listScheduledMessagesResponse = z.object({
  data: z.array(listedScheduledMessageResource),
  total: z.number().int(),
  pageCount: z.number().int(),
})

export const cancelScheduledMessagesResponse = z.object({
  cancelledIds: z
    .array(z.string())
    .describe("The ones cancelled now; the others were no longer waiting."),
})
