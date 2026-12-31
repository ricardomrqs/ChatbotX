"use client"

import { Button, buttonVariants } from "@chatbotx.io/ui/components/ui/button"
import { useSidebar } from "@chatbotx.io/ui/components/ui/sidebar"
import { ArrowUpRightIcon, PanelLeftIcon } from "lucide-react"
import { useTranslations } from "next-intl"

/** Opens and closes the menu, names the office and leads to its CRM. */
export function OfficeTopBar({
  crmUrl,
  name,
}: {
  crmUrl: string | null
  name: string
}) {
  const t = useTranslations("officeShell")
  const { state, toggleSidebar } = useSidebar()
  return (
    <header className="flex h-12 shrink-0 items-center gap-2.5 border-b bg-card px-4">
      <Button
        aria-label={t("toggleMenu")}
        className="-ms-2 text-muted-foreground"
        onClick={toggleSidebar}
        size="icon"
        type="button"
        variant="ghost"
      >
        <PanelLeftIcon className="rtl:rotate-180" />
      </Button>
      <p className="min-w-0 flex-1 truncate text-muted-foreground text-sm">
        {/* The open menu already shows it. */}
        {state === "collapsed" && name}
      </p>
      {crmUrl && (
        <a
          className={buttonVariants({
            className: "rounded-full",
            size: "sm",
            variant: "outline",
          })}
          href={crmUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          {t("openCrm")}
          <ArrowUpRightIcon aria-hidden />
        </a>
      )}
    </header>
  )
}
