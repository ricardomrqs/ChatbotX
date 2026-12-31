import { defineRelationsPart } from "drizzle-orm"
// biome-ignore lint/performance/noNamespaceImport: drizzle schema
import * as schema from "../schema"

export const scheduledMessageRelations = defineRelationsPart(schema, (r) => ({
  scheduledMessageModel: {
    conversation: r.one.conversationModel({
      from: r.scheduledMessageModel.conversationId,
      to: r.conversationModel.id,
      optional: false,
    }),
    createdBy: r.one.userModel({
      from: r.scheduledMessageModel.createdById,
      to: r.userModel.id,
    }),
  },
}))
