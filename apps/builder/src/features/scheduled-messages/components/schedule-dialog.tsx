"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Checkbox } from "@chatbotx.io/ui/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Label } from "@chatbotx.io/ui/components/ui/label"
import { Textarea } from "@chatbotx.io/ui/components/ui/textarea"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Loader2Icon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useId, useState } from "react"
import { toast } from "sonner"
import { orpc } from "@/lib/orpc/query"
import {
  fromLocalInputValue,
  inHours,
  toLocalInputValue,
  tomorrowMorning,
} from "../lib"

const MAX_TEXT_LENGTH = 4096

const SHORTCUTS = [
  { labelKey: "inOneHour", sendAt: () => inHours(1) },
  { labelKey: "inThreeHours", sendAt: () => inHours(3) },
  { labelKey: "tomorrowMorning", sendAt: () => tomorrowMorning() },
] as const

export type ScheduleDraft = {
  text: string
  sendAt: Date
  cancelOnReply: boolean
}

/** Writes or changes one scheduled message. Mount it only while it is open. */
export function ScheduleDialog({
  draft,
  onClose,
  onSaved,
  target,
  windowEndsAt = null,
  workspaceId,
}: {
  draft: ScheduleDraft
  onClose: () => void
  onSaved?: () => void
  /** A new message for a conversation, or the message to change. */
  target: { conversationId: string } | { id: string }
  /** Until when the channel takes a free text for this contact, if known. */
  windowEndsAt?: Date | null
  workspaceId: string
}) {
  const t = useTranslations("scheduledMessages")
  const format = useFormatter()
  const fieldId = useId()
  const queryClient = useQueryClient()
  const [text, setText] = useState(draft.text)
  const [when, setWhen] = useState(() => toLocalInputValue(draft.sendAt))
  const [cancelOnReply, setCancelOnReply] = useState(draft.cancelOnReply)

  const options = {
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: orpc.scheduledMessagesAPI.key(),
      })
      toast.success(t("saved"))
      onSaved?.()
      onClose()
    },
    onError: () => {
      toast.error(t("saveError"))
    },
  }
  const create = useMutation(
    orpc.scheduledMessagesAPI.createAuthenticatedAPI.mutationOptions(options),
  )
  const update = useMutation(
    orpc.scheduledMessagesAPI.updateAuthenticatedAPI.mutationOptions(options),
  )
  const isPending = create.isPending || update.isPending

  const sendAt = fromLocalInputValue(when)
  const isPast = sendAt !== null && sendAt.getTime() <= Date.now()
  const isAfterWindow =
    sendAt !== null && windowEndsAt !== null && sendAt > windowEndsAt

  const save = () => {
    if (!sendAt || isPast) {
      return
    }
    const values = { workspaceId, text: text.trim(), sendAt, cancelOnReply }
    if ("id" in target) {
      update.mutate({ ...values, id: target.id })
    } else {
      create.mutate({ ...values, conversationId: target.conversationId })
    }
  }

  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogTitle")}</DialogTitle>
          <DialogDescription>{t("dialogDescription")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={`${fieldId}-text`}>{t("text")}</Label>
            <Textarea
              className="max-h-60 min-h-24"
              id={`${fieldId}-text`}
              maxLength={MAX_TEXT_LENGTH}
              onChange={(event) => setText(event.target.value)}
              value={text}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${fieldId}-when`}>{t("when")}</Label>
            <div className="flex flex-wrap gap-2">
              {SHORTCUTS.map(({ labelKey, sendAt: shortcut }) => (
                <Button
                  key={labelKey}
                  onClick={() => setWhen(toLocalInputValue(shortcut()))}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  {t(labelKey)}
                </Button>
              ))}
            </div>
            <Input
              id={`${fieldId}-when`}
              onChange={(event) => setWhen(event.target.value)}
              type="datetime-local"
              value={when}
            />
            {isPast && (
              <p className="text-destructive text-sm">{t("pastTime")}</p>
            )}
            {isAfterWindow && windowEndsAt && (
              <p className="rounded-md bg-accent px-3 py-2 text-accent-foreground text-sm">
                {t("afterWindow", {
                  date: format.dateTime(windowEndsAt, {
                    dateStyle: "short",
                    timeStyle: "short",
                  }),
                })}
              </p>
            )}
          </div>
          <div className="flex items-start gap-2">
            <Checkbox
              checked={cancelOnReply}
              id={`${fieldId}-reply`}
              onCheckedChange={(checked) => setCancelOnReply(checked === true)}
            />
            <Label className="leading-snug" htmlFor={`${fieldId}-reply`}>
              {t("cancelOnReply")}
            </Label>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={onClose} type="button" variant="ghost">
            {t("back")}
          </Button>
          <Button
            disabled={isPending || !sendAt || isPast || text.trim() === ""}
            onClick={save}
            type="button"
          >
            {isPending && <Loader2Icon aria-hidden className="animate-spin" />}
            {t("schedule")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
