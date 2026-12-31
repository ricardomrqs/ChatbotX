import {
  type ConversationOverviewCounts,
  type ConversationOverviewTag,
  countConversationsByResponder,
  countNewContactsByTag,
} from "@chatbotx.io/database/repositories"
import {
  type ConversationMemberScope,
  conversationMemberScope,
} from "./member-scope"

const DAY_MS = 86_400_000
const MAX_TAGS = 50

export type ConversationOverview = {
  /** Length of the period `newContacts` and `tags` cover. */
  days: number
  counts: ConversationOverviewCounts
  tags: ConversationOverviewTag[]
}

/**
 * How the workspace's conversations stand now (with the bot, with someone,
 * waiting for someone) and who arrived in the last `days`, by tag.
 */
export const getConversationOverview = async ({
  days,
  scope,
  workspaceId,
}: {
  workspaceId: string
  days: number
  /** `undefined` for a workspace-level caller. */
  scope?: ConversationMemberScope
}): Promise<ConversationOverview> => {
  const input = {
    workspaceId,
    since: new Date(Date.now() - days * DAY_MS),
    scope: conversationMemberScope.sqlWhere(scope),
  }
  const [counts, tags] = await Promise.all([
    countConversationsByResponder(input),
    countNewContactsByTag({ ...input, limit: MAX_TAGS }),
  ])
  return { days, counts, tags }
}
