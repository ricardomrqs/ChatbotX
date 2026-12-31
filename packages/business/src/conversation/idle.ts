import {
  type IdleConversation,
  listIdleConversations,
} from "@chatbotx.io/database/repositories"
import {
  type ConversationMemberScope,
  conversationMemberScope,
} from "./member-scope"

const DAY_MS = 86_400_000

/** Open conversations nobody wrote in for `days`, the longest idle first. */
export const getIdleConversations = async ({
  days,
  includeEmailAndPhone = true,
  limit,
  scope,
  workspaceId,
}: {
  workspaceId: string
  days: number
  limit: number
  /** False for a member who may not see contact details. */
  includeEmailAndPhone?: boolean
  /** `undefined` for a workspace-level caller. */
  scope?: ConversationMemberScope
}): Promise<{ total: number; conversations: IdleConversation[] }> => {
  const { conversations, total } = await listIdleConversations({
    workspaceId,
    before: new Date(Date.now() - days * DAY_MS),
    limit,
    scope: conversationMemberScope.sqlWhere(scope),
  })
  return {
    total,
    conversations: includeEmailAndPhone
      ? conversations
      : conversations.map((conversation) => ({
          ...conversation,
          email: null,
          phoneNumber: null,
        })),
  }
}
