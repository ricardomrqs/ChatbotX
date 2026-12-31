"use client"

import { createContext, type ReactNode, useContext } from "react"
import type { OfficeInboxSettings } from "./lib/office-inbox-settings"

const OfficeInboxContext = createContext<OfficeInboxSettings | null>(null)

/** Turns the simplified conversations screen on for everything below it. */
export const OfficeInboxProvider = ({
  children,
  settings,
}: {
  children: ReactNode
  settings: OfficeInboxSettings | null
}) => <OfficeInboxContext value={settings}>{children}</OfficeInboxContext>

/** The office screen's settings, or null on the standard Inbox. */
export const useOfficeInbox = () => useContext(OfficeInboxContext)
