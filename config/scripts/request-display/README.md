# Managed request display candidates

The maintained source separates request content, creation, renderer acknowledgement, the person's answer and verified results. A successful tool response only means that the request was recorded. Rendering never proves reading or performing an operation.

## Application paths

- `orca agent request create --input request.json --json` saves a self-contained operation, decision or linked follow-up in the current chat. All agents receive this route in the application's turn context. JSON fields are `kind`, `purpose`, `findings`, `operation`, and `choices: [{label, description}]`.
- Save JSON in a separate tool call, then invoke only the direct creation command with a literal input path. This lets the harness apply its existing question checks before the application reads the file. Creation returns the saved questions, content identity and observation time. The state API supplies the actual recorded user-answer evidence; a harness must compare these facts rather than treating CLI success or a quoted reply as permission.
- An incomplete request stays a draft and returns specific missing fields, a `requestId` and a revision. The same command repairs it with `requestId` and `expectedRevision`. An answered request is immutable.
- A follow-up requires `followUpTo` (the previous `itemId`) and that request's display and answer evidence. Neither a different question nor an earlier refusal supplies this evidence.
- `orca agent request state --request <itemId> --json` reads the saved state. `verify` additionally requires `--evidence <itemId>` for a subsequent user or completed-tool record. AI must assess that evidence before explicitly recording verification.
- Legacy Claude and Codex questions still render their complete saved content and choices outside the work disclosure. Marked Claude narration becomes guidance; unmarked reasoning remains private. Codex final-answer markers survive conversion and folding.
- A failed question dock reuses its saved card and callback in a recovery surface. The application records rendering separately; it never asks the person for an extra message to reveal buttons.

## Candidate preparation and updates

1. Work from an isolated checkout matching the runtime version. Finish the source gate and commit source changes. Never overwrite an installed application to prepare a candidate.
2. Run `config/scripts/request-display/prepare-request-display-candidate.ps1` with `InstalledDirectory`, a new `Destination`, and `PnpmModule` (the version-matched `pnpm.mjs`). This runs the source gate, builds the CLI and application, and stages a separate application without starting it. `BaseRef` selects the source gate's upstream baseline.
3. The candidate records the exact source commit, runtime version, archive digest, executable digest, unpacked bundle digests and validation receipt. Review these artifacts before requesting permission to switch. `screenVerified: false` remains false until a separate real-screen verification record exists.
4. Only the person closes and starts Orca. After explicit switch approval, the person can run `start-verified-request-display.ps1 -CandidateManifest <candidate.json>`. It checks the artifacts and refuses to close a running Orca or launch a mismatched candidate. AI never executes the launcher.
5. Managed applications do not apply unchecked stock updates. For a future update, `prepare-request-display-update.ps1` applies the maintained source delta to a new upstream checkout. Conflicts or a failed gate leave the candidate ineligible. Build against that update's matching runtime, repeat the incident replays, obtain switch approval and let the person start it.

Startup verification is part of the application and verified launcher. No independent resident watcher is added. If users bypass the verified launcher and run another application, its identity must be checked again; neither source control nor a previous deployment record proves which application is running.

## Preserve a trial candidate

After preparing a trial, `preserve-request-display-candidate.ps1 -CandidateManifest <candidate.json> -Destination <new-release-directory>` copies the verified application into a separate durable release directory. It verifies all existing digests before and after copying, retains the source identity and verification receipt, and puts a self-contained verified launcher beside the application. The launcher does not depend on the source checkout remaining at its old location.

Preservation never launches or stops an app, overwrites a release, changes the installed application, edits shortcuts, or selects the default release. A copy or verification failure leaves an unused directory for inspection. Selecting a preserved release still requires the agreed switch approval and real-screen/restart checks; copying does not make `screenVerified` true.

## Acceptance boundary

Source tests, fixture screenshots, a build, staging, activation and actual screen verification are separate evidence. Do not describe the user's Orca as repaired until the ordinary application shows the whole request and choices with work/thinking disclosures closed, and the restart/resume checks pass. Retain the old harness checks until this display route is verified and the person explicitly approves their removal. Conversation excerpts, signatures, screenshots of private conversations and deployment manifests stay outside Git.
