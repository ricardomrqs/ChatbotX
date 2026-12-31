import { scheduledMessageService } from "@chatbotx.io/business"
import {
  assertConversationAccessForCaller,
  conversationScopeForCaller,
  type MemberScopeContext,
} from "@/lib/public-api/member-scope"
import { assertWorkspaceNotBlocked } from "@/lib/workspace-quota"
import { workspaceAuthorizedMidddleware } from "@/middlewares/auth"
import { authorizedAPI } from "@/orpc"
import {
  cancelScheduledMessagesPrivateRequest,
  cancelScheduledMessagesResponse,
  createScheduledMessagePrivateRequest,
  listScheduledMessagesPrivateRequest,
  listScheduledMessagesResponse,
  scheduledMessageResource,
  updateScheduledMessagePrivateRequest,
} from "../schema/scheduled-message"

/** The session caller, as the member-scope helpers read it. */
const memberScopeOf = (context: {
  workspace: MemberScopeContext["workspace"]
  workspaceMember: NonNullable<MemberScopeContext["member"]>
  user: NonNullable<MemberScopeContext["user"]>
}): MemberScopeContext => ({
  workspace: context.workspace,
  member: context.workspaceMember,
  user: context.user,
})

const TAGS = ["Messages"]
const PATH = "/workspaces/{workspaceId}/scheduled-messages"

export const scheduledMessagesAPI = {
  listAuthenticatedAPI: authorizedAPI
    .route({ method: "GET", path: PATH, tags: TAGS })
    .input(listScheduledMessagesPrivateRequest)
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .output(listScheduledMessagesResponse)
    .handler(async ({ context, input: { status, ...input } }) =>
      scheduledMessageService.list({
        ...input,
        statuses: status,
        scope: await conversationScopeForCaller(memberScopeOf(context)),
      }),
    ),

  createAuthenticatedAPI: authorizedAPI
    .route({ method: "POST", path: PATH, tags: TAGS })
    .input(createScheduledMessagePrivateRequest)
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .output(scheduledMessageResource)
    .handler(async ({ context, input }) => {
      await assertWorkspaceNotBlocked(context.workspace.ownerId)
      await assertConversationAccessForCaller(
        memberScopeOf(context),
        input.conversationId,
      )
      return await scheduledMessageService.create({
        ...input,
        createdById: context.user.id,
      })
    }),

  updateAuthenticatedAPI: authorizedAPI
    .route({ method: "PATCH", path: `${PATH}/{id}`, tags: TAGS })
    .input(updateScheduledMessagePrivateRequest)
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .output(scheduledMessageResource)
    .handler(async ({ context, input }) => {
      await assertWorkspaceNotBlocked(context.workspace.ownerId)
      return await scheduledMessageService.update({
        ...input,
        scope: await conversationScopeForCaller(memberScopeOf(context)),
      })
    }),

  cancelAuthenticatedAPI: authorizedAPI
    .route({ method: "POST", path: `${PATH}/cancel`, tags: TAGS })
    .input(cancelScheduledMessagesPrivateRequest)
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .output(cancelScheduledMessagesResponse)
    .handler(async ({ context, input }) =>
      scheduledMessageService.cancel({
        ...input,
        scope: await conversationScopeForCaller(memberScopeOf(context)),
      }),
    ),
}
