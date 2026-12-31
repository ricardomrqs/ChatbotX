import { sql } from "drizzle-orm"
import {
  boolean,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core"
import {
  type ScheduledMessageReason,
  type ScheduledMessageStatus,
  scheduledMessageReasons,
  scheduledMessageStatuses,
} from "../partials/scheduled-message"
import {
  bigintAsString,
  sharedColumns,
  timestampConfig,
} from "../partials/shared"
import { userModel } from "./auth-user"
import { conversationModel } from "./conversation"
import { workspaceModel } from "./workspace"

export const scheduledMessageStatus = pgEnum(
  "scheduledMessageStatus",
  scheduledMessageStatuses.options as [
    ScheduledMessageStatus,
    ...ScheduledMessageStatus[],
  ],
)

export const scheduledMessageReason = pgEnum(
  "scheduledMessageReason",
  scheduledMessageReasons.options as [
    ScheduledMessageReason,
    ...ScheduledMessageReason[],
  ],
)

/** One text a member asked to be sent to a conversation at a given time. */
export const scheduledMessageModel = pgTable(
  "ScheduledMessage",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    conversationId: bigintAsString()
      .notNull()
      .references(() => conversationModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    createdById: bigintAsString().references(() => userModel.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    text: text().notNull(),
    sendAt: timestamp(timestampConfig).notNull(),
    /** Drop it when the contact writes before `sendAt`. */
    cancelOnReply: boolean().default(false).notNull(),
    status: scheduledMessageStatus().default("pending").notNull(),
    reason: scheduledMessageReason(),
    /** When it was sent, failed or was cancelled. */
    finishedAt: timestamp(timestampConfig),
  },
  (table) => [
    index("ScheduledMessage_workspaceId_status_sendAt_idx").on(
      table.workspaceId,
      table.status,
      table.sendAt,
    ),
    index("ScheduledMessage_conversationId_idx").on(table.conversationId),
    index("ScheduledMessage_createdById_idx")
      .on(table.createdById)
      .where(sql`${table.createdById} IS NOT NULL`),
    index("ScheduledMessage_due_idx")
      .on(table.sendAt)
      .where(sql`${table.status} IN ('pending', 'sending')`),
  ],
)
