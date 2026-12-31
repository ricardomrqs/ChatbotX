import type { BotPauseDuration } from "@chatbotx.io/utils/conversation"
import type { ListConversationItemResource } from "@/features/conversations/schema/resource"
import { isConversationActive } from "@/features/conversations/utils/bot-state"

/** Same length as the pause after a reply typed on the office's phone. */
export const MEMBER_RESPONDS_BOT_PAUSE = {
  unit: "days",
  amount: 7,
} as const satisfies BotPauseDuration

export type Responder =
  | { kind: "robot" }
  | { kind: "member"; userId: string; name: string | null }
  | { kind: "nobody" }

/** Who answers the conversation now. A running bot answers, whoever is assigned. */
export const responderOf = (
  conversation: Pick<
    ListConversationItemResource,
    "botEnabled" | "botResumeAt" | "assignedUserId" | "assignedUser"
  >,
  memberNameById: ReadonlyMap<string, string>,
): Responder => {
  if (isConversationActive(conversation)) {
    return { kind: "robot" }
  }
  const userId = conversation.assignedUserId
  if (!userId) {
    return { kind: "nobody" }
  }
  return {
    kind: "member",
    userId,
    name: conversation.assignedUser?.name ?? memberNameById.get(userId) ?? null,
  }
}
