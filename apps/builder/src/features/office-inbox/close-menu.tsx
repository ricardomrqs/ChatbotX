"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@chatbotx.io/ui/components/ui/dropdown-menu"
import { useQuery } from "@tanstack/react-query"
import { ArchiveIcon, CircleCheckBigIcon, Loader2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { useWorkspaceId } from "@/hooks/routing"
import { orpc } from "@/lib/orpc/query"

/** Asks why the conversation ended; `null` = archive without saying why. */
export function CloseMenu({
  canAskRating = false,
  disabled,
  isRunning = false,
  onClose,
  size = "sm",
}: {
  /** Offers to ask the contact how the service was. */
  canAskRating?: boolean
  disabled?: boolean
  isRunning?: boolean
  onClose: (reason: string | null, askRating: boolean) => void
  size?: "sm" | "default"
}) {
  const t = useTranslations("officeInbox")
  const workspaceId = useWorkspaceId()
  const [isOpen, setIsOpen] = useState(false)
  const [askRating, setAskRating] = useState(false)
  const { data } = useQuery({
    ...orpc.conversationsAPI.listCloseReasonsAuthenticatedAPI.queryOptions({
      input: { workspaceId },
    }),
    enabled: isOpen,
  })

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        setIsOpen(open)
        // Never carried to the next conversation: it writes to the contact.
        setAskRating(false)
      }}
      open={isOpen}
    >
      <DropdownMenuTrigger
        render={
          <Button
            disabled={disabled || isRunning}
            size={size}
            type="button"
            variant="outline"
          />
        }
      >
        {isRunning ? (
          <Loader2Icon aria-hidden className="animate-spin" />
        ) : (
          <CircleCheckBigIcon aria-hidden />
        )}
        {t("close")}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {canAskRating && (
          <>
            <DropdownMenuCheckboxItem
              checked={askRating}
              closeOnClick={false}
              onCheckedChange={setAskRating}
            >
              {t("closeAskRating")}
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("closeReason")}</DropdownMenuLabel>
          {data?.reasons.map((reason) => (
            <DropdownMenuItem
              key={reason}
              onClick={() => onClose(reason, askRating)}
            >
              <span className="truncate">{reason}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => onClose(null, askRating)}>
          <ArchiveIcon aria-hidden />
          {t("closeNoReason")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
