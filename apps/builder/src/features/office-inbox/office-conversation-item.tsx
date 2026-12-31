"use client"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@chatbotx.io/ui/components/ui/avatar"
import { cn } from "@chatbotx.io/ui/lib/utils"
import { TagIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useChatStore } from "@/features/chat/store/chat-store-provider"
import { contactDisplayName } from "@/features/contacts/lib/contact-display-name"
import { useAvatarUrl } from "@/features/contacts/utils"
import { FollowUpFlagIcon } from "@/features/conversations/follow-up-flag-icon"
import { useMarkConversationRead } from "@/features/conversations/hooks/use-mark-conversation-read"
import { isConversationUnread } from "@/features/conversations/lib/is-conversation-unread"
import { hiddenTagCount } from "@/features/conversations/lib/tag-preview"
import { resolveLastMessagePreview } from "@/features/conversations/queries/resolve-last-message-preview"
import type { ListConversationItemResource } from "@/features/conversations/schema/resource"
import { useTenantSettings } from "@/features/tenant/tenant-settings-provider"
import { useTimeDisplayFormat } from "@/features/workspaces/provider/workspace-display-settings-provider"
import { isAudioTranscript } from "./lib/message-sender"
import { responderOf } from "./lib/responder"
import { ResponderIcon, useResponderLabel } from "./responder-label"

/** The contact's tags as a coloured mark and a readable name. */
export function OfficeTags({
  className,
  tagCount,
  tags,
}: {
  className?: string
  tagCount: number
  tags: readonly { id: string; name: string; color?: string | null }[]
}) {
  const hidden = hiddenTagCount(tagCount, tags.length)
  return (
    <span
      className={cn("flex min-w-0 items-center gap-2.5 text-xs", className)}
    >
      {tags.map((tag) => (
        <span className="flex min-w-0 items-center gap-1" key={tag.id}>
          <TagIcon
            aria-hidden
            className="size-3 shrink-0 fill-current"
            style={{ color: tag.color ?? "var(--muted-foreground)" }}
          />
          <span className="truncate">{tag.name}</span>
        </span>
      ))}
      {hidden > 0 && <span className="shrink-0">+{hidden}</span>}
    </span>
  )
}

export function OfficeConversationItem({
  conversation,
  memberNameById,
  onSelect,
}: {
  conversation: ListConversationItemResource
  memberNameById: ReadonlyMap<string, string>
  onSelect: () => void
}) {
  const t = useTranslations()
  const format = useFormatter()
  const { formatClock } = useTimeDisplayFormat()
  const isActive = useChatStore(
    (state) => state.activeConversationId === conversation.id,
  )
  const clearManuallyUnread = useChatStore((state) => state.clearManuallyUnread)
  const markConversationRead = useMarkConversationRead()
  const { name: brand } = useTenantSettings()
  const avatarUrl = useAvatarUrl(conversation.contact)
  const name = contactDisplayName(conversation.contact)
  const isUnread = isConversationUnread(conversation)
  const lastMessage = conversation.messages?.[0]
  const preview = resolveLastMessagePreview(lastMessage, t, brand)
  const responder = responderOf(conversation, memberNameById)
  const labelOf = useResponderLabel()
  const tags = conversation.contact?.tagPreview ?? []

  const timeOf = (value: Date | string): string => {
    const at = new Date(value)
    const dayOf = (date: Date) => format.dateTime(date, { dateStyle: "short" })
    return dayOf(at) === dayOf(new Date()) ? formatClock(at) : dayOf(at)
  }

  return (
    <button
      aria-current={isActive || undefined}
      className={cn(
        "flex w-full gap-3 px-4 py-2.5 text-start outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        isActive && "bg-muted",
      )}
      onClick={() => {
        onSelect()
        if (isActive) {
          clearManuallyUnread(conversation.id)
          markConversationRead(conversation)
        }
      }}
      type="button"
    >
      <Avatar className="size-12">
        <AvatarImage alt="" className="object-cover" src={avatarUrl} />
        <AvatarFallback className="bg-foreground/8 font-medium">
          {name?.slice(0, 2)}
        </AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate font-semibold text-[0.9375rem]">
            {name}
          </span>
          {conversation.lastActivityAt && (
            <span
              className={cn(
                "shrink-0 text-xs",
                isUnread
                  ? "font-semibold text-primary"
                  : "text-muted-foreground",
              )}
              suppressHydrationWarning
            >
              {timeOf(conversation.lastActivityAt)}
            </span>
          )}
        </span>
        <span className="flex items-center gap-2">
          <span
            className={cn(
              "min-w-0 flex-1 truncate text-sm",
              isUnread ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {isAudioTranscript(lastMessage?.contentAttributes)
              ? t("officeInbox.audioPreview", { text: preview ?? "" })
              : preview}
          </span>
          {conversation.followed && <FollowUpFlagIcon className="size-3.5" />}
          {isUnread && (
            <span
              aria-label={t("officeInbox.unread")}
              className="size-2.5 shrink-0 rounded-full bg-primary"
              role="img"
            />
          )}
        </span>
        <span className="flex items-center justify-between gap-2 text-muted-foreground text-xs">
          <OfficeTags
            tagCount={conversation.contact?.tagCount ?? 0}
            tags={tags}
          />
          <span className="flex min-w-0 max-w-28 shrink-0 items-center gap-1">
            <ResponderIcon className="size-3" responder={responder} />
            <span className="truncate">{labelOf(responder)}</span>
          </span>
        </span>
      </span>
    </button>
  )
}
