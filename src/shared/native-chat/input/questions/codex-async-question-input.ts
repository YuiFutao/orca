import type { AskPrompt, AskQuestion } from './native-chat-ask-types'

/** Return accepted immediately; nonblocking questions receive answers in later user messages ({questions:[{title, options?: string[]}]}). */
export const CODEX_ASYNC_QUESTION_TOOL = 'request_user_input_async'

export function parseCodexAsyncQuestionsInput(input: unknown): AskPrompt | null {
  if (!input || typeof input !== 'object' || !('questions' in input)) {
    return null
  }
  const rawQuestions = Array.isArray(input.questions) ? input.questions : []
  const questions: AskQuestion[] = []
  for (const raw of rawQuestions) {
    if (raw && typeof raw === 'object' && 'title' in raw && typeof raw.title === 'string') {
      const options: unknown[] = 'options' in raw && Array.isArray(raw.options) ? raw.options : []
      questions.push({
        question: raw.title,
        multiSelect: false,
        options: options.flatMap((value) => {
          if (typeof value === 'string') {
            return [{ label: value }]
          }
          if (
            value &&
            typeof value === 'object' &&
            'label' in value &&
            typeof value.label === 'string'
          ) {
            return [
              {
                label: value.label,
                ...('description' in value && typeof value.description === 'string'
                  ? { description: value.description }
                  : {})
              }
            ]
          }
          return []
        })
      })
    }
  }
  return questions.length > 0 ? { questions, replyAsMessage: true } : null
}

/** Codex's default `chat.skip_question` key (Ctrl+]) as legacy, kitty and modifyOtherKeys bytes;
 *  a remapped key is not seen. */
const CODEX_SKIP_QUESTION_INPUTS: ReadonlySet<string> = new Set([
  '\x1d',
  '\x1b[93;5u',
  '\x1b[93;5:1u',
  '\x1b[27;5;93~'
])

export function isCodexSkipQuestionInput(data: string): boolean {
  return CODEX_SKIP_QUESTION_INPUTS.has(data)
}
