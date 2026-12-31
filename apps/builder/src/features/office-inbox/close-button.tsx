"use client"

import { conversationKindOfSource } from "@chatbotx.io/utils/conversation"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { useChatStore } from "@/features/chat/store/chat-store-provider"
import { archiveConversationAction } from "@/features/conversations/actions/archive-conversation.action"
import { closeConversationsAction } from "@/features/conversations/actions/close-conversations.action"
import type { ListConversationItemResource } from "@/features/conversations/schema/resource"
import { useFlows } from "@/features/flows/provider/flow-hook"
import { createMessageAction } from "@/features/messages/actions/create-message.action"
import { useWorkspaceId } from "@/hooks/routing"
import { CloseMenu } from "./close-menu"

/** The flow, set up with the office's robot, that asks how the service was. */
const RATING_FLOW_NAME = "Nota do atendimento"

/** Ends the open conversation, saying why and, if asked to, asking for a rating. */
export function CloseButton({
  conversation,
}: {
  conversation: ListConversationItemResource
}) {
  const t = useTranslations("officeInbox")
  const workspaceId = useWorkspaceId()
  const { leaveActiveConversation, loadMoreConversations, resetState } =
    useChatStore((state) => state)
  const { data: flows } = useFlows(workspaceId)
  const [isRunning, setIsRunning] = useState(false)
  const ratingFlow = flows?.find(({ name }) => name === RATING_FLOW_NAME)
  const inboxId = conversation.contactInboxes?.[0]?.inboxId

  if (conversation.archivedAt) {
    return null
  }

  const close = async (reason: string | null, askRating: boolean) => {
    const ids = [conversation.id]
    setIsRunning(true)
    try {
      // Asked first: once closed, a refused message would go unnoticed.
      if (askRating && ratingFlow) {
        const sent = await createMessageAction(workspaceId, conversation.id, {
          flowId: ratingFlow.id,
          inboxId,
        })
        if (!sent?.data || "error" in sent.data) {
          toast.error(sent?.serverError ?? t("closeRatingError"))
          return
        }
      }
      const closed = await (reason === null
        ? archiveConversationAction(workspaceId, { ids })
        : closeConversationsAction(workspaceId, { ids, reason }))
      if (!closed || closed.serverError || closed.validationErrors) {
        toast.error(closed?.serverError ?? t("closeError"))
        return
      }
      toast.success(t("closeDone"))
      resetState()
      loadMoreConversations(workspaceId)
    } catch {
      toast.error(t("closeError"))
    } finally {
      setIsRunning(false)
    }
  }

  return (
    <CloseMenu
      canAskRating={
        ratingFlow !== undefined &&
        conversationKindOfSource(conversation.sourceId) === "direct"
      }
      isRunning={isRunning}
      onClose={(reason, askRating) =>
        leaveActiveConversation(() => close(reason, askRating))
      }
    />
  )
}
