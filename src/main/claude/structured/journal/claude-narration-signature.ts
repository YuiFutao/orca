/** Only the observed signature metadata enum (2 → 1 → 8), never encrypted payload text. */
export function isClaudeNarrationSignature(signature: unknown): boolean {
  if (
    typeof signature !== 'string' ||
    signature.length > 131072 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(signature)
  ) {
    return false
  }
  let bytes: Buffer = Buffer.from(signature, 'base64')
  for (const field of [2, 1, 8]) {
    const child = lengthField(bytes, field)
    if (!child) {
      return false
    }
    bytes = child
  }
  return bytes.equals(Buffer.from('narration', 'utf8'))
}

function lengthField(bytes: Buffer, wanted: number): Buffer | null {
  let offset = 0
  let found: Buffer | null = null
  const integer = (): number | null => {
    let value = 0
    for (let shift = 0; shift <= 28 && offset < bytes.length; shift += 7) {
      const byte = bytes[offset++]!
      value += (byte & 127) * 2 ** shift
      if (byte < 128) {
        return Number.isSafeInteger(value) ? value : null
      }
    }
    return null
  }
  while (offset < bytes.length) {
    const tag = integer()
    if (tag === null || tag < 8) {
      return null
    }
    const field = Math.floor(tag / 8)
    const wire = tag % 8
    if (wire === 0) {
      if (integer() === null) {
        return null
      }
    } else if (wire === 1 || wire === 5) {
      offset += wire === 1 ? 8 : 4
    } else if (wire === 2) {
      const size = integer()
      if (size === null || offset + size > bytes.length) {
        return null
      }
      if (field === wanted) {
        if (found !== null) {
          return null
        }
        found = bytes.subarray(offset, offset + size)
      }
      offset += size
    } else {
      return null
    }
    if (offset > bytes.length) {
      return null
    }
  }
  return found
}
