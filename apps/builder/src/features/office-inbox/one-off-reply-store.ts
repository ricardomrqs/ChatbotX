import { create } from "zustand"

type OneOffReplyState = {
  /** Conversations whose next message leaves the responder as it is. */
  conversationIds: readonly string[]
  toggle: (conversationId: string) => void
}

/** "Reply once": the next message goes out and the robot keeps the conversation. */
export const useOneOffReplyStore = create<OneOffReplyState>((set) => ({
  conversationIds: [],
  toggle: (conversationId) =>
    set(({ conversationIds }) => ({
      conversationIds: conversationIds.includes(conversationId)
        ? conversationIds.filter((id) => id !== conversationId)
        : [...conversationIds, conversationId],
    })),
}))

// A message with files goes out in parts: the choice covers all of them.
const oneOffBatchIds = new Set<string>()

/** Whether this message is the one-off reply; asking uses the choice up. */
export const takeOneOffReply = (
  conversationId: string,
  batchId: string | undefined,
): boolean => {
  if (batchId !== undefined && oneOffBatchIds.has(batchId)) {
    return true
  }
  const { conversationIds, toggle } = useOneOffReplyStore.getState()
  if (!conversationIds.includes(conversationId)) {
    return false
  }
  toggle(conversationId)
  if (batchId !== undefined) {
    oneOffBatchIds.add(batchId)
  }
  return true
}
