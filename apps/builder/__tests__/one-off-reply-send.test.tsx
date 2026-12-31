import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, expect, test, vi } from "vitest"
import { useStore } from "zustand"

const createMessage = vi.hoisted(() => vi.fn())

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}))
vi.mock("@/hooks/routing", () => ({ useWorkspaceId: () => "w1" }))
vi.mock("@/lib/orpc/orpc", () => ({ client: {} }))
vi.mock("@/lib/log", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}))
vi.mock("@/features/messages/actions/create-message.action", () => ({
  createMessageAction: createMessage,
}))

const { createChatStore } = await import("@/features/chat/store/chat-store")
const store = createChatStore({
  activeConversationId: "c1",
  conversations: ["c1", "c2"].map((id) => ({
    id,
    workspaceId: "w1",
    messages: [],
  })) as never,
})
vi.mock("@/features/chat/store/chat-store-provider", () => ({
  useChatStore: <T,>(
    selector: (state: ReturnType<typeof store.getState>) => T,
  ) => useStore(store, selector),
}))

const { useSendQueueRunner } = await import(
  "@/features/messages/lib/use-send-queue-runner"
)
const { enqueueSend } = await import("@/features/messages/lib/send-queue")
const { useOneOffReplyStore } = await import(
  "@/features/office-inbox/one-off-reply-store"
)

let root: Root | null = null

afterEach(() => {
  act(() => root?.unmount())
})

/** Lets React and the queue's timers settle until `isDone`, or gives up. */
const settle = async (isDone: () => boolean) => {
  for (let tries = 0; tries < 200 && !isDone(); tries++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  }
}

test("a one-off reply never pauses the robot, and a usual one does", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  createMessage.mockResolvedValue({ data: { id: "m" } })
  const onSubmitted = vi.fn()
  const Runner = () => {
    useSendQueueRunner({ onSubmitted })
    return null
  }
  useOneOffReplyStore.getState().toggle("c1")
  root = createRoot(document.createElement("div"))
  act(() => root?.render(<Runner />))
  const send = (conversationId: string, clientId: string) =>
    act(() => {
      store.getState().updateSendQueue(conversationId, (queue) =>
        enqueueSend(queue, {
          clientId,
          optimisticMessageId: `opt-${clientId}`,
          input: { text: clientId, clientId } as never,
        }),
      )
    })

  send("c1", "once")
  await settle(() => createMessage.mock.calls.length === 1)
  expect(createMessage.mock.calls[0]?.[2]).toMatchObject({
    isOneOffReply: true,
  })
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  expect(onSubmitted).not.toHaveBeenCalled()

  send("c2", "usual")
  await settle(() => onSubmitted.mock.calls.length === 1)
  expect(onSubmitted).toHaveBeenCalledWith("c2")
  expect(createMessage.mock.calls[1]?.[2]).not.toHaveProperty("isOneOffReply")
})
