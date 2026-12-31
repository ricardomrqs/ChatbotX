"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { useQuery } from "@tanstack/react-query"
import { ClockIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { orpc } from "@/lib/orpc/query"
import { inHours } from "../lib"
import { ScheduleDialog } from "./schedule-dialog"

const REFRESH_MS = 60_000

/** In the message box: sends what is typed later instead of now. */
export function ScheduleButton({
  conversationId,
  getText,
  onScheduled,
  windowEndsAt,
  workspaceId,
}: {
  conversationId: string
  getText: () => string
  onScheduled: () => void
  windowEndsAt: Date | null
  workspaceId: string
}) {
  const t = useTranslations("scheduledMessages")
  const [draftText, setDraftText] = useState<string | null>(null)
  const { data } = useQuery({
    ...orpc.scheduledMessagesAPI.listAuthenticatedAPI.queryOptions({
      input: { workspaceId, conversationId, status: ["pending"], perPage: 1 },
    }),
    refetchInterval: REFRESH_MS,
  })
  const waiting = data?.total ?? 0
  const label =
    waiting > 0 ? t("buttonWithCount", { count: waiting }) : t("button")

  return (
    <>
      <Button
        aria-label={label}
        className="relative px-2 py-1.5 [&_svg]:size-5"
        onClick={() => setDraftText(getText())}
        title={label}
        type="button"
        variant="ghost"
      >
        <ClockIcon aria-hidden />
        {waiting > 0 && (
          <span
            aria-hidden
            className="absolute end-0 top-0.5 flex size-4 items-center justify-center rounded-full bg-primary font-semibold text-[0.625rem] text-primary-foreground"
          >
            {waiting}
          </span>
        )}
      </Button>
      {draftText !== null && (
        <ScheduleDialog
          draft={{
            text: draftText,
            sendAt: inHours(1),
            cancelOnReply: false,
          }}
          onClose={() => setDraftText(null)}
          onSaved={onScheduled}
          target={{ conversationId }}
          windowEndsAt={windowEndsAt}
          workspaceId={workspaceId}
        />
      )}
    </>
  )
}
