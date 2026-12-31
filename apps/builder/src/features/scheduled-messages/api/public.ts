import { scheduledMessageService } from "@chatbotx.io/business"
import {
  possibleErrorsOnListingResource,
  possibleErrorsOnMutatingResource,
} from "@/lib/orpc/orpc-error-helper"
import {
  assertConversationAccessForCaller,
  conversationScopeForCaller,
  resolveSenderForCaller,
} from "@/lib/public-api/member-scope"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import {
  cancelScheduledMessagesRequest,
  cancelScheduledMessagesResponse,
  createScheduledMessageRequest,
  listScheduledMessagesRequest,
  listScheduledMessagesResponse,
  scheduledMessageResource,
  updateScheduledMessageRequest,
} from "../schema/scheduled-message"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("inbox")

export const scheduledMessagesPublicRouter = {
  list: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/scheduled-messages",
      summary: "List scheduled messages",
      description:
        "Returns the texts scheduled to be sent to conversations, with their status. With only `pending` and `sending` the next to go comes first; otherwise the latest comes first.",
      tags: ["Messages"],
    })
    .input(listScheduledMessagesRequest)
    .output(listScheduledMessagesResponse)
    .errors(possibleErrorsOnListingResource)
    .handler(async ({ context, input: { status, ...input } }) =>
      scheduledMessageService.list({
        ...input,
        statuses: status,
        workspaceId: context.workspace.id,
        scope: await conversationScopeForCaller(context),
      }),
    ),

  create: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/scheduled-messages",
      summary: "Schedule message to conversation",
      description:
        "Schedules one text to a conversation. It goes out within a minute of `sendAt` if the channel's messaging window (24 hours on WhatsApp) is still open then; otherwise it ends as `failed` with `reason: windowClosed` and nothing is sent. It does not stop the bot. This messages a real customer.",
      tags: ["Messages"],
    })
    .input(createScheduledMessageRequest)
    .output(scheduledMessageResource)
    .errors(possibleErrorsOnMutatingResource)
    .handler(async ({ context, input }) => {
      await assertConversationAccessForCaller(context, input.conversationId)
      return await scheduledMessageService.create({
        ...input,
        workspaceId: context.workspace.id,
        createdById: resolveSenderForCaller(context)?.id ?? null,
      })
    }),

  update: workspaceTokenAuthAPI
    .route({
      method: "PATCH",
      path: "/v1/scheduled-messages/{id}",
      summary: "Update scheduled message",
      description:
        "Changes the text or the time of a message that is still waiting. A failed one goes back to waiting and needs a new `sendAt`.",
      tags: ["Messages"],
    })
    .input(updateScheduledMessageRequest)
    .output(scheduledMessageResource)
    .errors(possibleErrorsOnMutatingResource)
    .handler(async ({ context, input }) =>
      scheduledMessageService.update({
        ...input,
        workspaceId: context.workspace.id,
        scope: await conversationScopeForCaller(context),
      }),
    ),

  cancel: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/scheduled-messages/cancel",
      summary: "Cancel scheduled messages",
      description:
        "Cancels up to 100 messages that are still waiting. One already sent, failed or cancelled is left as it is.",
      tags: ["Messages"],
    })
    .input(cancelScheduledMessagesRequest)
    .output(cancelScheduledMessagesResponse)
    .errors(possibleErrorsOnMutatingResource)
    .handler(async ({ context, input }) =>
      scheduledMessageService.cancel({
        ...input,
        workspaceId: context.workspace.id,
        scope: await conversationScopeForCaller(context),
      }),
    ),
}
