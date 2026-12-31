export type OfficeInboxSettings = {
  /** Address of the office's CRM; without it the CRM buttons are left out. */
  crmUrl: string | null
}

/** The contact's record in the CRM. */
export const crmContactUrl = (crmUrl: string, contactId: string): string => {
  const url = new URL("/whatsapp/contato", crmUrl)
  url.searchParams.set("contato", contactId)
  return url.href
}

/** The CRM's image editor: crop, rotate, join and save as PDF. */
export const crmImageEditorUrl = (
  crmUrl: string,
  { contactId, messageId }: { contactId: string; messageId: string },
): string => {
  const url = new URL("/whatsapp/imagens", crmUrl)
  url.searchParams.set("contato", contactId)
  url.searchParams.set("mensagem", messageId)
  return url.href
}
