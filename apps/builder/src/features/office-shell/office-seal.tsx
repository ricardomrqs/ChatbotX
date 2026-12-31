import { cn } from "@chatbotx.io/ui/lib/utils"

/** The office's initial on a blue square, the same mark its CRM uses. */
export const OfficeSeal = ({
  className,
  name,
}: {
  className?: string
  name: string
}) => (
  <span
    aria-hidden
    className={cn(
      "grid size-7 shrink-0 place-items-center rounded-[7px] bg-linear-to-b from-[#3577e6] to-[#2566d6] font-bold text-white",
      className,
    )}
  >
    {name.trim().slice(0, 1).toUpperCase()}
  </span>
)
