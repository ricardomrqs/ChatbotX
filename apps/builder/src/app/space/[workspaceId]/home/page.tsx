import {
  conversationMemberScope,
  getConversationDaySummary,
  getConversationOverview,
  getIdleConversations,
  workspaceMemberService,
} from "@chatbotx.io/business"
import { getIdFromParams } from "@chatbotx.io/utils"
import { notFound, redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { env } from "@/env"
import { listConversations } from "@/features/conversations/queries/list-conversations.query"
import {
  CONVERSATION_OVERVIEW_DEFAULT_DAYS,
  conversationOverviewRequest,
} from "@/features/conversations/schema/overview"
import type { ListConversationsResponse } from "@/features/conversations/schema/resource"
import { HOME_DAYS, OfficeHome } from "@/features/office-shell/office-home"
import { requireContactsAccess } from "@/lib/auth/require-workspace-permission"
import { getCurrentUserAndTargetWorkspace } from "@/lib/auth/utils"
import { conversationScopeForCaller } from "@/lib/public-api/member-scope"

const WAITING_ROWS = 6
const IDLE_DAYS = 7
const IDLE_ROWS = 20
const NOON = 12
const EVENING = 18

const hourIn = (timeZone: string | null): number =>
  Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: timeZone ?? undefined,
    }).format(new Date()),
  )

const dayPeriodOf = (hour: number): "morning" | "afternoon" | "evening" => {
  if (hour < NOON) {
    return "morning"
  }
  return hour < EVENING ? "afternoon" : "evening"
}

export default async function HomePage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const workspaceId = getIdFromParams(await params, "workspaceId")
  if (!workspaceId) {
    return notFound()
  }
  if (!env.OFFICE_INBOX) {
    return redirect(`/space/${workspaceId}`)
  }
  const search = await searchParams
  const day = HOME_DAYS.find((option) => option === search.day) ?? "today"
  // An unusable `days` in the address falls back to the usual period.
  const period = conversationOverviewRequest.safeParse(search)
  const days = period.success
    ? period.data.days
    : CONVERSATION_OVERVIEW_DEFAULT_DAYS
  const contactScope = await requireContactsAccess(workspaceId)
  const userAndWorkspace = await getCurrentUserAndTargetWorkspace(workspaceId)
  if (!userAndWorkspace) {
    return notFound()
  }
  const { targetWorkspace, targetWorkspaceMember, user } = userAndWorkspace

  const scope = await conversationScopeForCaller({
    workspace: { id: workspaceId },
    member: targetWorkspaceMember,
    user,
  })
  const [t, daySummary, overview, waiting, memberIds, idle] = await Promise.all(
    [
      getTranslations("officeShell"),
      getConversationDaySummary({
        workspaceId,
        timezone: targetWorkspace.timezone,
        day,
        scope,
      }),
      getConversationOverview({
        workspaceId,
        days,
        scope,
      }),
      listConversations(
        {
          workspaceId,
          botCategory: "human",
          assignedIds: ["unassigned"],
          perPage: WAITING_ROWS,
        },
        {
          includeEmailAndPhone: contactScope.canViewEmailAndPhone,
          scopeWhere: conversationMemberScope.where(scope),
        },
      ),
      workspaceMemberService.listUserIdsByWorkspaceId({ workspaceId }),
      getIdleConversations({
        workspaceId,
        days: IDLE_DAYS,
        limit: IDLE_ROWS,
        includeEmailAndPhone: contactScope.canViewEmailAndPhone,
        scope,
      }),
    ],
  )

  const hour = hourIn(targetWorkspace.timezone)
  const name = user.name || targetWorkspace.name
  const greeting = {
    morning: t("goodMorning", { name }),
    afternoon: t("goodAfternoon", { name }),
    evening: t("goodEvening", { name }),
  }[dayPeriodOf(hour)]

  return (
    <OfficeHome
      day={day}
      daySummary={daySummary}
      greeting={greeting}
      idle={idle}
      memberIds={memberIds}
      overview={overview}
      waiting={(waiting as ListConversationsResponse).data}
      workspaceId={workspaceId}
    />
  )
}
