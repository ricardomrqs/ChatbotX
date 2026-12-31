"use client"

import { Button, buttonVariants } from "@chatbotx.io/ui/components/ui/button"
import { Checkbox } from "@chatbotx.io/ui/components/ui/checkbox"
import { Skeleton } from "@chatbotx.io/ui/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@chatbotx.io/ui/components/ui/tabs"
import { cn } from "@chatbotx.io/ui/lib/utils"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { CalendarClockIcon } from "lucide-react"
import Link from "next/link"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { orpc } from "@/lib/orpc/query"
import { inHours, personName } from "../lib"
import type { ListedScheduledMessage } from "../schema/scheduled-message"
import { ScheduleDialog } from "./schedule-dialog"

const PER_PAGE = 50
const REFRESH_MS = 30_000

const TABS = {
  waiting: ["pending", "sending"],
  problems: ["failed"],
  done: ["sent", "cancelled"],
} as const satisfies Record<string, readonly ListedScheduledMessage["status"][]>
type Tab = keyof typeof TABS

const STATUS_TONES = {
  pending: "office-tone-blue",
  sending: "office-tone-blue",
  sent: "office-tone-green",
  failed: "office-tone-rose",
  cancelled: "office-tone-gray",
} as const satisfies Record<ListedScheduledMessage["status"], string>

/** Every message waiting to go out, what could not go and what is over. */
export function ScheduledMessagesScreen({
  workspaceId,
}: {
  workspaceId: string
}) {
  const t = useTranslations("scheduledMessages")
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>("waiting")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<readonly string[]>([])
  const [editing, setEditing] = useState<ListedScheduledMessage | null>(null)
  const [cancelling, setCancelling] = useState<readonly string[]>([])

  const { data, isError, isPending } = useQuery({
    ...orpc.scheduledMessagesAPI.listAuthenticatedAPI.queryOptions({
      input: { workspaceId, status: [...TABS[tab]], page, perPage: PER_PAGE },
    }),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
  })
  const cancel = useMutation(
    orpc.scheduledMessagesAPI.cancelAuthenticatedAPI.mutationOptions({
      onSuccess: async ({ cancelledIds }) => {
        await queryClient.invalidateQueries({
          queryKey: orpc.scheduledMessagesAPI.key(),
        })
        toast.success(t("cancelledCount", { count: cancelledIds.length }))
        setSelected([])
        setCancelling([])
      },
      onError: () => {
        toast.error(t("cancelError"))
      },
    }),
  )

  const rows = data?.data ?? []
  const cancellable = rows.flatMap(({ id, status }) =>
    status === "pending" ? [id] : [],
  )
  // A message that went out meanwhile is no longer in the list.
  const chosen = selected.filter((id) => cancellable.includes(id))

  const show = (next: Tab) => {
    setTab(next)
    setPage(1)
    setSelected([])
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <header>
        <h1 className="font-bold text-[1.75rem] leading-tight">{t("title")}</h1>
        <p className="mt-1 text-muted-foreground text-sm">{t("subtitle")}</p>
      </header>

      <div className="flex min-h-9 flex-wrap items-center gap-3">
        <Tabs onValueChange={(value) => show(value as Tab)} value={tab}>
          <TabsList>
            <TabsTrigger value="waiting">{t("tabWaiting")}</TabsTrigger>
            <TabsTrigger value="problems">{t("tabProblems")}</TabsTrigger>
            <TabsTrigger value="done">{t("tabDone")}</TabsTrigger>
          </TabsList>
        </Tabs>
        {tab === "waiting" && cancellable.length > 1 && (
          <Button
            className="ms-auto"
            onClick={() =>
              setSelected(
                chosen.length === cancellable.length ? [] : cancellable,
              )
            }
            size="sm"
            type="button"
            variant="ghost"
          >
            {chosen.length === cancellable.length
              ? t("selectNone")
              : t("selectAll")}
          </Button>
        )}
        {chosen.length > 0 && (
          <Button
            onClick={() => setCancelling(chosen)}
            size="sm"
            type="button"
            variant="outline"
          >
            {t("cancelSelected", { count: chosen.length })}
          </Button>
        )}
      </div>

      <section className="rounded-xl border bg-card shadow-xs">
        <List
          empty={t(
            (
              {
                waiting: "emptyWaiting",
                problems: "emptyProblems",
                done: "emptyDone",
              } as const
            )[tab],
          )}
          isError={isError}
          isPending={isPending}
          onCancel={(id) => setCancelling([id])}
          onEdit={setEditing}
          onToggle={(id) =>
            setSelected((current) =>
              current.includes(id)
                ? current.filter((item) => item !== id)
                : [...current, id],
            )
          }
          rows={rows}
          selected={chosen}
          workspaceId={workspaceId}
        />
      </section>

      {data && data.pageCount > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm">
          <Button
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
            size="sm"
            type="button"
            variant="outline"
          >
            {t("previous")}
          </Button>
          {t("pageOf", { page, total: data.pageCount })}
          <Button
            disabled={page >= data.pageCount}
            onClick={() => setPage(page + 1)}
            size="sm"
            type="button"
            variant="outline"
          >
            {t("next")}
          </Button>
        </nav>
      )}

      {editing && (
        <ScheduleDialog
          draft={{
            text: editing.text,
            sendAt: editing.status === "failed" ? inHours(1) : editing.sendAt,
            cancelOnReply: editing.cancelOnReply,
          }}
          onClose={() => setEditing(null)}
          target={{ id: editing.id }}
          workspaceId={workspaceId}
        />
      )}
      <ConfirmDialog
        confirmLabel={t("cancelConfirm")}
        description={t("cancelDescription")}
        destructive
        isPending={cancel.isPending}
        onConfirm={() => cancel.mutate({ workspaceId, ids: [...cancelling] })}
        onOpenChange={(open) => !open && setCancelling([])}
        open={cancelling.length > 0}
        title={t("cancelTitle", { count: cancelling.length })}
      />
    </div>
  )
}

