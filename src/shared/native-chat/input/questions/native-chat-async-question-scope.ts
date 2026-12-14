export type AsyncQuestionSourceScope =
  | { kind: 'journal'; agent: string | null; sessionId: string | null; epoch: string | null }
  | {
      kind: 'transcript'
      agent: string | null
      sessionId: string | null
      transcriptPath: string | null
    }

export function asyncQuestionSourceScope(source: AsyncQuestionSourceScope): string {
  return source.kind === 'journal'
    ? JSON.stringify(['journal', source.agent, source.sessionId, source.epoch])
    : JSON.stringify(['transcript', source.agent, source.sessionId, source.transcriptPath])
}
