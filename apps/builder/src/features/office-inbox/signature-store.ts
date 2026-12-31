import { create } from "zustand"
import { persist } from "zustand/middleware"

type SignatureState = { isSigning: boolean; toggle: () => void }

/** Whether this computer's messages start with the name of who sent them. */
export const useSignatureStore = create<SignatureState>()(
  persist(
    (set) => ({
      isSigning: false,
      toggle: () => set(({ isSigning }) => ({ isSigning: !isSigning })),
    }),
    { name: "office-signature" },
  ),
)
