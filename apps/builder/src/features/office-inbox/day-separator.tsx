"use client"

import { useFormatter, useTranslations } from "next-intl"

const DAY_MS = 24 * 60 * 60 * 1000

/** "Today", "Yesterday" or the date above the first message of each day. */
export function DaySeparator({
  at,
  previousAt,
}: {
  at: Date | string
  previousAt: Date | string | undefined
}) {
  const t = useTranslations("officeInbox")
  const format = useFormatter()
  const dayOf = (value: Date | string | number) =>
    format.dateTime(new Date(value), { dateStyle: "short" })
  const day = dayOf(at)
  if (previousAt !== undefined && dayOf(previousAt) === day) {
    return null
  }
  const now = Date.now()
  let label = format.dateTime(new Date(at), { dateStyle: "long" })
  if (day === dayOf(now)) {
    label = t("today")
  } else if (day === dayOf(now - DAY_MS)) {
    label = t("yesterday")
  }
  return (
    <p
      className="mx-auto my-2 w-fit rounded-lg bg-(--office-bubble-in) px-3 py-1 text-muted-foreground text-xs shadow-xs"
      suppressHydrationWarning
    >
      {label}
    </p>
  )
}
