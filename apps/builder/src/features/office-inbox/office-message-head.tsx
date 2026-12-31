"use client"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@chatbotx.io/ui/components/ui/avatar"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { cn } from "@chatbotx.io/ui/lib/utils"
import { ArrowLeftIcon, UserRoundIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useChatStore } from "@/features/chat/store/chat-store-provider"
import { contactDisplayName } from "@/features/contacts/lib/contact-display-name"
import { useAvatarUrl } from "@/features/contacts/utils"
import { ConversationAction } from "@/features/conversations/conversation-action"
import type { ListConversationItemResource } from "@/features/conversations/schema/resource"
import { CloseButton } from "./close-button"
import { toneOf } from "./lib/tone-of"
import { ResponderMenu } from "./responder-menu"

type OfficeMessageHeadProps = {
  onBack?: () => void
  onOpenContact?: () => void
}

/** The thread's header: the contact, who answers and the conversation's menu. */
export function OfficeMessageHead(props: OfficeMessageHeadProps) {
  const conversation = useChatStore((state) =>
    state.conversations.find((item) => item.id === state.activeConversationId),
  )
  return conversation ? <Head {...props} conversation={conversation} /> : null
}

function Head({
  conversation,
  onBack,
  onOpenContact,
}: OfficeMessageHeadProps & { conversation: ListConversationItemResource }) {
  const t = useTranslations()
  const name = contactDisplayName(conversation.contact)
  const avatarUrl = useAvatarUrl(conversation.contact)
  const channelNames = conversation.contactInboxes
    ?.map((contactInbox) => contactInbox.inbox.name)
    .join(", ")
  return (
    <div className="flex h-16 shrink-0 items-center gap-3 border-b bg-background px-4">
      {onBack && (
        <Button
          aria-label={t("actions.back")}
          className="-ms-2 shrink-0"
          onClick={onBack}
          size="icon"
          variant="ghost"
        >
          <ArrowLeftIcon className="rtl:rotate-180" />
        </Button>
      )}
      <Avatar className="size-10">
        <AvatarImage alt="" className="object-cover" src={avatarUrl} />
        <AvatarFallback
          className={cn(
            "bg-(--tone-soft) font-semibold text-(--tone) text-sm uppercase",
            toneOf(conversation.contactId),
          )}
        >
          {name?.slice(0, 2)}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-[0.9375rem] leading-5">
          {name}
        </p>
        <p className="truncate text-muted-foreground text-xs">
          {conversation.contact?.phoneNumber || channelNames}
        </p>
      </div>
      <ResponderMenu conversation={conversation} />
      <CloseButton conversation={conversation} key={conversation.id} />
      {onOpenContact && (
        <Button
          aria-label={t("fields.contact.label")}
          className="shrink-0"
          onClick={onOpenContact}
          size="icon"
          variant="ghost"
        >
          <UserRoundIcon />
        </Button>
      )}
      <ConversationAction conversation={conversation} />
    </div>
  )
}
