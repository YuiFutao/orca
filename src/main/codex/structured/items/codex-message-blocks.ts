import type { NativeChatBlock } from '../../../../shared/native-chat/native-chat-types'
import type { CodexThreadItem } from './codex-thread-item-identity'
import { readString, readTextContent } from '../../app-server/codex-item-field-readers'

export function codexMessageBlocks(item: CodexThreadItem): NativeChatBlock[] {
  const text =
    item.type === 'agentMessage'
      ? (readString(item, 'text') ?? readTextContent(item, 'content'))
      : readString(item, 'text')
  if (text !== null) {
    return [
      {
        type: 'text',
        text,
        ...(item.type === 'agentMessage' && item.phase === 'final_answer'
          ? { presentation: 'final-answer' }
          : {})
      }
    ]
  }
  const content = item.content
  if (!Array.isArray(content)) {
    return []
  }
  const blocks: NativeChatBlock[] = []
  for (const part of content) {
    if (typeof part !== 'object' || part === null) {
      continue
    }
    const partText = readString(part as Record<string, unknown>, 'text')
    if (partText !== null) {
      blocks.push({
        type: 'text',
        text: partText,
        ...(item.type === 'agentMessage' && item.phase === 'final_answer'
          ? { presentation: 'final-answer' }
          : {})
      })
      continue
    }
    const record = part as Record<string, unknown>
    if (record.type === 'image' && typeof record.url === 'string') {
      blocks.push({ type: 'image-ref', url: record.url })
    } else if (record.type === 'localImage' && typeof record.path === 'string') {
      blocks.push({ type: 'image-ref', path: record.path })
    }
  }
  return blocks
}
