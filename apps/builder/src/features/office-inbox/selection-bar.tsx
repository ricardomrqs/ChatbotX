"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@chatbotx.io/ui/components/ui/dropdown-menu"
import { BotIcon, Loader2Icon, TagIcon, UserIcon, XIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { addContactTagAction } from "@/features/contacts/actions/add-contact-tag.action"
import { archiveConversationAction } from "@/features/conversations/actions/archive-conversation.action"
import { assignConversationAction } from "@/features/conversations/actions/assign-conversation.action"
import { closeConversationsAction } from "@/features/conversations/actions/close-conversations.action"
import { disableBotAction } from "@/features/conversations/actions/disable-bot.action"
import { enableBotAction } from "@/features/conversations/actions/enable-bot.action"
import { useTags } from "@/features/tags/provider/tag-hook"
import { useWorkspaceId } from "@/hooks/routing"
import { CloseMenu } from "./close-menu"
import { MEMBER_RESPONDS_BOT_PAUSE } from "./lib/responder"
import { type SelectedConversation, useSelectionStore } from "./selection-store"
import { useMemberNames } from "./use-member-names"

type ActionResult =
  | { serverError?: string; validationErrors?: unknown }
  | undefined

/** What to do with the chosen conversations, shown over the list while choosing. */
export function SelectionBar({
  listed,
  onChanged,
}: {
  /** The conversations the list shows now. */
  listed: readonly SelectedConversation[]
  /** Reloads the list after a change. */
  onChanged: () => void
}) {
  const t = useTranslations("officeInbox")
  const workspaceId = useWorkspaceId()
  const memberNames = useMemberNames()
  const { data: tags } = useTags(workspaceId)
  const { selectAll, selected, stop } = useSelectionStore()
  const [isRunning, setIsRunning] = useState(false)

  if (selected === null) {
    return null
  }
  const ids = selected.map(({ id }) => id)
  const contactIds = selected.map(({ contactId }) => contactId)
  const isDisabled = isRunning || ids.length === 0

  /** Runs the steps in order and stops at the first that fails. */
  const run = async (...steps: (() => Promise<ActionResult>)[]) => {
    setIsRunning(true)
    try {
      for (const step of steps) {
        const result = await step()
        if (!result || result.serverError || result.validationErrors) {
          toast.error(result?.serverError ?? t("bulkError"))
          return
        }
      }
      toast.success(t("bulkDone", { count: ids.length }))
      stop()
    } catch {
      toast.error(t("bulkError"))
    } finally {
      setIsRunning(false)
      // Also after a failure: an earlier step may have changed the list.
      onChanged()
    }
  }
  const assign = (assignedId: string | null) => () =>
    assignConversationAction(workspaceId, { contactIds, assignedId })

  return (
    <div className="shrink-0 space-y-2 border-b bg-accent px-4 py-2.5 text-accent-foreground">
      <div className="flex items-center gap-2 text-sm">
        {isRunning && (
          <Loader2Icon aria-hidden className="size-4 animate-spin" />
        )}
        <p aria-live="polite" className="flex-1 font-semibold">
          {t("selectedCount", { count: ids.length })}
        </p>
        <Button
          disabled={isRunning}
          onClick={() => selectAll(ids.length === listed.length ? [] : listed)}
          size="sm"
          type="button"
          variant="ghost"
        >
          {ids.length > 0 && ids.length === listed.length
            ? t("selectNone")
            : t("selectListed", { count: listed.length })}
        </Button>
        <Button
          aria-label={t("selectStop")}
          disabled={isRunning}
          onClick={stop}
          size="sm"
          type="button"
          variant="ghost"
        >
          <XIcon aria-hidden />
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                disabled={isDisabled}
                size="sm"
                type="button"
                variant="outline"
              />
            }
          >
            <UserIcon aria-hidden />
            {t("bulkResponder")}
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56">
            <DropdownMenuItem
              onClick={() =>
                run(assign(null), () => enableBotAction(workspaceId, { ids }))
              }
            >
              <BotIcon aria-hidden />
              {t("robot")}
            </DropdownMenuItem>
            {[...memberNames].map(([userId, name]) => (
              <DropdownMenuItem
                key={userId}
                onClick={() =>
                  // The robot stops first, so nobody is answered twice.
                  run(
                    () =>
                      disableBotAction(workspaceId, {
                        ids,
                        botPauseDuration: MEMBER_RESPONDS_BOT_PAUSE,
                      }),
                    assign(`u_${userId}`),
                  )
                }
              >
                <UserIcon aria-hidden />
                <span className="truncate">{name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                disabled={isDisabled || !tags?.length}
                size="sm"
                type="button"
                variant="outline"
              />
            }
          >
            <TagIcon aria-hidden />
            {t("bulkTag")}
          </DropdownMenuTrigger>
          <DropdownMenuContent className="max-h-80 w-56 overflow-y-auto">
            {tags?.map(({ id, name }) => (
              <DropdownMenuItem
                key={id}
                onClick={() =>
                  run(() =>
                    addContactTagAction(workspaceId, {
                      ids: contactIds,
                      tags: [name],
                    }),
                  )
                }
              >
                <span className="truncate">{name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <CloseMenu
          disabled={isDisabled}
          onClose={(reason) =>
            run(() =>
              reason === null
                ? archiveConversationAction(workspaceId, { ids })
                : closeConversationsAction(workspaceId, { ids, reason }),
            )
          }
        />
      </div>
    </div>
  )
}
