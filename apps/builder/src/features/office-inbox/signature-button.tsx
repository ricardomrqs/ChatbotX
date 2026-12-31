"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { cn } from "@chatbotx.io/ui/lib/utils"
import { SignatureIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useSignatureStore } from "./signature-store"

/** In the message box: starts every message with the sender's name. */
export function SignatureButton() {
  const t = useTranslations("officeInbox")
  const { isSigning, toggle } = useSignatureStore()
  const label = isSigning ? t("signatureOn") : t("signatureOff")
  return (
    <Button
      aria-label={t("signature")}
      aria-pressed={isSigning}
      className={cn("px-2 py-1.5 [&_svg]:size-5", isSigning && "text-primary")}
      onClick={toggle}
      title={label}
      type="button"
      variant="ghost"
    >
      <SignatureIcon aria-hidden />
    </Button>
  )
}
