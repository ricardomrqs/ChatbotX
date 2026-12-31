"use client"

import { cn } from "@chatbotx.io/ui/lib/utils"
import { useQuery } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useChatStore } from "@/features/chat/store/chat-store-provider"
import type { InboxUrlFilters } from "@/features/conversations/lib/conversation-filter-url"
import { useWorkspaceId } from "@/hooks/routing"
import { orpc } from "@/lib/orpc/query"
import {
  filtersOfState,
  OFFICE_CONVERSATION_STATES,
  stateOfFilters,
} from "./lib/conversation-state"
import { OFFICE_STATE_VISUALS } from "./state-visuals"
import { useMemberNames } from "./use-member-names"

const MAX_COUNT = 999
const REFRESH_MS = 30_000

/** Who has the conversations (robot, team, nobody, archived), with how many each has. */
export function StateTabs({
  filters,
  onChange,
}: {
  filters: InboxUrlFilters
  onChange: (next: InboxUrlFilters) => void
}) {
  const t = useTranslations("officeInbox")
  const workspaceId = useWorkspaceId()
  const memberNames = useMemberNames()
  // Changes whenever a listed conversation changes hands, so the numbers follow
  // the list at once; the interval covers the conversations not loaded.
  const listState = useChatStore((state) =>
    state.conversations
      .map(({ archivedAt, assignedUserId, botEnabled, id }) =>
        [id, botEnabled, assignedUserId, Boolean(archivedAt)].join(":"),
      )
      .join(),
  )
  const { data } = useQuery({
    ...orpc.conversationsAPI.getOverviewAuthenticatedAPI.queryOptions({
      input: { workspaceId },
    }),
    queryKey: ["office-conversation-counts", workspaceId, listState],
    placeholderData: (previous) => previous,
    refetchInterval: REFRESH_MS,
  })
  const active = stateOfFilters(filters)

  return (
    <div className="grid grid-cols-4 border-b">
      {OFFICE_CONVERSATION_STATES.map((state) => {
        const { icon: Icon, labelKey, tone } = OFFICE_STATE_VISUALS[state]
        const count = data?.counts[state] ?? 0
        const isActive = active === state
        return (
          <button
            aria-pressed={isActive}
            className={cn(
              "relative flex min-w-0 flex-col items-center gap-1 px-0.5 pt-2.5 pb-2 text-[0.6875rem] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              "after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:after:bg-primary",
              tone,
            )}
            key={state}
            onClick={() =>
              onChange({
                ...filters,
                ...filtersOfState(isActive ? null : state, [
                  ...memberNames.keys(),
                ]),
              })
            }
            type="button"
          >
            <span className="flex items-center gap-1.5">
              <Icon aria-hidden className="size-4 text-(--tone)" />
              <span className="min-w-5 rounded-full bg-(--tone-soft) px-1.5 text-center font-semibold text-(--tone) text-[0.6875rem] tabular-nums leading-5">
                {count > MAX_COUNT ? `${MAX_COUNT}+` : count}
              </span>
            </span>
            <span className="max-w-full truncate">{t(labelKey)}</span>
          </button>
        )
      })}
    </div>
  )
}
