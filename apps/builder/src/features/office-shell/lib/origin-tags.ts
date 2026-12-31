/** Tags the robot's flows give by where the contact came from ("Origem: Google Ads"). */
export const ORIGIN_TAG_PREFIX = "Origem: "

/** Separates where contacts came from (without the prefix) from their other tags. */
export const splitOriginTags = <T extends { name: string }>(
  tags: readonly T[],
): { origins: T[]; others: T[] } => ({
  origins: tags.flatMap((tag) =>
    tag.name.startsWith(ORIGIN_TAG_PREFIX)
      ? [{ ...tag, name: tag.name.slice(ORIGIN_TAG_PREFIX.length) }]
      : [],
  ),
  others: tags.filter((tag) => !tag.name.startsWith(ORIGIN_TAG_PREFIX)),
})
