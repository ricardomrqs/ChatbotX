import { create } from "zustand"

/** A conversation chosen in the list; some actions go by its contact. */
export type SelectedConversation = { contactId: string; id: string }

type SelectionState = {
  /** `null` while the list is not being selected. */
  selected: readonly SelectedConversation[] | null
  start: () => void
  stop: () => void
  toggle: (conversation: SelectedConversation) => void
  selectAll: (conversations: readonly SelectedConversation[]) => void
}

/** The conversations chosen to be changed together. */
export const useSelectionStore = create<SelectionState>((set) => ({
  selected: null,
  start: () => set({ selected: [] }),
  stop: () => set({ selected: null }),
  toggle: ({ contactId, id }) =>
    set(({ selected }) => {
      const current = selected ?? []
      return {
        selected: current.some((item) => item.id === id)
          ? current.filter((item) => item.id !== id)
          : [...current, { contactId, id }],
      }
    }),
  selectAll: (conversations) =>
    set({
      selected: conversations.map(({ contactId, id }) => ({ contactId, id })),
    }),
}))
