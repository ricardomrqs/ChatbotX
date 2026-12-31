"use client"

import { cn } from "@chatbotx.io/ui/lib/utils"
import { BotIcon, UserIcon, UserXIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import type { Responder } from "./lib/responder"

const RESPONDER_ICON = {
  robot: BotIcon,
  member: UserIcon,
  nobody: UserXIcon,
} as const satisfies Record<Responder["kind"], typeof BotIcon>

/** The responder's name as the team reads it. */
export function useResponderLabel() {
  const t = useTranslations("officeInbox")
  return (responder: Responder): string => {
    if (responder.kind === "robot") {
      return t("robot")
    }
    return responder.kind === "member"
      ? (responder.name ?? t("someone"))
      : t("nobody")
  }
}

export function ResponderIcon({
  className,
  responder,
}: {
  className?: string
  responder: Responder
}) {
  const Icon = RESPONDER_ICON[responder.kind]
  return <Icon aria-hidden className={cn("size-3.5 shrink-0", className)} />
}
