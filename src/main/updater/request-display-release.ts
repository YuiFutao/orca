import type { UpdateStatus } from '../../shared/updater/update-status-types'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'

export const REQUEST_DISPLAY_REVISION = '2026-12-12.v1'
export type RequestDisplayReleaseHealth = {
  revision: string
  artifact: 'verified' | 'unverified'
  sourceCommit?: string
  screenVerified: false
  reason?: string
}

let health: RequestDisplayReleaseHealth | undefined

/** Artifact integrity never claims that the person's screen or operation was verified. */
export function requestDisplayReleaseHealth(): RequestDisplayReleaseHealth {
  if (health) {
    return health
  }
  try {
    const manifest = JSON.parse(
      readFileSync(join(process.resourcesPath, 'request-display-release.json'), 'utf8')
    )
    const archive = createHash('sha256')
      .update(readFileSync(join(process.resourcesPath, 'app.asar')))
      .digest('hex')
    if (
      manifest.revision !== REQUEST_DISPLAY_REVISION ||
      manifest.archiveSha256 !== archive ||
      !/^[a-f0-9]{40}$/.test(manifest.sourceCommit) ||
      manifest.version !== getAppEnvironment().getVersion() ||
      manifest.validation?.sourceCommit !== manifest.sourceCommit ||
      manifest.validation?.checks !== 'passed' ||
      manifest.validation?.build !== 'passed' ||
      Object.keys(manifest.files ?? {}).length === 0
    ) {
      throw new Error('The running archive does not match its managed source and build manifest.')
    }
    for (const [name, expected] of Object.entries(manifest.files ?? {})) {
      const file = resolve(process.resourcesPath, name)
      if (
        !file.startsWith(resolve(process.resourcesPath) + sep) ||
        createHash('sha256').update(readFileSync(file)).digest('hex') !== expected
      ) {
        throw new Error('An unpacked application bundle changed.')
      }
    }
    health = {
      revision: REQUEST_DISPLAY_REVISION,
      artifact: 'verified',
      sourceCommit: manifest.sourceCommit,
      screenVerified: false
    }
  } catch (error) {
    health = {
      revision: REQUEST_DISPLAY_REVISION,
      artifact: 'unverified',
      screenVerified: false,
      reason: String(error)
    }
  }
  return health
}

export function managedRequestDisplayUpdateMessage(): string | null {
  if (
    typeof process.resourcesPath !== 'string' ||
    !existsSync(join(process.resourcesPath, 'request-display-release.json'))
  ) {
    return null
  }
  const state = requestDisplayReleaseHealth()
  return state.artifact === 'verified'
    ? 'This managed build preserves request display. Build and test the update candidate from the maintained source before switching applications.'
    : `Request display build verification failed. The application cannot report this repair as active. ${state.reason ?? ''}`
}

export function managedRequestDisplayStartupStatus(): UpdateStatus | null {
  const message = managedRequestDisplayUpdateMessage()
  if (!message) {
    return null
  }
  return requestDisplayReleaseHealth().artifact === 'verified'
    ? { state: 'idle' }
    : { state: 'error', message, userInitiated: false }
}
