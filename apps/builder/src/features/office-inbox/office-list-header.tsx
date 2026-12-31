"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { cn } from "@chatbotx.io/ui/lib/utils"
import { ListChecksIcon, SearchIcon, SlidersHorizontalIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { type ReactNode, useState } from "react"
import { TagFilter } from "@/features/conversations/components/filters/tag-filter"
import type { InboxUrlFilters } from "@/features/conversations/lib/conversation-filter-url"
import { authClient } from "@/lib/auth/auth-client"
import { useSelectionStore } from "./selection-store"
import { StateTabs } from "./state-tabs"

export const OFFICE_PILL_CLASS =
  "h-7 rounded-full border px-2.5 font-medium text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring hover:bg-muted aria-pressed:border-transparent aria-pressed:bg-primary/15 aria-pressed:text-primary"

function Pill({
  isActive,
  label,
  onClick,
}: {
  isActive: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      aria-pressed={isActive}
      className={OFFICE_PILL_CLASS}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  )
}

/** The list's title, search box, who has the conversations and the filters used all day; the rest opens on demand. */
export function OfficeListHeader({
  actions,
  filters,
  hasOtherFilters,
  moreFilters,
  onChange,
  onClearAll,
  search,
}: {
  /** New contact and the general filters. */
  actions: ReactNode
  filters: InboxUrlFilters
  /** Whether a filter outside the pills narrows the list. */
  hasOtherFilters: boolean
  /** The complete filter toolbar. */
  moreFilters: ReactNode
  onChange: (next: InboxUrlFilters) => void
  onClearAll: () => void
  search: ReactNode
}) {
  const t = useTranslations("officeInbox")
  const { data: session } = authClient.useSession()
  const [isExpanded, setIsExpanded] = useState(false)
  const isSelecting = useSelectionStore((state) => state.selected !== null)
  const startSelecting = useSelectionStore((state) => state.start)
  const stopSelecting = useSelectionStore((state) => state.stop)
  const mine = session ? `u_${session.user.id}` : null
  const isMine =
    mine !== null &&
    filters.assignedIds?.length === 1 &&
    filters.assignedIds[0] === mine
  const isAll =
    !hasOtherFilters &&
    Object.values(filters).every((value) => value === undefined)

  return (
    <div className="shrink-0">
      <div className="space-y-3 px-4 pt-3">
        <div className="flex items-center gap-1">
          <h1 className="flex-1 font-bold text-xl">{t("title")}</h1>
          {actions}
          <Button
            aria-label={t("select")}
            aria-pressed={isSelecting}
            className={cn("px-2", isSelecting && "text-primary")}
            onClick={isSelecting ? stopSelecting : startSelecting}
            size="sm"
            title={t("select")}
            type="button"
            variant="ghost"
          >
            <ListChecksIcon />
          </Button>
          <Button
            aria-expanded={isExpanded}
            aria-label={t("moreFilters")}
            className="px-2"
            onClick={() => setIsExpanded((value) => !value)}
            size="sm"
            title={t("moreFilters")}
            type="button"
            variant="ghost"
          >
            <SlidersHorizontalIcon
              className={cn(isExpanded && "text-primary")}
            />
          </Button>
        </div>
        <div className="relative">
          <SearchIcon
            aria-hidden
            className="pointer-events-none absolute start-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
          />
          {search}
        </div>
      </div>
      <StateTabs filters={filters} onChange={onChange} />
      <div className="space-y-3 border-b px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill isActive={isAll} label={t("all")} onClick={onClearAll} />
          <Pill
            isActive={filters.unread === true}
            label={t("unread")}
            onClick={() =>
              onChange({
                ...filters,
                unread: filters.unread ? undefined : true,
              })
            }
          />
          <Pill
            isActive={isMine}
            label={t("mine")}
            onClick={() => {
              if (mine) {
                onChange({
                  ...filters,
                  assignedIds: isMine ? undefined : [mine],
                })
              }
            }}
          />
          <TagFilter
            filters={filters}
            onChange={onChange}
            pillClassName={OFFICE_PILL_CLASS}
            pillLabel={t("tags")}
          />
        </div>
        {isExpanded && moreFilters}
      </div>
    </div>
  )
}
