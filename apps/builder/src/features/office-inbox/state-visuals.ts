import {
  ArchiveIcon,
  BotIcon,
  ClockAlertIcon,
  type LucideIcon,
  UsersRoundIcon,
} from "lucide-react"
import type { OfficeConversationState } from "./lib/conversation-state"

/** Icon, label and tone of each state, the same in the list and on the home page. */
export const OFFICE_STATE_VISUALS = {
  bot: { icon: BotIcon, labelKey: "stateBot", tone: "office-tone-violet" },
  assigned: {
    icon: UsersRoundIcon,
    labelKey: "stateAssigned",
    tone: "office-tone-green",
  },
  waiting: {
    icon: ClockAlertIcon,
    labelKey: "stateWaiting",
    tone: "office-tone-amber",
  },
  archived: {
    icon: ArchiveIcon,
    labelKey: "stateArchived",
    tone: "office-tone-gray",
  },
} as const satisfies Record<
  OfficeConversationState,
  { icon: LucideIcon; labelKey: string; tone: string }
>
