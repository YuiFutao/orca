import type { UpdateStatus } from '../../shared/updater/update-status-types'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { access, readFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'

export const REQUEST_DISPLAY_REVISION = '2026-12-12.v1'
export type RequestDisplayReleaseHealth = {
  revision: string
  artifact: 'verified' | 'unverified'
  sourceCommit?: string
  screenVerified: false
  reason?: string
}
let health: Promise<RequestDisplayReleaseHealth> | undefined
let managedStatus: UpdateStatus | null = null
let managedMessage: string | null = null

async function fileDigest(file: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) {
    hash.update(chunk)
  }
  return hash.digest('hex')
}

async function verifyRequestDisplayRelease(): Promise<RequestDisplayReleaseHealth> {
  try {
    const manifest = JSON.parse(
      await readFile(join(process.resourcesPath, 'request-display-release.json'), 'utf8')
    )
    const archive = await fileDigest(join(process.resourcesPath, 'app.asar'))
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
    for (const [name, expected] of Object.entries(manifest.files)) {
      const file = resolve(process.resourcesPath, name)
      if (
        !file.startsWith(resolve(process.resourcesPath) + sep) ||
        (await fileDigest(file)) !== expected
      ) {
        throw new Error('An unpacked application bundle changed.')
      }
    }
    return {
      revision: REQUEST_DISPLAY_REVISION,
      artifact: 'verified',
      sourceCommit: manifest.sourceCommit,
      screenVerified: false
    }
  } catch (error) {
    return {
      revision: REQUEST_DISPLAY_REVISION,
      artifact: 'unverified',
      screenVerified: false,
      reason: String(error)
    }
  }
}

/** Artifact integrity never claims that the person's screen or operation was verified. */
export function requestDisplayReleaseHealth(): Promise<RequestDisplayReleaseHealth> {
  return (health ??= verifyRequestDisplayRelease())
}

export async function initializeRequestDisplayRelease(): Promise<void> {
  if (typeof process.resourcesPath !== 'string') {
    return
  }
  try {
    await access(join(process.resourcesPath, 'request-display-release.json'))
  } catch {
    return
  }
  const state = await requestDisplayReleaseHealth()
  managedMessage =
    state.artifact === 'verified'
      ? 'This managed build preserves request display. Build and test the update candidate from the maintained source before switching applications.'
      : `Request display build verification failed. The application cannot report this repair as active. ${state.reason ?? ''}`
  managedStatus =
    state.artifact === 'verified'
      ? { state: 'idle' }
      : { state: 'error', message: managedMessage, userInitiated: false }
}

export function managedRequestDisplayUpdateMessage(): string | null {
  return managedMessage
}
export function managedRequestDisplayStartupStatus(): UpdateStatus | null {
  return managedStatus
}
