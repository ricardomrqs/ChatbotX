import { buttonVariants } from "@chatbotx.io/ui/components/ui/button"
import { cn } from "@chatbotx.io/ui/lib/utils"
import {
  ArrowRightIcon,
  CheckCheckIcon,
  type LucideIcon,
  MessagesSquareIcon,
  UserPlusIcon,
} from "lucide-react"
import Link from "next/link"
import { getFormatter, getTranslations } from "next-intl/server"
import type { ReactNode } from "react"
import { contactDisplayName } from "@/features/contacts/lib/contact-display-name"
import type { ConversationOverviewResource } from "@/features/conversations/schema/overview"
import type { ListConversationItemResource } from "@/features/conversations/schema/resource"
import {
  inboxUrlOfState,
  type OfficeConversationState,
} from "@/features/office-inbox/lib/conversation-state"
import { toneOf } from "@/features/office-inbox/lib/tone-of"
import { OFFICE_STATE_VISUALS } from "@/features/office-inbox/state-visuals"
import { splitOriginTags } from "./lib/origin-tags"
import { progressOf } from "./lib/progress-tags"

const CARD = "rounded-xl border bg-card shadow-xs"
const MAX_BARS = 6
const PERIODS = [7, 30, 90] as const
const HOME_STATES = [
  { labelKey: "waitingTitle", state: "waiting" },
  { labelKey: "withRobot", state: "bot" },
  { labelKey: "withTeam", state: "assigned" },
] as const satisfies readonly {
  labelKey: string
  state: OfficeConversationState
}[]

