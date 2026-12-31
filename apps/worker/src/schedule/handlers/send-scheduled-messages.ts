import { scheduledMessageService } from "@chatbotx.io/business"
import { distributedLock } from "@chatbotx.io/redis"
import { logger } from "../../lib/logger"

const LOCK_TTL_SECONDS = 55

export const sendScheduledMessages = async () =>
  await distributedLock.runExclusive({
    key: "schedule:send-scheduled-messages",
    timeoutInSeconds: LOCK_TTL_SECONDS,
    fn: async () => {
      const result = await scheduledMessageService.sendDue()
      if (result.due > 0 || result.interrupted > 0) {
        logger.info(result, "Scheduled messages processed")
      }
      return result
    },
  })
