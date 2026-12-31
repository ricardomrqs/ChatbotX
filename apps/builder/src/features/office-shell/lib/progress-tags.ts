/** Tags the robot's flows give as a contact goes from the first message to a case. */
export const PROGRESS_TAGS = {
  started: "Primeiro contato",
  registered: "Caso registrado",
  stopped: "Parou de responder",
} as const

type Progress = keyof typeof PROGRESS_TAGS

/** How many of the period's new contacts got to each point, and the tag to list them by. */
export const progressOf = (
  tags: readonly { contacts: number; id: string; name: string }[],
): Record<Progress, { contacts: number; tagId: string | null }> => {
  const countOf = (name: string) => {
    const tag = tags.find((item) => item.name === name)
    return { contacts: tag?.contacts ?? 0, tagId: tag?.id ?? null }
  }
  return {
    started: countOf(PROGRESS_TAGS.started),
    registered: countOf(PROGRESS_TAGS.registered),
    stopped: countOf(PROGRESS_TAGS.stopped),
  }
}
