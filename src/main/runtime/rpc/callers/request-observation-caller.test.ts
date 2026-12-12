import { expect, it } from 'vitest'
import { canRecordRequestObservation } from './request-observation-caller'

it('requires a transport-proven screen for display and answer receipts while allowing evidence-bound result verification', () => {
  for (const event of ['displayed', 'display-failed', 'answered'] as const) {
    expect(canRecordRequestObservation({ kind: 'desktop' }, event)).toBe(true)
    expect(canRecordRequestObservation({ kind: 'paired-device', deviceId: 'screen' }, event)).toBe(
      true
    )
    expect(canRecordRequestObservation({ kind: 'local-cli' }, event)).toBe(false)
    expect(
      canRecordRequestObservation({ kind: 'paired-device', deviceId: 'agent', agent: true }, event)
    ).toBe(false)
    expect(canRecordRequestObservation(undefined, event)).toBe(false)
  }
  expect(canRecordRequestObservation({ kind: 'local-cli' }, 'result-confirmed')).toBe(true)
})
