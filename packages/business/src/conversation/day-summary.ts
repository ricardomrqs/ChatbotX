import {
  type ConversationDayPipeline,
  type ConversationOverviewTag,
  countNewContacts,
  countNewContactsByTag,
  countNewItemsByPipeline,
} from "@chatbotx.io/database/repositories"
import { addDays, format, parseISO } from "date-fns"
import { localDateOf, localDayStart } from "../conversions/local-days"
import {
  type ConversationMemberScope,
  conversationMemberScope,
} from "./member-scope"

const MAX_TAGS = 50
const DATE = "yyyy-MM-dd"

/** The calendar day `offset` days from `date` (`YYYY-MM-DD`). */
const shiftDate = (date: string, offset: number): string =>
  format(addDays(parseISO(date), offset), DATE)

export type ConversationDaySummary = {
  /** The day, `YYYY-MM-DD`, in the workspace's timezone. */
  date: string
  newContacts: number
  tags: ConversationOverviewTag[]
  pipelines: ConversationDayPipeline[]
}

/** Who arrived on one day of the workspace, and what entered its pipelines that day. */
export const getConversationDaySummary = async ({
  day,
  scope,
  timezone,
  workspaceId,
}: {
  workspaceId: string
  timezone: string
  /** A date (`YYYY-MM-DD`), or the current or previous day of the workspace. */
  day: "today" | "yesterday" | (string & {})
  /** `undefined` for a workspace-level caller. */
  scope?: ConversationMemberScope
}): Promise<ConversationDaySummary> => {
  const today = localDateOf(new Date(), timezone)
  const date =
    { today, yesterday: shiftDate(today, -1) }[day as "today" | "yesterday"] ??
    day
  const input = {
    workspaceId,
    since: localDayStart(date, timezone),
    until: localDayStart(shiftDate(date, 1), timezone),
    scope: conversationMemberScope.sqlWhere(scope),
  }
  const [newContacts, tags, pipelines] = await Promise.all([
    countNewContacts(input),
    countNewContactsByTag({ ...input, limit: MAX_TAGS }),
    countNewItemsByPipeline(input),
  ])
  return { date, newContacts, tags, pipelines }
}
