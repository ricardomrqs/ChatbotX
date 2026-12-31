"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Loader2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useChatStore } from "@/features/chat/store/chat-store-provider"
import type { ListConversationItemResource } from "@/features/conversations/schema/resource"
import { authClient } from "@/lib/auth/auth-client"
import { responderOf } from "./lib/responder"
import { useOneOffReplyStore } from "./one-off-reply-store"
import { ResponderIcon } from "./responder-label"
import { useMemberNames } from "./use-member-names"
import { useResponder } from "./use-responder"

/** Above the message box: who has the conversation, and one click to take it. */
export function TakeOverBar() {
  const conversation = useChatStore((state) =>
    state.conversations.find((item) => item.id === state.activeConversationId),
  )
  return conversation ? <Bar conversation={conversation} /> : null
}

function Bar({ conversation }: { conversation: ListConversationItemResource }) {
  const t = useTranslations("officeInbox")
  const { data: session } = authClient.useSession()
  const responder = responderOf(conversation, useMemberNames())
  const { chooseMember, chooseRobot, isChanging } = useResponder(conversation)
  const me = session?.user.id
  const isOneOff = useOneOffReplyStore((state) =>
    state.conversationIds.includes(conversation.id),
  )
  const toggleOneOff = useOneOffReplyStore((state) => state.toggle)
  if (!me || (responder.kind === "member" && responder.userId === me)) {
    return null
  }
  const message = {
    robot: t("takeOverRobot"),
    nobody: t("takeOverNobody"),
    member: t("takeOverMember", {
      name:
        (responder.kind === "member" ? responder.name : null) ?? t("someone"),
    }),
  }[responder.kind]

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-t bg-accent px-4 py-2 text-accent-foreground text-sm">
      <p className="flex min-w-60 flex-1 items-center gap-2">
        <ResponderIcon className="size-4 shrink-0" responder={responder} />
        {isOneOff ? t("oneOffOn") : message}
      </p>
      {responder.kind !== "robot" && (
        <Button
          disabled={isChanging}
          onClick={() => chooseRobot()}
          size="sm"
          type="button"
          variant="ghost"
        >
          {t("backToRobot")}
        </Button>
      )}
      <Button
        aria-pressed={isOneOff}
        onClick={() => toggleOneOff(conversation.id)}
        size="sm"
        type="button"
        variant={isOneOff ? "secondary" : "ghost"}
      >
        {t("oneOff")}
      </Button>
      <Button
        disabled={isChanging}
        onClick={() => chooseMember(me)}
        size="sm"
        type="button"
      >
        {isChanging && <Loader2Icon aria-hidden className="animate-spin" />}
        {t("takeOver")}
      </Button>
    </div>
  )
}
