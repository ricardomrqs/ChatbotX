import { getIdFromParams } from "@chatbotx.io/utils"
import { notFound } from "next/navigation"
import { ScheduledMessagesScreen } from "@/features/scheduled-messages/components/scheduled-messages-screen"
import { requireContactsAccess } from "@/lib/auth/require-workspace-permission"

export default async function ScheduledMessagesPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>
}) {
  const workspaceId = getIdFromParams(await params, "workspaceId")
  if (!workspaceId) {
    return notFound()
  }
  await requireContactsAccess(workspaceId)
  return <ScheduledMessagesScreen workspaceId={workspaceId} />
}
