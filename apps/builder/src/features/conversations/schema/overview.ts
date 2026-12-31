import { zodBigintAsString } from "@chatbotx.io/utils"
import z from "zod"

export const CONVERSATION_OVERVIEW_DEFAULT_DAYS = 30
const MAX_DAYS = 365

export const conversationOverviewRequest = z.object({
  days: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_DAYS)
    .default(CONVERSATION_OVERVIEW_DEFAULT_DAYS)
    .describe(
      "Length in days, up to now, of the period of `newContacts` and `tags`.",
    ),
})

export const conversationOverviewPrivateRequest =
  conversationOverviewRequest.extend({ workspaceId: zodBigintAsString() })

export const conversationOverviewResponse = z.object({
  days: z.number().int(),
  counts: z.object({
    bot: z.number().int().describe("Open conversations the bot answers."),
    assigned: z
      .number()
      .int()
      .describe("Open, bot off, assigned to a member or an inbox team."),
    waiting: z
      .number()
      .int()
      .describe("Open, bot off and assigned to nobody: someone has to answer."),
    archived: z.number().int(),
    newContacts: z
      .number()
      .int()
      .describe("Contacts whose conversation started in the period."),
  }),
  tags: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        color: z.string().nullable(),
        contacts: z.number().int(),
      }),
    )
    .describe("Tags of the period's new contacts, most used first (up to 50)."),
})

export type ConversationOverviewResource = z.infer<
  typeof conversationOverviewResponse
>
