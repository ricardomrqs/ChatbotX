import {
  and,
  db,
  eq,
  exists,
  gte,
  isNull,
  lt,
  type SQL,
  sql,
} from "../../client"
import { isDirectConversationSql } from "../../queries/conversation"
import { contactModel } from "../../schema/contact"
import { contactsToTagsModel } from "../../schema/contact-to-tag"
import { conversationModel } from "../../schema/conversation"
import { pipelineItemModel, pipelineModel } from "../../schema/pipeline"
import { tagModel } from "../../schema/tag"

export type ConversationOverviewCounts = {
  /** Open, the bot answers. */
  bot: number
  /** Open, the bot is off and a member or a team is assigned. */
  assigned: number
  /** Open, the bot is off and nobody is assigned. */
  waiting: number
  archived: number
  /** Contacts whose conversation started since `since`. */
  newContacts: number
}

export type ConversationOverviewTag = {
  id: string
  name: string
  color: string | null
  contacts: number
}

export type ConversationDayPipeline = {
  id: string
  name: string
  items: number
}

export type IdleConversation = {
  id: string
  contactId: string
  fullName: string | null
  phoneNumber: string | null
  email: string | null
  /** Last message or other activity. */
  lastActivityAt: Date
}

type OverviewInput = {
  workspaceId: string
  since: Date
  /** End of the period, exclusive; now when absent. */
  until?: Date
  /** The caller's conversation scope; `undefined` = the whole workspace. */
  scope?: SQL
}

const listed = ({
  scope,
  workspaceId,
}: Omit<OverviewInput, "since" | "until">) =>
  and(
    eq(conversationModel.workspaceId, workspaceId),
    // As the inbox list does: a blocked contact is not work to be done.
    isNull(contactModel.blockedAt),
    scope,
  )

const startedIn = ({ since, until }: Pick<OverviewInput, "since" | "until">) =>
  and(
    gte(conversationModel.createdAt, since),
    until && lt(conversationModel.createdAt, until),
  )

/** Who answers the workspace's conversations, in one read. */
export async function countConversationsByResponder(
  input: OverviewInput,
): Promise<ConversationOverviewCounts> {
  const open = sql`${conversationModel.archivedAt} IS NULL`
  const unassigned = sql`${conversationModel.assignedUserId} IS NULL AND ${conversationModel.assignedInboxTeamId} IS NULL`
  const count = (condition: SQL) =>
    sql<number>`cast(count(*) FILTER (WHERE ${condition}) as int)`
  const [row] = await db
    .select({
      bot: count(sql`${open} AND ${conversationModel.botEnabled}`),
      assigned: count(
        sql`${open} AND NOT ${conversationModel.botEnabled} AND NOT (${unassigned})`,
      ),
      waiting: count(
        sql`${open} AND NOT ${conversationModel.botEnabled} AND ${unassigned}`,
      ),
      archived: count(sql`NOT (${open})`),
      newContacts: sql<number>`cast(count(DISTINCT ${conversationModel.contactId}) FILTER (WHERE ${gte(conversationModel.createdAt, input.since)}) as int)`,
    })
    .from(conversationModel)
    .innerJoin(contactModel, eq(contactModel.id, conversationModel.contactId))
    .where(listed(input))
  return row ?? { archived: 0, assigned: 0, bot: 0, newContacts: 0, waiting: 0 }
}

/** The tags of the contacts whose conversation started since `since`, most used first. */
export async function countNewContactsByTag(
  input: OverviewInput & { limit: number },
): Promise<ConversationOverviewTag[]> {
  const contacts = sql<number>`cast(count(DISTINCT ${conversationModel.contactId}) as int)`
  return await db
    .select({
      id: tagModel.id,
      name: tagModel.name,
      color: tagModel.color,
      contacts,
    })
    .from(conversationModel)
    .innerJoin(contactModel, eq(contactModel.id, conversationModel.contactId))
    .innerJoin(
      contactsToTagsModel,
      eq(contactsToTagsModel.contactId, conversationModel.contactId),
    )
    .innerJoin(tagModel, eq(tagModel.id, contactsToTagsModel.tagId))
    .where(and(listed(input), startedIn(input), isNull(tagModel.deletedAt)))
    .groupBy(tagModel.id)
    .orderBy(sql`${contacts} DESC`, tagModel.name)
    .limit(input.limit)
}

/** Contacts whose conversation started in the period. */
export async function countNewContacts(input: OverviewInput): Promise<number> {
  const [row] = await db
    .select({
      contacts: sql<number>`cast(count(DISTINCT ${conversationModel.contactId}) as int)`,
    })
    .from(conversationModel)
    .innerJoin(contactModel, eq(contactModel.id, conversationModel.contactId))
    .where(and(listed(input), startedIn(input)))
  return row?.contacts ?? 0
}

/** Every pipeline of the workspace with the items it received in the period. */
export async function countNewItemsByPipeline(
  input: OverviewInput,
): Promise<ConversationDayPipeline[]> {
  const visible = db
    .select({ one: sql`1` })
    .from(conversationModel)
    .innerJoin(contactModel, eq(contactModel.id, conversationModel.contactId))
    .where(
      and(
        listed(input),
        eq(conversationModel.contactId, pipelineItemModel.contactId),
      ),
    )
  return await db
    .select({
      id: pipelineModel.id,
      name: pipelineModel.name,
      items: sql<number>`cast(count(${pipelineItemModel.id}) as int)`,
    })
    .from(pipelineModel)
    .leftJoin(
      pipelineItemModel,
      and(
        eq(pipelineItemModel.pipelineId, pipelineModel.id),
        gte(pipelineItemModel.createdAt, input.since),
        input.until && lt(pipelineItemModel.createdAt, input.until),
        exists(visible),
      ),
    )
    .where(eq(pipelineModel.workspaceId, input.workspaceId))
    .groupBy(pipelineModel.id)
    .orderBy(pipelineModel.id)
}

/** Open direct conversations with no activity since `before`, the longest idle first, and how many there are. */
export async function listIdleConversations({
  before,
  limit,
  ...input
}: Pick<OverviewInput, "workspaceId" | "scope"> & {
  before: Date
  limit: number
}): Promise<{ total: number; conversations: IdleConversation[] }> {
  const activity = sql<Date>`COALESCE(${conversationModel.lastActivityAt}, ${conversationModel.createdAt})`
  const rows = await db
    .select({
      id: conversationModel.id,
      contactId: conversationModel.contactId,
      fullName: contactModel.fullName,
      phoneNumber: contactModel.phoneNumber,
      email: contactModel.email,
      lastActivityAt: activity.mapWith(conversationModel.createdAt),
      total: sql<number>`cast(count(*) OVER () as int)`,
    })
    .from(conversationModel)
    .innerJoin(contactModel, eq(contactModel.id, conversationModel.contactId))
    .where(
      and(
        listed(input),
        isNull(conversationModel.archivedAt),
        isDirectConversationSql(conversationModel.sourceId),
        lt(activity, before),
      ),
    )
    .orderBy(activity, conversationModel.id)
    .limit(limit)
  return {
    total: rows[0]?.total ?? 0,
    conversations: rows.map(({ total: _, ...conversation }) => conversation),
  }
}
