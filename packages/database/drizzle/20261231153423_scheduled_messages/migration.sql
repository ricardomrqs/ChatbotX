CREATE TYPE "scheduledMessageReason" AS ENUM('windowClosed', 'tooLate', 'replied', 'interrupted', 'unknown');--> statement-breakpoint
CREATE TYPE "scheduledMessageStatus" AS ENUM('pending', 'sending', 'sent', 'failed', 'cancelled');--> statement-breakpoint
CREATE TABLE "ScheduledMessage" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"conversationId" bigint NOT NULL,
	"createdById" bigint,
	"text" text NOT NULL,
	"sendAt" timestamp(6) with time zone NOT NULL,
	"cancelOnReply" boolean DEFAULT false NOT NULL,
	"status" "scheduledMessageStatus" DEFAULT 'pending'::"scheduledMessageStatus" NOT NULL,
	"reason" "scheduledMessageReason",
	"finishedAt" timestamp(6) with time zone
);
--> statement-breakpoint
CREATE INDEX "ScheduledMessage_workspaceId_status_sendAt_idx" ON "ScheduledMessage" ("workspaceId","status","sendAt");--> statement-breakpoint
CREATE INDEX "ScheduledMessage_conversationId_idx" ON "ScheduledMessage" ("conversationId");--> statement-breakpoint
CREATE INDEX "ScheduledMessage_createdById_idx" ON "ScheduledMessage" ("createdById") WHERE "createdById" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "ScheduledMessage_due_idx" ON "ScheduledMessage" ("sendAt") WHERE "status" IN ('pending', 'sending');--> statement-breakpoint
ALTER TABLE "ScheduledMessage" ADD CONSTRAINT "ScheduledMessage_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ScheduledMessage" ADD CONSTRAINT "ScheduledMessage_conversationId_Conversation_id_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ScheduledMessage" ADD CONSTRAINT "ScheduledMessage_createdById_User_id_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;