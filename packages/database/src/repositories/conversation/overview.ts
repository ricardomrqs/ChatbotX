import { and, db, eq, gte, isNull, type SQL, sql } from "../../client"
import { contactModel } from "../../schema/contact"
import { contactsToTagsModel } from "../../schema/contact-to-tag"
import { conversationModel } from "../../schema/conversation"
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

type OverviewInput = {
  workspaceId: string
  since: Date
  /** The caller's conversation scope; `undefined` = the whole workspace. */
  scope?: SQL
}

const listed = ({ scope, workspaceId }: Omit<OverviewInput, "since">) =>
  and(
    eq(conversationModel.workspaceId, workspaceId),
    // As the inbox list does: a blocked contact is not work to be done.
    isNull(contactModel.blockedAt),
    scope,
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
    .where(
      and(
        listed(input),
        gte(conversationModel.createdAt, input.since),
        isNull(tagModel.deletedAt),
      ),
    )
    .groupBy(tagModel.id)
    .orderBy(sql`${contacts} DESC`, tagModel.name)
    .limit(input.limit)
}
