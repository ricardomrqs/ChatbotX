import { CLOSE_REASON_TAG_PREFIX } from "@chatbotx.io/business"

/** Tags the robot's flow gives when a contact rates the service ("Nota: Bom"). */
export const RATING_TAG_PREFIX = "Nota: "

/** Separates how conversations ended and were rated from the contacts' other tags. */
export const splitEndingTags = <T extends { name: string }>(
  tags: readonly T[],
): { endings: T[]; others: T[] } => {
  const isEnding = ({ name }: T) =>
    name.startsWith(CLOSE_REASON_TAG_PREFIX) ||
    name.startsWith(RATING_TAG_PREFIX)
  return {
    endings: tags.filter(isEnding),
    others: tags.filter((tag) => !isEnding(tag)),
  }
}
