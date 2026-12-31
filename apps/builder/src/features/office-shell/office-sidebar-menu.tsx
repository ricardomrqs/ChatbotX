"use client"

import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@chatbotx.io/ui/components/ui/sidebar"
import { cn } from "@chatbotx.io/ui/lib/utils"
import {
  CalendarClockIcon,
  ChevronDownIcon,
  HouseIcon,
  LayoutGridIcon,
} from "lucide-react"
import { usePathname } from "next/navigation"
import { useTranslations } from "next-intl"
import { type ComponentProps, useState } from "react"
import { NavMain } from "@/components/nav-main"

type Items = ComponentProps<typeof NavMain>["items"]

/** The sections used every day, by path segment; every other one is under "More tools". */
const GROUPS = [
  { labelKey: "service", segments: ["inbox", "contacts", "pipelines"] },
  {
    labelKey: "robot",
    segments: ["flows", "automated-responses", "ai-agents"],
  },
  { labelKey: "office", segments: ["dashboard", "settings"] },
] as const

const segmentOf = (url: string): string => url.split("/")[3] ?? ""

const TITLE_KEYS: Record<
  string,
  "conversations" | "funnel" | "keywords" | "questions" | "reports"
> = {
  "automated-responses": "keywords",
  dashboard: "reports",
  flows: "questions",
  inbox: "conversations",
  pipelines: "funnel",
}

/** The office's menu: the same sections (and permission rules) as the standard one, grouped by use. */
export function OfficeSidebarMenu({
  disabledTooltip,
  items,
  workspaceId,
}: {
  disabledTooltip: string
  items: Items
  workspaceId: string
}) {
  const t = useTranslations("officeShell")
  const pathname = usePathname()
  const { setOpen, state } = useSidebar()
  const daily = new Set<string>(GROUPS.flatMap(({ segments }) => segments))
  const rest = items.filter(({ url }) => !daily.has(segmentOf(url)))
  const isOnRest = rest.some(({ url }) => pathname.startsWith(url))
  const [isExpanded, setIsExpanded] = useState(false)
  const isRestOpen = (isExpanded || isOnRest) && state === "expanded"

  return (
    <>
      <NavMain
        items={[
          {
            title: t("home"),
            url: `/space/${workspaceId}/home`,
            icon: HouseIcon,
          },
        ]}
      />
      {GROUPS.map(({ labelKey, segments }) => {
        const group = segments.flatMap((segment) =>
          items
            .filter(({ url }) => segmentOf(url) === segment)
            .map((item) => {
              const titleKey = TITLE_KEYS[segment]
              return titleKey ? { ...item, title: t(titleKey) } : item
            }),
        )
        if (labelKey === "service" && group.length > 0) {
          group.splice(1, 0, {
            title: t("scheduled"),
            url: `/space/${workspaceId}/scheduled`,
            icon: CalendarClockIcon,
          })
        }
        return group.length > 0 ? (
          <NavMain
            disabledTooltip={disabledTooltip}
            items={group}
            key={labelKey}
            label={t(labelKey)}
          />
        ) : null
      })}
      {rest.length > 0 && (
        <SidebarGroup className="pb-0">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                aria-expanded={isRestOpen}
                className="h-9 text-muted-foreground"
                onClick={() => {
                  setOpen(true)
                  setIsExpanded(!isRestOpen)
                }}
                tooltip={t("moreTools")}
              >
                <LayoutGridIcon className="size-5!" />
                <span>{t("moreTools")}</span>
                <ChevronDownIcon
                  className={cn(
                    "ms-auto transition-transform group-data-[collapsible=icon]:hidden",
                    isRestOpen && "rotate-180",
                  )}
                />
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      )}
      {isRestOpen && <NavMain disabledTooltip={disabledTooltip} items={rest} />}
    </>
  )
}
