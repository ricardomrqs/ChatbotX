const TONES = [
  "office-tone-blue",
  "office-tone-violet",
  "office-tone-green",
  "office-tone-amber",
  "office-tone-rose",
] as const

/** The colour of a contact's initials: always the same one for the same contact. */
export const toneOf = (contactId: string): (typeof TONES)[number] => {
  let sum = 0
  for (const character of contactId) {
    sum = (sum * 31 + (character.codePointAt(0) ?? 0)) % 9973
  }
  return TONES[sum % TONES.length] ?? TONES[0]
}
