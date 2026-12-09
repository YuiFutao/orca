import { describe, expect, it } from 'vitest'
import type { ComputerActionResult } from '../../../shared/computer/computer-use-runtime-types'
import { rejectContradictedComputerAction } from './computer-action-verification-normalization'

describe('selection readback', () => {
  it('rejects a successful provider call whose requested selection did not take effect', () => {
    const result: ComputerActionResult = {
      snapshot: {
        id: 'selection-result',
        app: { name: 'Fixture', bundleId: null, pid: 1 },
        window: { title: 'Fixture', width: 100, height: 100 },
        coordinateSpace: 'window',
        treeText: '0 list item Item',
        elementCount: 1,
        focusedElementId: null
      },
      screenshot: null,
      screenshotStatus: { state: 'skipped', reason: 'no_screenshot_flag' },
      action: {
        path: 'accessibility',
        actionName: 'Select',
        verification: { state: 'unverified', reason: 'selection_mismatch' }
      }
    }

    expect(() => rejectContradictedComputerAction(result)).toThrow(
      expect.objectContaining({ code: 'verification_failed' })
    )
  })
})
