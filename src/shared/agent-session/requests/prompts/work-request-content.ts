export type WorkRequestDraft = {
  requestId?: string
  expectedRevision?: number
  kind: 'operation' | 'decision' | 'follow-up'
  purpose?: string
  findings?: string
  operation?: string
  choices?: { label: string; description: string }[]
  followUpTo?: string
}

export function missingWorkRequestFields(draft: WorkRequestDraft): string[] {
  const required = ['purpose', 'findings', 'operation'] as const
  const missing: string[] = required.filter((key) => !draft[key]?.trim())
  if (!draft.choices?.length) {
    missing.push('choices')
  }
  draft.choices?.forEach((choice, index) => {
    if (!choice.label.trim()) {
      missing.push(`choices[${index}].label`)
    }
    if (!choice.description.trim()) {
      missing.push(`choices[${index}].description`)
    }
  })
  if (draft.kind === 'follow-up' && !draft.followUpTo) {
    missing.push('followUpTo')
  }
  return missing
}

export function workRequestQuestion(draft: WorkRequestDraft): string {
  return `${draft.purpose}\n\n${draft.findings}\n\n${draft.operation}`
}
