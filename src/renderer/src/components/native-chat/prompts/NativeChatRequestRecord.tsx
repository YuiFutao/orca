import type { AskQuestion } from '../../../../../shared/native-chat/input/questions/native-chat-ask-types'
import { NativeChatQuestionText } from './NativeChatQuestionText'

export function NativeChatRequestRecord({
  questions
}: {
  questions: readonly Pick<AskQuestion, 'question' | 'options'>[]
}): React.JSX.Element {
  return (
    <div
      data-native-chat-request-record
      className="space-y-3 rounded-xl border border-border p-3 text-sm text-chat-foreground"
    >
      {questions.map((question) => (
        <div key={JSON.stringify(question)} className="space-y-2">
          <NativeChatQuestionText content={question.question} />
          <ul className="list-none space-y-1">
            {question.options.map((option) => (
              <li key={JSON.stringify(option)}>
                <NativeChatQuestionText content={option.label} />
                {option.description ? (
                  <NativeChatQuestionText content={option.description} />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
