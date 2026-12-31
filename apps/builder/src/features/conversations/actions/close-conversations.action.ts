"use server"

import { closeConversations } from "@chatbotx.io/business"
import { workspaceIdrequestParams } from "@/features/common/schema"
import { assertConversationAccessForCaller } from "@/lib/public-api/member-scope"
import { workspaceActionClient } from "@/lib/safe-action"
import { closeConversationsRequest } from "../schema/close"

export const closeConversationsAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(closeConversationsRequest)
  .action(
    async ({
      bindArgsParsedInputs: [workspaceId],
      ctx,
      parsedInput: { ids, reason },
    }) => {
      const caller = {
        workspace: ctx.workspace,
        member: ctx.workspaceMember,
        user: ctx.user,
      }
      await Promise.all(
        ids.map((id) => assertConversationAccessForCaller(caller, id)),
      )
      await closeConversations({
        workspaceId,
        ids,
        reason,
        userId: ctx.user.id,
        triggerHandler: "closeConversationsAction",
      })
    },
  )
