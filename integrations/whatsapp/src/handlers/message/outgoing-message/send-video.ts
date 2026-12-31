import type { SendVideoStepSchema } from "@chatbotx.io/flow-config"
import type { MessageHandlers } from "@chatbotx.io/sdk"
import { Video } from "whatsapp-api-js/messages"
import type { WhatsappAuthValue } from "../../../schema"
import { buildWhatsappButtonMessages } from "./shared"

export function* convertFlowStepVideo(
  props: Parameters<
    MessageHandlers<WhatsappAuthValue, SendVideoStepSchema>["sendFlowStep"]
  >[0],
) {
  const { step, contact, quickReplies = [] } = props.data
  if (step.buttons.length + quickReplies.length === 0) {
    yield new Video(step.url)
    return
  }

  yield* buildWhatsappButtonMessages({
    flowId: props.data.flowId,
    flowVersionId: props.data.flowVersionId,
    buttons: step.buttons,
    quickReplies,
    metadata: props.data.metadata,
    bodyText: "",
    media: new Video(step.url),
    contactInboxId: contact.id,
  })
}
