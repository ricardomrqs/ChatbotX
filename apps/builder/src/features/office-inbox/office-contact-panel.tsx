"use client"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@chatbotx.io/ui/components/ui/avatar"
import { Button, buttonVariants } from "@chatbotx.io/ui/components/ui/button"
import { Switch } from "@chatbotx.io/ui/components/ui/switch"
import { cn } from "@chatbotx.io/ui/lib/utils"
import { useQuery } from "@tanstack/react-query"
import {
  ArrowUpRightIcon,
  BotIcon,
  ChevronDownIcon,
  FileTextIcon,
  ImageIcon,
  MicIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { type ReactNode, useState } from "react"
import { useChatStore } from "@/features/chat/store/chat-store-provider"
import { contactDisplayName } from "@/features/contacts/lib/contact-display-name"
import { useAvatarUrl } from "@/features/contacts/utils"
import type { ListConversationItemResource } from "@/features/conversations/schema/resource"
import { isConversationActive } from "@/features/conversations/utils/bot-state"
import { useTimeDisplayFormat } from "@/features/workspaces/provider/workspace-display-settings-provider"
import { useWorkspaceId } from "@/hooks/routing"
import { authClient } from "@/lib/auth/auth-client"
import { orpc } from "@/lib/orpc/query"
import { crmContactUrl, crmImageEditorUrl } from "./lib/office-inbox-settings"
import { toneOf } from "./lib/tone-of"
import { OfficeTags } from "./office-conversation-item"
import { useOfficeInbox } from "./office-inbox-provider"
import { useResponder } from "./use-responder"

/** Rows shown before the client opens the CRM for the rest. */
const MAX_FACTS = 6
const MAX_FILES = 5

/**
 * The right column: who the client is, whether the robot answers, the case
 * as the client told it and the files, with the way into the CRM. `details`
 * (the complete contact panel) opens on demand.
 */
export function OfficeContactPanel({ details }: { details: ReactNode }) {
  const conversation = useChatStore((state) =>
    state.conversations.find((item) => item.id === state.activeConversationId),
  )
  return conversation ? (
    <Panel
      conversation={conversation}
      details={details}
      key={conversation.id}
    />
  ) : null
}

function Panel({
  conversation,
  details,
}: {
  conversation: ListConversationItemResource
  details: ReactNode
}) {
  const t = useTranslations("officeInbox")
  const crmUrl = useOfficeInbox()?.crmUrl
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const { contact } = conversation
  const name = contactDisplayName(contact)
  const avatarUrl = useAvatarUrl(contact)

  return (
    <div className="flex flex-col divide-y">
      <section className="flex flex-col items-center gap-2 px-4 pt-6 pb-5 text-center">
        <Avatar className="size-20">
          <AvatarImage alt="" className="object-cover" src={avatarUrl} />
          <AvatarFallback
            className={cn(
              "bg-(--tone-soft) font-semibold text-(--tone) text-2xl uppercase",
              toneOf(conversation.contactId),
            )}
          >
            {name?.slice(0, 2)}
          </AvatarFallback>
        </Avatar>
        <h2 className="max-w-full truncate font-semibold text-lg">{name}</h2>
        {contact?.tagPreview && (
          <OfficeTags
            className="max-w-full flex-wrap justify-center text-muted-foreground"
            tagCount={contact.tagCount ?? 0}
            tags={contact.tagPreview}
          />
        )}
        {crmUrl && (
          <a
            className={cn(
              buttonVariants(),
              "mt-2 w-full bg-(--office-link) text-white hover:bg-(--office-link)/90",
            )}
            href={crmContactUrl(crmUrl, conversation.contactId)}
            rel="noopener noreferrer"
            target="_blank"
          >
            {t("openInCrm")}
            <ArrowUpRightIcon aria-hidden />
          </a>
        )}
      </section>
      <RobotSwitch conversation={conversation} />
      <CaseFacts contactId={conversation.contactId} />
      <Files contactId={conversation.contactId} />
      <section className="px-4 py-3">
        <Button
          aria-expanded={isDetailsOpen}
          className="w-full justify-between px-0 hover:bg-transparent"
          onClick={() => setIsDetailsOpen((value) => !value)}
          type="button"
          variant="ghost"
        >
          {t("allDetails")}
          <ChevronDownIcon
            aria-hidden
            className={cn(
              "transition-transform",
              isDetailsOpen && "rotate-180",
            )}
          />
        </Button>
        {isDetailsOpen && <div className="pt-2">{details}</div>}
      </section>
    </div>
  )
}

function RobotSwitch({
  conversation,
}: {
  conversation: ListConversationItemResource
}) {
  const t = useTranslations("officeInbox")
  const { data: session } = authClient.useSession()
  const { chooseMember, chooseRobot, isChanging } = useResponder(conversation)
  const isOn = isConversationActive(conversation)
  return (
    <section className="flex items-center gap-3 px-4 py-4">
      <BotIcon aria-hidden className="size-6 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-sm">
          {isOn ? t("robotOn") : t("robotOff")}
        </p>
        <p className="text-muted-foreground text-xs">
          {isOn ? t("robotOnHint") : t("robotOffHint")}
        </p>
      </div>
      <Switch
        aria-label={t("robotOn")}
        checked={isOn}
        disabled={isChanging || !session}
        onCheckedChange={(checked) => {
          if (checked) {
            chooseRobot()
          } else if (session) {
            chooseMember(conversation.assignedUserId ?? session.user.id)
          }
        }}
      />
    </section>
  )
}

/** The contact's filled fields, from the query the details panel shares. */
function CaseFacts({ contactId }: { contactId: string }) {
  const t = useTranslations("officeInbox")
  const workspaceId = useWorkspaceId()
  const { data: contact } = useQuery(
    orpc.contactsAPIs.getContactAuthenticatedAPI.queryOptions({
      input: { workspaceId, contactId },
    }),
  )
  const facts = (contact?.customFields ?? [])
    .filter((field) => field.value.trim() !== "")
    .slice(0, MAX_FACTS)
  if (facts.length === 0) {
    return null
  }
  return (
    <section className="px-4 py-4">
      <h3 className="mb-2 font-semibold text-sm">{t("case")}</h3>
      <dl className="grid grid-cols-[minmax(5rem,auto)_1fr] gap-x-4 gap-y-1.5 text-sm">
        {facts.map((field) => (
          <div className="contents" key={field.id}>
            <dt className="max-w-32 text-muted-foreground">{field.name}</dt>
            <dd className="wrap-break-word line-clamp-3 min-w-0">
              {field.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

const FILE_ICON: Record<string, typeof FileTextIcon> = {
  image: ImageIcon,
  audio: MicIcon,
}

/** The latest files the client sent, among the messages on screen. */
function Files({ contactId }: { contactId: string }) {
  const t = useTranslations("officeInbox")
  const crmUrl = useOfficeInbox()?.crmUrl
  const messages = useChatStore((state) => state.messages)
  const { formatClock } = useTimeDisplayFormat()
  const files = messages
    .filter((message) => message.messageType === "incoming")
    .flatMap((message) =>
      (message.attachments ?? []).map((file) => ({ file, message })),
    )
    .slice(-MAX_FILES)
    .reverse()
  if (files.length === 0) {
    return null
  }
  return (
    <section className="px-4 py-4">
      <h3 className="mb-2 font-semibold text-sm">{t("files")}</h3>
      <ul className="space-y-3">
        {files.map(({ file, message }) => {
          const Icon = FILE_ICON[file.fileType] ?? FileTextIcon
          const isImage = file.fileType === "image"
          const label =
            file.fileType === "audio"
              ? t("audio")
              : (file.name ?? (isImage ? t("photo") : t("document")))
          return (
            <li className="flex items-center gap-3 text-sm" key={file.id}>
              <Icon
                aria-hidden
                className="size-5 shrink-0 text-muted-foreground"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate" title={label}>
                  {label}
                </span>
                <span
                  className="block text-muted-foreground text-xs"
                  suppressHydrationWarning
                >
                  {formatClock(new Date(message.createdAt), {
                    datePattern: "dd/MM",
                  })}
                </span>
              </span>
              {crmUrl && (
                <a
                  className="shrink-0 rounded-sm font-semibold text-(--office-link) text-[0.8125rem] hover:underline"
                  href={
                    isImage
                      ? crmImageEditorUrl(crmUrl, {
                          contactId,
                          messageId: message.id,
                        })
                      : crmContactUrl(crmUrl, contactId)
                  }
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {t("save")}
                </a>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
