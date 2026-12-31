"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@chatbotx.io/ui/components/ui/dropdown-menu"
import { BotIcon, ChevronDownIcon, Loader2Icon, UserIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ListConversationItemResource } from "@/features/conversations/schema/resource"
import { authClient } from "@/lib/auth/auth-client"
import { responderOf } from "./lib/responder"
import { ResponderIcon, useResponderLabel } from "./responder-label"
import { useMemberNames } from "./use-member-names"
import { useResponder } from "./use-responder"

const ROBOT_VALUE = "robot"

/** "Answering: Ricardo", and the menu that hands the conversation to another person or to the robot. */
export function ResponderMenu({
  conversation,
}: {
  conversation: ListConversationItemResource
}) {
  const t = useTranslations("officeInbox")
  const memberNames = useMemberNames()
  const { data: session } = authClient.useSession()
  const responder = responderOf(conversation, memberNames)
  const labelOf = useResponderLabel()
  const { chooseMember, chooseRobot, isChanging } = useResponder(conversation)
  const label = labelOf(responder)
  const selected =
    responder.kind === "member" ? responder.userId : responder.kind

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={t("respondingNow", { name: label })}
            className="h-8 max-w-56 gap-1.5 rounded-full px-3 font-medium text-xs"
            disabled={isChanging}
            type="button"
            variant="outline"
          />
        }
      >
        {isChanging ? (
          <Loader2Icon aria-hidden className="size-3.5 animate-spin" />
        ) : (
          <ResponderIcon className="text-primary" responder={responder} />
        )}
        <span className="hidden text-muted-foreground lg:inline">
          {t("responding")}
        </span>
        <span className="truncate">{label}</span>
        <ChevronDownIcon aria-hidden className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuRadioGroup value={selected}>
          <DropdownMenuLabel>{t("whoResponds")}</DropdownMenuLabel>
          <DropdownMenuRadioItem
            closeOnClick
            onClick={() => chooseRobot()}
            value={ROBOT_VALUE}
          >
            <BotIcon aria-hidden />
            {t("robot")}
          </DropdownMenuRadioItem>
          {[...memberNames].map(([userId, name]) => (
            <DropdownMenuRadioItem
              closeOnClick
              key={userId}
              onClick={() => chooseMember(userId)}
              value={userId}
            >
              <UserIcon aria-hidden />
              <span className="truncate">
                {userId === session?.user.id ? t("me", { name }) : name}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <p className="px-2 py-1.5 text-muted-foreground text-xs">
          {t("responderHint")}
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
