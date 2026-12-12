import { access, cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import {
  createPackageWithOptions,
  extractAll,
  extractFile,
  listPackage,
  statFile
} from '@electron/asar'

const [installedDirectory, destination, sourceCommit, proofFile] = process.argv.slice(2)
if (!installedDirectory || !destination || !/^[a-f0-9]{40}$/.test(sourceCommit ?? '')) {
  throw new Error('Expected installed directory, new candidate directory, and clean source commit.')
}
const proof = JSON.parse((await readFile(proofFile, 'utf8')).replace(/^\uFEFF/, ''))
if (proof.sourceCommit !== sourceCommit || proof.checks !== 'passed' || proof.build !== 'passed') {
  throw new Error('No passing source/build validation receipt for this commit.')
}
const root = process.cwd()
const installed = path.resolve(installedDirectory)
const candidate = path.resolve(destination)
if (
  candidate === installed ||
  candidate.startsWith(installed + path.sep) ||
  installed.startsWith(candidate + path.sep)
) {
  throw new Error('Candidate must be separate from the installed application.')
}
const sourcePackage = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const installedPackage = JSON.parse(
  extractFile(path.join(installed, 'resources', 'app.asar'), 'package.json').toString('utf8')
)
if (sourcePackage.version !== installedPackage.version) {
  throw new Error('Runtime and source versions differ; prepare a matching update worktree first.')
}
await mkdir(candidate, { recursive: false })
const staging = path.join(candidate, 'source-archive')
const application = path.join(candidate, 'application')
await cp(installed, application, { recursive: true, errorOnExist: true, force: false })
const candidateArchive = path.join(application, 'resources', 'app.asar')
const restoredUnpacked = []
for (const entry of listPackage(candidateArchive)) {
  const name = entry.replace(/^[\\/]/, '')
  const stat = statFile(candidateArchive, name)
  if (!stat.unpacked || stat.files) {
    continue
  }
  const target = path.join(`${candidateArchive}.unpacked`, name)
  try {
    await access(target)
  } catch {
    const builtSource = path.resolve(root, name)
    if (!builtSource.startsWith(root + path.sep)) {
      throw new Error('Archive path escaped the source root.')
    }
    await mkdir(path.dirname(target), { recursive: true })
    await cp(builtSource, target)
    restoredUnpacked.push(name)
  }
}
extractAll(candidateArchive, staging)
await cp(path.join(root, 'out'), path.join(staging, 'out'), { recursive: true })
const resources = path.join(application, 'resources')
await createPackageWithOptions(staging, path.join(resources, 'app.asar'), {
  unpackDir: '{out,resources}'
})
const digest = async (file) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex')
const files = {}
async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      await collect(file)
    } else if (entry.isFile()) {
      files[path.relative(resources, file).replaceAll(path.sep, '/')] = await digest(file)
    } else {
      throw new Error('Release inputs must be ordinary files, not links.')
    }
  }
}
await collect(path.join(resources, 'app.asar.unpacked'))
const manifest = {
  revision: '2026-12-12.v1',
  version: sourcePackage.version,
  sourceCommit,
  sourceCheckout: root,
  restoredUnpacked,
  validation: proof,
  application,
  executable: path.join(application, 'Orca.exe'),
  archiveSha256: await digest(path.join(resources, 'app.asar')),
  executableSha256: await digest(path.join(application, 'Orca.exe')),
  files,
  createdAt: new Date().toISOString(),
  screenVerified: false
}
await writeFile(
  path.join(resources, 'request-display-release.json'),
  `${JSON.stringify(manifest, null, 2)}\n`
)
await writeFile(path.join(candidate, 'candidate.json'), `${JSON.stringify(manifest, null, 2)}\n`)
console.log(
  JSON.stringify({
    application,
    sourceCommit,
    version: manifest.version,
    archiveSha256: manifest.archiveSha256,
    screenVerified: false
  })
)