function List({
  empty,
  isError,
  isPending,
  onCancel,
  onEdit,
  onToggle,
  rows,
  selected,
  workspaceId,
}: {
  empty: string
  isError: boolean
  isPending: boolean
  onCancel: (id: string) => void
  onEdit: (message: ListedScheduledMessage) => void
  onToggle: (id: string) => void
  rows: readonly ListedScheduledMessage[]
  selected: readonly string[]
  workspaceId: string
}) {
  const t = useTranslations("scheduledMessages")
  if (isPending) {
    return (
      <div className="space-y-3 p-5">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    )
  }
  if (isError || rows.length === 0) {
    return (
      <p className="flex items-center gap-2.5 px-5 py-10 text-muted-foreground text-sm">
        <CalendarClockIcon aria-hidden className="size-5 shrink-0" />
        {isError ? t("loadError") : empty}
      </p>
    )
  }
  return (
    <ul className="divide-y">
      {rows.map((message) => (
        <Row
          isSelected={selected.includes(message.id)}
          key={message.id}
          message={message}
          onCancel={onCancel}
          onEdit={onEdit}
          onToggle={onToggle}
          workspaceId={workspaceId}
        />
      ))}
    </ul>
  )
}

function Row({
  isSelected,
  message,
  onCancel,
  onEdit,
  onToggle,
  workspaceId,
}: {
  isSelected: boolean
  message: ListedScheduledMessage
  onCancel: (id: string) => void
  onEdit: (message: ListedScheduledMessage) => void
  onToggle: (id: string) => void
  workspaceId: string
}) {
  const t = useTranslations("scheduledMessages")
  const format = useFormatter()
  const { createdBy, reason, status } = message
  const name = personName(message.conversation.contact) || t("noName")
  const reasonLabels = {
    windowClosed: t("reasonWindowClosed"),
    tooLate: t("reasonTooLate"),
    replied: t("reasonReplied"),
    interrupted: t("reasonInterrupted"),
    unknown: t("reasonUnknown"),
  } as const
  const statusLabels = {
    pending: t("statusPending"),
    sending: t("statusSending"),
    sent: t("statusSent"),
    failed: t("statusFailed"),
    cancelled: t("statusCancelled"),
  } as const

  return (
    <li className="flex flex-wrap items-start gap-3 px-5 py-4">
      {status === "pending" && (
        <Checkbox
          aria-label={t("select", { name })}
          checked={isSelected}
          className="mt-1"
          onCheckedChange={() => onToggle(message.id)}
        />
      )}
      <div className="min-w-56 flex-1 space-y-1">
        <p className="flex flex-wrap items-center gap-2">
          <Link
            className="font-semibold hover:underline"
            href={`/space/${workspaceId}/inbox?conversationId=${message.conversationId}`}
          >
            {name}
          </Link>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 font-medium text-xs",
              STATUS_TONES[status],
            )}
          >
            {statusLabels[status]}
          </span>
        </p>
        <p className="line-clamp-2 whitespace-pre-line text-sm">
          {message.text}
        </p>
        <p className="text-muted-foreground text-xs">
          {format.dateTime(message.sendAt, {
            dateStyle: "full",
            timeStyle: "short",
          })}
          {createdBy?.name && ` · ${createdBy.name}`}
        </p>
        {message.cancelOnReply && status === "pending" && (
          <p className="text-muted-foreground text-xs">
            {t("willDropOnReply")}
          </p>
        )}
        {reason && <p className="text-sm">{reasonLabels[reason]}</p>}
      </div>
      <div className="flex gap-2">
        {(status === "pending" || status === "failed") && (
          <button
            className={buttonVariants({ size: "sm", variant: "outline" })}
            onClick={() => onEdit(message)}
            type="button"
          >
            {status === "failed" ? t("reschedule") : t("edit")}
          </button>
        )}
        {status === "pending" && (
          <Button
            onClick={() => onCancel(message.id)}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t("cancel")}
          </Button>
        )}
      </div>
    </li>
  )
}
