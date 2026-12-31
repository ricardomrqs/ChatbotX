"use client"

import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { toast } from "sonner"
import { useChatStore } from "@/features/chat/store/chat-store-provider"
import { assignConversationAction } from "@/features/conversations/actions/assign-conversation.action"
import { disableBotAction } from "@/features/conversations/actions/disable-bot.action"
import { enableBotAction } from "@/features/conversations/actions/enable-bot.action"
import { useCacheBotStates } from "@/features/conversations/hooks/use-cache-bot-states"
import type { ListConversationItemResource } from "@/features/conversations/schema/resource"
import { useWorkspaceId } from "@/hooks/routing"
import { MEMBER_RESPONDS_BOT_PAUSE } from "./lib/responder"

/**
 * Changes who answers a conversation: the robot (the bot is on and nobody is
 * assigned) or a person (assigned, and the bot paused so the two never answer
 * together).
 */
export function useResponder(conversation: ListConversationItemResource) {
  const t = useTranslations("officeInbox")
  const workspaceId = useWorkspaceId()
  const updateConversation = useChatStore((state) => state.updateConversation)
  const cacheBotStates = useCacheBotStates()
  const assign = useAction(assignConversationAction.bind(null, workspaceId))
  const pause = useAction(disableBotAction.bind(null, workspaceId))
  const resume = useAction(enableBotAction.bind(null, workspaceId))

  const fail = (serverError?: string) =>
    toast.error(serverError ?? t("responderError"))

  const assignTo = async (userId: string | null): Promise<boolean> => {
    const result = await assign.executeAsync({
      contactIds: [conversation.contactId],
      assignedId: userId ? `u_${userId}` : null,
    })
    if (!result || result.serverError || result.validationErrors) {
      fail(result?.serverError)
      return false
    }
    updateConversation(conversation.id, {
      assignedUserId: userId,
      assignedUser: null,
      assignedInboxTeamId: null,
      assignedInboxTeam: null,
    })
    return true
  }

  // The bot stops first: if the assignment then fails, nobody is answered twice.
  const chooseMember = async (userId: string) => {
    const paused = await pause.executeAsync({
      ids: [conversation.id],
      botPauseDuration: MEMBER_RESPONDS_BOT_PAUSE,
    })
    if (!paused?.data) {
      fail(paused?.serverError)
      return
    }
    cacheBotStates(paused.data)
    await assignTo(userId)
  }

  const chooseRobot = async () => {
    if (conversation.assignedUserId || conversation.assignedInboxTeamId) {
      const isUnassigned = await assignTo(null)
      if (!isUnassigned) {
        return
      }
    }
    const resumed = await resume.executeAsync({ ids: [conversation.id] })
    if (!resumed || resumed.serverError || resumed.validationErrors) {
      fail(resumed?.serverError)
      return
    }
    updateConversation(conversation.id, { botEnabled: true, botResumeAt: null })
  }

  return {
    chooseMember,
    chooseRobot,
    isChanging: assign.isExecuting || pause.isExecuting || resume.isExecuting,
  }
}