/** The office's first screen: what waits for someone, and who has been arriving. */
export async function OfficeHome({
  greeting,
  memberIds,
  overview,
  waiting,
  workspaceId,
}: {
  greeting: ReactNode
  memberIds: readonly string[]
  overview: ConversationOverviewResource
  /** The conversations waiting the longest. */
  waiting: readonly ListConversationItemResource[]
  workspaceId: string
}) {
  const t = await getTranslations("officeShell")
  const { counts, days, tags } = overview
  const { origins, others } = splitOriginTags(tags)
  const waitingUrl = inboxUrlOfState(workspaceId, "waiting", memberIds)

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1">
          <h1 className="font-bold text-[1.75rem] leading-tight">{greeting}</h1>
          <p className="mt-1 text-muted-foreground text-sm">
            {t("homeSummary", { count: counts.waiting })}
          </p>
        </div>
        <Link className={buttonVariants()} href={`/space/${workspaceId}/inbox`}>
          <MessagesSquareIcon aria-hidden />
          {t("openConversations")}
        </Link>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {HOME_STATES.map(({ labelKey, state }) => {
          const { icon, tone } = OFFICE_STATE_VISUALS[state]
          return (
            <Tile
              href={inboxUrlOfState(workspaceId, state, memberIds)}
              icon={icon}
              key={state}
              label={t(labelKey)}
              tone={tone}
              value={counts[state]}
            />
          )
        })}
        <Tile
          href={`/space/${workspaceId}/contacts`}
          icon={UserPlusIcon}
          label={t("newContacts", { days })}
          tone="office-tone-blue"
          value={counts.newContacts}
        />
      </div>

      <ProgressSection overview={overview} workspaceId={workspaceId} />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className={CARD}>
          <div className="flex items-center justify-between gap-3 border-b px-5 py-3.5">
            <h2 className="font-bold text-lg">{t("waitingTitle")}</h2>
            {waiting.length > 0 && (
              <Link
                className="font-medium text-primary text-sm hover:underline"
                href={waitingUrl}
              >
                {t("seeAll")}
              </Link>
            )}
          </div>
          {waiting.length === 0 ? (
            <p className="flex items-center gap-2.5 px-5 py-8 text-muted-foreground text-sm">
              <CheckCheckIcon aria-hidden className="size-5" />
              {t("waitingEmpty")}
            </p>
          ) : (
            <ul className="divide-y">
              {waiting.map((conversation) => (
                <WaitingRow
                  conversation={conversation}
                  key={conversation.id}
                  label={t("answer")}
                  workspaceId={workspaceId}
                />
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-4">
          <Bars
            empty={t("originsEmpty")}
            tags={origins}
            title={t("originsTitle")}
            workspaceId={workspaceId}
          />
          <Bars
            empty={t("tagsEmpty")}
            tags={others}
            title={t("tagsTitle", { days })}
            workspaceId={workspaceId}
          />
        </div>
      </div>
    </div>
  )
}

/** From the first message to a registered case, in the chosen period. */
async function ProgressSection({
  overview: { counts, days, tags },
  workspaceId,
}: {
  overview: ConversationOverviewResource
  workspaceId: string
}) {
  const t = await getTranslations("officeShell")
  const { registered, started, stopped } = progressOf(tags)
  const steps = [
    { label: t("progressNew"), value: counts.newContacts, tagId: null },
    {
      label: t("progressStarted"),
      value: started.contacts,
      tagId: started.tagId,
    },
    {
      label: t("progressRegistered"),
      value: registered.contacts,
      tagId: registered.tagId,
    },
    {
      label: t("progressStopped"),
      value: stopped.contacts,
      tagId: stopped.tagId,
    },
  ]
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center gap-3 border-b px-5 py-3.5">
        <h2 className="min-w-60 flex-1 font-bold text-lg">
          {t("progressTitle")}
        </h2>
        <nav aria-label={t("period")} className="flex gap-1">
          {PERIODS.map((period) => (
            <Link
              aria-current={period === days ? "true" : undefined}
              className={buttonVariants({
                size: "sm",
                variant: period === days ? "secondary" : "ghost",
              })}
              href={`/space/${workspaceId}/home?days=${period}`}
              key={period}
              scroll={false}
            >
              {t("periodDays", { days: period })}
            </Link>
          ))}
        </nav>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 px-5 py-4 lg:grid-cols-4">
        {steps.map(({ label, tagId, value }) => {
          const share =
            counts.newContacts > 0
              ? Math.min(100, Math.round((value / counts.newContacts) * 100))
              : 0
          return (
            <div key={label}>
              <dt className="text-muted-foreground text-sm">{label}</dt>
              <dd className="mt-0.5 flex items-baseline gap-2">
                <span className="font-bold text-2xl tabular-nums">{value}</span>
                <span className="text-muted-foreground text-sm tabular-nums">
                  {share}%
                </span>
                {tagId && value > 0 && (
                  <Link
                    className="ms-auto text-primary text-sm hover:underline"
                    href={`/space/${workspaceId}/inbox?tagIds=${tagId}`}
                  >
                    {t("see")}
                  </Link>
                )}
              </dd>
              <span
                aria-hidden
                className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted"
              >
                <span
                  className="block h-full rounded-full bg-chart-2"
                  style={{ width: `${share}%` }}
                />
              </span>
            </div>
          )
        })}
      </dl>
      <p className="border-t px-5 py-3 text-muted-foreground text-sm">
        {t("progressNote")}
      </p>
    </section>
  )
}

function Tile({
  href,
  icon: Icon,
  label,
  tone,
  value,
}: {
  href: string
  icon: LucideIcon
  label: string
  tone: string
  value: number
}) {
  return (
    <Link
      className={cn(
        CARD,
        tone,
        "flex items-center gap-3.5 p-4 outline-none transition-colors hover:border-ring focus-visible:ring-2 focus-visible:ring-ring",
      )}
      href={href}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-[11px] bg-(--tone-soft) text-(--tone)">
        <Icon aria-hidden className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block font-bold text-2xl tabular-nums leading-7">
          {value}
        </span>
        <span className="block text-muted-foreground text-sm leading-5">
          {label}
        </span>
      </span>
    </Link>
  )
}

async function WaitingRow({
  conversation,
  label,
  workspaceId,
}: {
  conversation: ListConversationItemResource
  label: string
  workspaceId: string
}) {
  const format = await getFormatter()
  const name = contactDisplayName(conversation.contact)
  const tags = conversation.contact?.tagPreview ?? []
  return (
    <li>
      <Link
        className="group flex items-center gap-3 px-5 py-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        href={`/space/${workspaceId}/inbox?conversationId=${conversation.id}`}
      >
        <span
          aria-hidden
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full bg-(--tone-soft) font-semibold text-(--tone) text-sm uppercase",
            toneOf(conversation.contactId),
          )}
        >
          {name?.slice(0, 2)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-sm">{name}</span>
          <span className="block truncate text-muted-foreground text-xs">
            {[
              conversation.lastActivityAt &&
                format.relativeTime(new Date(conversation.lastActivityAt)),
              ...tags.map((tag) => tag.name),
            ]
              .filter(Boolean)
              .join(", ")}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 font-medium text-primary text-sm">
          {label}
          <ArrowRightIcon aria-hidden className="size-4 rtl:rotate-180" />
        </span>
      </Link>
    </li>
  )
}

function Bars({
  empty,
  tags,
  title,
  workspaceId,
}: {
  empty: string
  tags: readonly { id: string; name: string; contacts: number }[]
  title: string
  workspaceId: string
}) {
  const shown = tags.slice(0, MAX_BARS)
  const most = Math.max(1, ...shown.map(({ contacts }) => contacts))
  return (
    <section className={cn(CARD, "px-5 py-4")}>
      <h2 className="mb-3 font-bold">{title}</h2>
      {shown.length === 0 ? (
        <p className="text-muted-foreground text-sm">{empty}</p>
      ) : (
        <ul className="space-y-2.5">
          {shown.map(({ contacts, id, name }) => (
            <li key={id}>
              <Link
                className="block rounded-sm outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                href={`/space/${workspaceId}/inbox?tagIds=${id}`}
              >
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate">{name}</span>
                  <span className="font-semibold tabular-nums">{contacts}</span>
                </span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full bg-chart-2"
                    style={{ width: `${(contacts / most) * 100}%` }}
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
