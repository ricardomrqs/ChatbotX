import { z } from "zod"

export const scheduledMessageStatuses = z.enum([
  "pending",
  "sending",
  "sent",
  "failed",
  "cancelled",
])
export type ScheduledMessageStatus = z.infer<typeof scheduledMessageStatuses>

/**
 * Why a scheduled message was not sent:
 * - `windowClosed`: the channel no longer accepts free text for this contact.
 * - `tooLate`: the server was off at the time and came back much later.
 * - `replied`: the contact wrote first and the message was to be dropped then.
 * - `interrupted`: the server stopped mid-send, so it may or may not have gone.
 * - `unknown`: any other failure.
 */
export const scheduledMessageReasons = z.enum([
  "windowClosed",
  "tooLate",
  "replied",
  "interrupted",
  "unknown",
])
export type ScheduledMessageReason = z.infer<typeof scheduledMessageReasons>
