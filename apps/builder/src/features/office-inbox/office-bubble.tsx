"use client"

import { cn } from "@chatbotx.io/ui/lib/utils"
import { BotIcon, MonitorIcon, SmartphoneIcon, UserIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ReactNode } from "react"
import type { MessageSender } from "./lib/message-sender"
import { useMemberNames } from "./use-member-names"

const SENDER_ICON = {
  bot: BotIcon,
  member: UserIcon,
  phone: SmartphoneIcon,
  api: MonitorIcon,
} as const satisfies Record<MessageSender["kind"], typeof BotIcon>

const SENDER_LABEL_KEY = {
  bot: "robot",
  member: "someone",
  phone: "officePhone",
  api: "sentByCrm",
} as const satisfies Record<MessageSender["kind"], string>

/** The name above an outgoing message; the contact never sees it. */
function SenderLine({ sender }: { sender: MessageSender }) {
  const t = useTranslations("officeInbox")
  const memberNames = useMemberNames()
  const name =
    sender.kind === "member" ? memberNames.get(sender.userId) : undefined
  const Icon = SENDER_ICON[sender.kind]
  return (
    <p className="mb-0.5 flex items-center gap-1 font-semibold text-(--office-link) text-xs">
      <Icon aria-hidden className="size-3.5" />
      {name ?? t(SENDER_LABEL_KEY[sender.kind])}
    </p>
  )
}

export type OfficeBubbleOptions = {
  sender: MessageSender | null
  /** What the team can do with the message's files. */
  fileActions?: ReactNode
}

/** One message as a single bubble: who sent it, files, text and time. */
export function OfficeBubble({
  attachments,
  dateTime,
  fileActions,
  isDeleted,
  isTranscript,
  sender,
  side,
  text,
  time,
}: OfficeBubbleOptions & {
  attachments: ReactNode
  dateTime: string
  isDeleted: boolean
  isTranscript: boolean
  side: "left" | "right"
  text: ReactNode
  time: string
}) {
  const t = useTranslations("officeInbox")
  const body = text && (
    <div className="wrap-break-word whitespace-pre-line" dir="auto">
      {text}
    </div>
  )
  return (
    <div
      className={cn(
        "flex w-fit max-w-full flex-col rounded-xl px-3 py-2 text-[0.9375rem] text-foreground leading-snug shadow-xs [&_audio]:max-w-full",
        side === "right"
          ? "self-end bg-(--office-bubble-out)"
          : "bg-(--office-bubble-in)",
        isDeleted && "opacity-60",
      )}
      data-slot="office-bubble"
    >
      {sender && <SenderLine sender={sender} />}
      {attachments}
      {isTranscript && body ? (
        <div className="mt-2 max-w-md rounded-md border-primary border-s-4 bg-primary/8 px-3 py-2 text-sm">
          <p className="mb-0.5 font-semibold text-primary text-xs">
            {t("transcript")}
          </p>
          {body}
        </div>
      ) : (
        body && <div className={cn(attachments && "mt-1.5")}>{body}</div>
      )}
      <div className="mt-0.5 flex items-end justify-between gap-4">
        <div className="flex flex-wrap gap-x-4">{fileActions}</div>
        <time
          className="ms-auto text-[0.6875rem] text-muted-foreground"
          dateTime={dateTime}
          suppressHydrationWarning
        >
          {time}
        </time>
      </div>
    </div>
  )
}
