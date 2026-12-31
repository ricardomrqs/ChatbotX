import type { InboxUrlFilters } from "@/features/conversations/lib/conversation-filter-url"

/** Who has the conversation: the office list's tabs and the home page's numbers. */
export const OFFICE_CONVERSATION_STATES = [
  "bot",
  "assigned",
  "waiting",
  "archived",
] as const

export type OfficeConversationState =
  (typeof OFFICE_CONVERSATION_STATES)[number]

const UNASSIGNED = "unassigned"

/** The list filters a tab sets; the others are left as they are. */
type StateFilters = Pick<
  InboxUrlFilters,
  "assignedIds" | "botCategory" | "resolution"
>

const NO_STATE: StateFilters = {
  assignedIds: undefined,
  botCategory: undefined,
  resolution: undefined,
}

/** The list filters that show one state. `memberIds` are the workspace's users. */
export const filtersOfState = (
  state: OfficeConversationState | null,
  memberIds: readonly string[],
): StateFilters => {
  switch (state) {
    case "bot":
      return { ...NO_STATE, botCategory: "bot" }
    case "assigned":
      return {
        ...NO_STATE,
        botCategory: "human",
        assignedIds: memberIds.map((id) => `u_${id}`),
      }
    case "waiting":
      return { ...NO_STATE, botCategory: "human", assignedIds: [UNASSIGNED] }
    case "archived":
      return { ...NO_STATE, resolution: "closed" }
    default:
      return NO_STATE
  }
}

/** The state these filters show, or null when they show another selection. */
export const stateOfFilters = (
  filters: StateFilters,
): OfficeConversationState | null => {
  const assignees = filters.assignedIds ?? []
  if (filters.resolution === "closed") {
    return "archived"
  }
  if (filters.botCategory === "bot") {
    return assignees.length === 0 ? "bot" : null
  }
  if (filters.botCategory !== "human" || assignees.length === 0) {
    return null
  }
  if (assignees.length === 1 && assignees[0] === UNASSIGNED) {
    return "waiting"
  }
  return assignees.includes(UNASSIGNED) ? null : "assigned"
}

/** The conversations page showing one state. */
export const inboxUrlOfState = (
  workspaceId: string,
  state: OfficeConversationState,
  memberIds: readonly string[],
): string => {
  const { assignedIds, botCategory, resolution } = filtersOfState(
    state,
    memberIds,
  )
  const query = new URLSearchParams()
  if (botCategory) {
    query.set("botCategory", botCategory)
  }
  if (assignedIds?.length) {
    query.set("assignedIds", assignedIds.join(","))
  }
  if (resolution) {
    query.set("resolution", resolution)
  }
  return `/space/${workspaceId}/inbox?${query}`
}
