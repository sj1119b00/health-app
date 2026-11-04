/** Presentation only: never extract JSON from prose or repair/coerce its contents.
 * Callers retain their raw-size limits and validate the entire parsed schema.
 */
export function parseAIJson(raw: string): unknown {
  const trimmed = raw.trim()
  const fence = /^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/.exec(trimmed)
  return JSON.parse(fence ? fence[1].trim() : trimmed)
}
