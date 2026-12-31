"use client"

import { FolderIcon, ImageIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import type { MessageResourceWithRelations } from "@/features/messages/schema/resource"
import { crmContactUrl, crmImageEditorUrl } from "./lib/office-inbox-settings"

const LINK_CLASS =
  "inline-flex items-center gap-1.5 rounded-sm font-semibold text-(--office-link) text-[0.8125rem] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"

/** What the team can do with the files a client sent: both open in the CRM. */
export function MessageFileActions({
  contactId,
  crmUrl,
  message,
}: {
  contactId: string
  crmUrl: string
  message: Pick<MessageResourceWithRelations, "id" | "attachments">
}) {
  const t = useTranslations("officeInbox")
  const files = message.attachments ?? []
  const hasImage = files.some((file) => file.fileType === "image")
  const hasOther = files.some((file) => file.fileType !== "image")
  return (
    <>
      {hasImage && (
        <a
          className={LINK_CLASS}
          href={crmImageEditorUrl(crmUrl, { contactId, messageId: message.id })}
          rel="noopener noreferrer"
          target="_blank"
        >
          <ImageIcon aria-hidden className="size-4" />
          {t("adjustImage")}
        </a>
      )}
      {hasOther && (
        <a
          className={LINK_CLASS}
          href={crmContactUrl(crmUrl, contactId)}
          rel="noopener noreferrer"
          target="_blank"
        >
          <FolderIcon aria-hidden className="size-4" />
          {t("saveToFolder")}
        </a>
      )}
    </>
  )
}
