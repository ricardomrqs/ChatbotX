# Scheduled messages

A text a member (or a workspace token) leaves ready for one conversation, sent at a chosen time.

- **Data:** `ScheduledMessage` (`packages/database/src/schema/scheduled-message.ts`), status `pending → sending → sent | failed | cancelled`, with a `reason` when it did not go out.
- **Service:** `scheduledMessageService` (`packages/business/src/scheduled-message/service.ts`) creates, lists, updates, cancels and sends. Only `pending` rows can be changed or cancelled.
- **Sending:** the schedule worker runs `sendScheduledMessages` every minute. A row is claimed (`sending`) before the send and never sent twice: if the process dies in between, it ends as `interrupted`, because nobody can tell whether it went.
- **Not sent on purpose:** more than 3 hours late (`tooLate`, the server was off), messaging window closed (`windowClosed`), or `cancelOnReply` and the contact wrote first (`replied`).
- **UI:** office mode only (`OFFICE_INBOX`): the clock in the composer and the page `/space/{id}/scheduled`.
- **Public API:** `scheduledMessages.list|create|update|cancel`, also in the CLI and MCP.
