import type {
  ScheduledMessageReason,
  ScheduledMessageStatus,
} from "@chatbotx.io/database/partials"
import { scheduledMessageRepository } from "@chatbotx.io/database/repositories"
import type { ScheduledMessageModel } from "@chatbotx.io/database/types"
import { createId } from "@chatbotx.io/utils"
import { BaseService } from "../base.service"
import {
  type ConversationMemberScope,
  conversationMemberScope,
} from "../conversation/member-scope"
import { conversationService } from "../conversation/service"
import {
  ChatbotXException,
  conflictException,
  notFoundException,
  validationException,
} from "../errors"
import { logger } from "../logger"
import { messageService } from "../message/service"

const DUE_BATCH_SIZE = 50
/** Past this delay (the server was off) the message no longer goes by itself. */
const MAX_DELAY_MS = 3 * 60 * 60 * 1000
const INTERRUPTED_AFTER_MS = 10 * 60 * 1000
const MAX_AHEAD_MS = 366 * 24 * 60 * 60 * 1000

const OPEN: readonly ScheduledMessageStatus[] = ["pending", "sending"]

const assertSendAt = (sendAt: Date): void => {
  const ahead = sendAt.getTime() - Date.now()
  if (ahead <= 0) {
    throw validationException("sendAt", "sendAt must be in the future")
  }
  if (ahead > MAX_AHEAD_MS) {
    throw validationException("sendAt", "sendAt must be within one year")
  }
}

class ScheduledMessageService extends BaseService {
  async create(input: {
    workspaceId: string
    conversationId: string
    text: string
    sendAt: Date
    cancelOnReply?: boolean
    createdById: string | null
  }) {
    assertSendAt(input.sendAt)
    return await scheduledMessageRepository.create({
      ...input,
      id: createId(),
    })
  }

  async list(input: {
    workspaceId: string
    statuses?: readonly ScheduledMessageStatus[]
    conversationId?: string
    page: number
    perPage: number
    scope?: ConversationMemberScope
  }) {
    const { scope, ...rest } = input
    const filter = {
      ...rest,
      conversationWhere: conversationMemberScope.where(scope),
    }
    const isOpenOnly =
      input.statuses !== undefined &&
      input.statuses.length > 0 &&
      input.statuses.every((status) => OPEN.includes(status))
    const [data, total] = await Promise.all([
      scheduledMessageRepository.listPaginated({
        ...filter,
        order: isOpenOnly ? "asc" : "desc",
      }),
      scheduledMessageRepository.count(filter),
    ])
    return { data, total, pageCount: Math.ceil(total / input.perPage) }
  }

  /** A pending message, or a failed one, which goes back to pending. */
  async update(input: {
    workspaceId: string
    id: string
    text?: string
    sendAt?: Date
    cancelOnReply?: boolean
    scope?: ConversationMemberScope
  }) {
    const { workspaceId, id, scope, text, sendAt, cancelOnReply } = input
    const [current] = await this.findInScope({ workspaceId, ids: [id], scope })
    if (!current) {
      throw notFoundException("Scheduled message not found")
    }
    if (sendAt || current.status === "failed") {
      assertSendAt(sendAt ?? current.sendAt)
    }
    const [updated] = await scheduledMessageRepository.updateWhileIn({
      workspaceId,
      ids: [id],
      from: ["pending", "failed"],
      set: {
        ...(text !== undefined && { text }),
        ...(sendAt && { sendAt }),
        ...(cancelOnReply !== undefined && { cancelOnReply }),
        status: "pending",
        reason: null,
        finishedAt: null,
      },
    })
    if (!updated) {
      throw conflictException(
        "This message was already sent or cancelled",
        "scheduledMessageClosed",
      )
    }
    return updated
  }

  /** Cancels the ones still waiting; the others are left as they are. */
  async cancel(input: {
    workspaceId: string
    ids: readonly string[]
    scope?: ConversationMemberScope
  }): Promise<{ cancelledIds: string[] }> {
    const visible = await this.findInScope(input)
    if (visible.length === 0) {
      return { cancelledIds: [] }
    }
    const cancelled = await scheduledMessageRepository.updateWhileIn({
      workspaceId: input.workspaceId,
      ids: visible.map(({ id }) => id),
      from: ["pending"],
      set: { status: "cancelled", finishedAt: new Date() },
    })
    return { cancelledIds: cancelled.map(({ id }) => id) }
  }

  /**
   * Sends what is due. A message is taken before it is sent and never taken
   * twice, so a crash can lose one (shown as failed) but never repeat it.
   */
  async sendDue(now = new Date()) {
    const interrupted = await scheduledMessageRepository.failInterrupted({
      before: new Date(now.getTime() - INTERRUPTED_AFTER_MS),
      now,
    })
    const due = await scheduledMessageRepository.claimDue({
      now,
      limit: DUE_BATCH_SIZE,
    })
    for (const message of due) {
      await this.finish(message, await this.send(message, now))
    }
    return { due: due.length, interrupted }
  }

  private async findInScope(input: {
    workspaceId: string
    ids: readonly string[]
    scope?: ConversationMemberScope
  }) {
    const rows = await scheduledMessageRepository.findByIds(input)
    return rows.filter(({ conversation }) =>
      conversationMemberScope.allows(input.scope, conversation),
    )
  }

  private async finish(
    message: ScheduledMessageModel,
    outcome: ScheduledMessageReason | "sent",
  ): Promise<void> {
    const status = { sent: "sent", replied: "cancelled" } as const
    await scheduledMessageRepository.updateWhileIn({
      workspaceId: message.workspaceId,
      ids: [message.id],
      from: ["sending"],
      set: {
        status:
          outcome === "sent" || outcome === "replied"
            ? status[outcome]
            : "failed",
        reason: outcome === "sent" ? null : outcome,
        finishedAt: new Date(),
      },
    })
  }

  private async send(
    message: ScheduledMessageModel,
    now: Date,
  ): Promise<ScheduledMessageReason | "sent"> {
    const { workspaceId, conversationId, createdById, text } = message
    if (now.getTime() - message.sendAt.getTime() > MAX_DELAY_MS) {
      return "tooLate"
    }
    try {
      const conversation = await conversationService.findByOrFail({
        where: { id: conversationId, workspaceId },
      })
      const contactInbox =
        await conversationService.resolveContactInboxForConversation({
          conversation,
          workspaceId,
        })
      const lastIncomingAt = contactInbox.lastIncomingMessageAt
      if (
        message.cancelOnReply &&
        lastIncomingAt &&
        new Date(lastIncomingAt) > message.createdAt
      ) {
        return "replied"
      }
      await messageService.assertManualSendWindowOpen({
        workspaceId,
        conversation,
        contactInbox,
        input: {},
        sendFrom: "inbox",
      })
      await messageService.createOutgoing({
        conversation,
        contactInbox,
        input: { text },
        ...(createdById && { user: { id: createdById } }),
        sendFrom: "inbox",
      })
      return "sent"
    } catch (err) {
      if (
        err instanceof ChatbotXException &&
        err.code === "messagingWindowClosed"
      ) {
        return "windowClosed"
      }
      logger.error(
        { err, workspaceId, scheduledMessageId: message.id },
        "Scheduled message was not sent",
      )
      return "unknown"
    }
  }
}

export const scheduledMessageService = new ScheduledMessageService()
