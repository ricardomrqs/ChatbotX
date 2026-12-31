import { tagService } from "../tag/service"
import { conversationService } from "./service"
import type { TriggerContext } from "./trigger-context"

/** Starts the contact tag that says how the last conversation ended. */
export const CLOSE_REASON_TAG_PREFIX = "Encerrada: "

/** Most reasons a workspace lists; a longer list is no longer a choice. */
const MAX_REASONS = 50

/** The workspace's reasons to close a conversation, without the prefix. */
export const listConversationCloseReasons = async ({
  workspaceId,
}: {
  workspaceId: string
}): Promise<string[]> => {
  const { data } = await tagService.listOptions({
    workspaceId,
    name: CLOSE_REASON_TAG_PREFIX,
    page: 1,
    perPage: MAX_REASONS,
  })
  return data.flatMap(({ name }) =>
    name.startsWith(CLOSE_REASON_TAG_PREFIX)
      ? [name.slice(CLOSE_REASON_TAG_PREFIX.length)]
      : [],
  )
}

/**
 * Ends conversations: the contact gets the reason as its only
 * `CLOSE_REASON_TAG_PREFIX` tag, the bot answers again and the conversation is
 * archived. The assignee stays, so when the contact writes again and the bot
 * hands over, the conversation goes to whoever answered before.
 */
export const closeConversations = async ({
  ids,
  reason,
  triggerHandler,
  userId,
  workspaceId,
}: {
  workspaceId: string
  /** The caller must have checked that these can be reached. */
  ids: string[]
  reason: string
  userId?: string
  triggerHandler: string
}): Promise<void> => {
  const conversations = await conversationService.findManyByIds({
    workspaceId,
    ids,
  })
  if (conversations.length === 0) {
    return
  }
  const contactIds = [...new Set(conversations.map((item) => item.contactId))]
  const others = (await listConversationCloseReasons({ workspaceId })).filter(
    (item) => item !== reason,
  )
  await tagService.detachByNamesFromContacts({
    workspaceId,
    contactIds,
    names: others.map((item) => `${CLOSE_REASON_TAG_PREFIX}${item}`),
  })
  await tagService.attachByNamesToContacts({
    workspaceId,
    contactIds,
    names: [`${CLOSE_REASON_TAG_PREFIX}${reason}`],
  })
  const change = {
    workspaceId,
    ids: conversations.map(({ id }) => id),
    userId,
  }
  const contextOf = (triggerType: string): TriggerContext => ({
    triggerSource: "api",
    triggerHandler,
    triggerType,
  })
  await conversationService.setBotEnabledByIds({
    ...change,
    botEnabled: true,
    triggerContext: contextOf("conversation_transferred_to_bot"),
  })
  // Last, so a failure above leaves the conversation where it can be retried.
  await conversationService.archiveByIds({
    ...change,
    triggerContext: contextOf("conversation_archived"),
  })
}
