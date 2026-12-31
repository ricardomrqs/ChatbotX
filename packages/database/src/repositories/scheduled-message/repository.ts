import {
  and,
  type DatabaseClient,
  db,
  eq,
  inArray,
  lt,
  relationsFilterToSQL,
  sql,
} from "../../client"
import type {
  ScheduledMessageReason,
  ScheduledMessageStatus,
} from "../../partials"
import { scheduledMessageModel } from "../../schema"
import type { ScheduledMessageModel } from "../../types"
import { getPaginationWithDefaults } from "../../utils"

export type ScheduledMessageListInput = {
  workspaceId: string
  statuses?: readonly ScheduledMessageStatus[]
  conversationId?: string
  /** Member scope on the conversation, from `conversationMemberScope.where`. */
  conversationWhere?: Record<string, unknown>
  page: number
  perPage: number
}

const buildWhere = (
  input: Omit<ScheduledMessageListInput, "page" | "perPage">,
) => ({
  workspaceId: input.workspaceId,
  ...(input.statuses?.length && { status: { in: [...input.statuses] } }),
  ...(input.conversationId && { conversationId: input.conversationId }),
  ...(input.conversationWhere && { conversation: input.conversationWhere }),
})

export const scheduledMessageRepository = {
  async create(
    values: typeof scheduledMessageModel.$inferInsert,
    tx: DatabaseClient = db,
  ): Promise<ScheduledMessageModel> {
    const [row] = await tx
      .insert(scheduledMessageModel)
      .values(values)
      .returning()
    return row
  },

  /** What is still to go out, soonest first; what is over, latest first. */
  async listPaginated(
    input: ScheduledMessageListInput & { order: "asc" | "desc" },
    tx: DatabaseClient = db,
  ) {
    return await tx.query.scheduledMessageModel.findMany({
      where: buildWhere(input),
      orderBy: { sendAt: input.order, id: input.order },
      ...getPaginationWithDefaults(input),
      with: {
        createdBy: { columns: { id: true, name: true } },
        conversation: {
          columns: { id: true, contactId: true },
          with: {
            contact: { columns: { id: true, firstName: true, lastName: true } },
          },
        },
      },
    })
  },

  async count(
    input: Omit<ScheduledMessageListInput, "page" | "perPage">,
    tx: DatabaseClient = db,
  ): Promise<number> {
    return await tx.$count(
      scheduledMessageModel,
      relationsFilterToSQL(scheduledMessageModel, buildWhere(input)),
    )
  },

  async findByIds(
    input: { workspaceId: string; ids: readonly string[] },
    tx: DatabaseClient = db,
  ) {
    return await tx.query.scheduledMessageModel.findMany({
      where: { workspaceId: input.workspaceId, id: { in: [...input.ids] } },
      with: {
        conversation: {
          columns: { assignedUserId: true, assignedInboxTeamId: true },
        },
      },
    })
  },

  /** Changes rows only while they are in one of `from`; returns the changed ones. */
  async updateWhileIn(
    input: {
      workspaceId: string
      ids: readonly string[]
      from: readonly ScheduledMessageStatus[]
      set: Partial<
        Pick<
          ScheduledMessageModel,
          | "cancelOnReply"
          | "finishedAt"
          | "reason"
          | "sendAt"
          | "status"
          | "text"
        >
      >
    },
    tx: DatabaseClient = db,
  ): Promise<ScheduledMessageModel[]> {
    return await tx
      .update(scheduledMessageModel)
      .set({ ...input.set, updatedAt: new Date() })
      .where(
        and(
          eq(scheduledMessageModel.workspaceId, input.workspaceId),
          inArray(scheduledMessageModel.id, [...input.ids]),
          inArray(scheduledMessageModel.status, [...input.from]),
        ),
      )
      .returning()
  },

  /** Takes due messages for sending; no two callers ever get the same one. */
  async claimDue(
    input: { now: Date; limit: number },
    tx: DatabaseClient = db,
  ): Promise<ScheduledMessageModel[]> {
    const due = tx
      .select({ id: scheduledMessageModel.id })
      .from(scheduledMessageModel)
      .where(
        and(
          eq(scheduledMessageModel.status, "pending"),
          sql`${scheduledMessageModel.sendAt} <= ${input.now.toISOString()}`,
        ),
      )
      .orderBy(scheduledMessageModel.sendAt)
      .limit(input.limit)
      .for("update", { skipLocked: true })
    return await tx
      .update(scheduledMessageModel)
      .set({ status: "sending", updatedAt: input.now })
      .where(inArray(scheduledMessageModel.id, due))
      .returning()
  },

  /** Closes messages taken for sending before `before` and never finished. */
  async failInterrupted(
    input: { before: Date; now: Date },
    tx: DatabaseClient = db,
  ): Promise<number> {
    const rows = await tx
      .update(scheduledMessageModel)
      .set({
        status: "failed",
        reason: "interrupted" satisfies ScheduledMessageReason,
        finishedAt: input.now,
        updatedAt: input.now,
      })
      .where(
        and(
          eq(scheduledMessageModel.status, "sending"),
          lt(scheduledMessageModel.updatedAt, input.before),
        ),
      )
      .returning({ id: scheduledMessageModel.id })
    return rows.length
  },
}
