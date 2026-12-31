import "server-only"

import {
  conversationAssigneeId,
  conversationService,
} from "@chatbotx.io/business"
import { z } from "zod"
import { isConversationActive } from "@/features/conversations/utils/bot-state"
import { logger } from "@/lib/log"
import { MEMBER_RESPONDS_BOT_PAUSE } from "./responder"

/** Builder-only fields of a send from the office Inbox; the action strips them. */
export const officeSendMarker = z.object({
  /** Leaves the conversation with who has it. */
  isOneOffReply: z.literal(true).optional(),
  /** Starts the text with the sender's name. */
  isSigned: z.literal(true).optional(),
})

/** The text with its sender's name on top, in WhatsApp's bold. */
export const signedText = (text: string, name: string): string => {
  // A `*` in the name would end the bold early.
  const signer = name.replaceAll("*", "").trim()
  return signer && text.trim() ? `*${signer}:*\n${text}` : text
}

type AnsweredConversation = Parameters<typeof conversationAssigneeId>[0] &
  Parameters<typeof isConversationActive>[0] & { id: string; contactId: string }

/**
 * A member answered from the office Inbox: the robot stops answering this
 * conversation, and a conversation nobody had becomes theirs. The message is
 * already on its way, so a failure here is logged and never undoes the send.
 */
export const takeOverAnsweredConversation = async ({
  conversation,
  userId,
  workspaceId,
}: {
  conversation: AnsweredConversation
  userId: string
  workspaceId: string
}): Promise<void> => {
  try {
    if (isConversationActive(conversation)) {
      await conversationService.setBotEnabledByIds({
        workspaceId,
        ids: [conversation.id],
        botEnabled: false,
        botPauseReason: "manual",
        botPauseDuration: MEMBER_RESPONDS_BOT_PAUSE,
        userId,
        triggerContext: {
          triggerSource: "api",
          triggerHandler: "takeOverAnsweredConversation",
          triggerType: "conversation_transferred_to_human",
        },
      })
    }
    if (conversationAssigneeId(conversation) === null) {
      await conversationService.assignByContactIds({
        workspaceId,
        contactIds: [conversation.contactId],
        assignedId: `u_${userId}`,
        assignedBy: userId,
        // Someone else may have taken it since it was read.
        onlyFromAssignees: [null],
        triggerContext: {
          triggerSource: "api",
          triggerHandler: "takeOverAnsweredConversation",
        },
      })
    }
  } catch (err) {
    logger.error(
      { err, workspaceId, conversationId: conversation.id },
      "Office inbox: failed to hand the answered conversation to the member",
    )
  }
}
