# Incident Recovery

For a failed code update:

1. Match the failed operation ID/time to `.wordpress-builder/updates/<id>.json`, the latest `.wordpress-builder/update-state.json`, target, scope and backup. New attempts record preflight stages too; an older verified receipt does not establish this attempt succeeded.
2. Inspect `failedStage`, structured `diagnostic` (category, exit status, signal, timeout and unknown outcome), `fileState` and any `recoveryFailedStage`. Keep credentials/raw process output private; stored diagnostics omit raw commands, stdout and stderr. An SSH error does not identify whether a write completed.
3. Resume that operation with the existing Delivery command; do not start another update/full deploy to bypass its pending receipt:

   ```bash
   node MJ-WP-builder.mjs --project . update recover <operation-id>
   ```

   No scope override or fresh local sync is allowed. It checks the original project/SSH/code identity, target lock, remote command completion, backup identity/checksum/archive, and selected file state before any restoration. Preserve the original failed record: linked attempts are saved under `.wordpress-builder/update-recoveries/`, with `updates/<id>.recovery.json` linking the latest result. Repeating a completed recovery returns its result without writing WordPress or replacing a later update receipt.
4. Interpret the file state and result using the table below. Missing sync results, mixed files, later edits or unreadable state remain `recovery-pending`. Continue read-only reconciliation against source/backup/known changes; never infer the writer from a hash. Legacy unguarded operations need the owner to confirm the old command ended; they allow baseline file/route readback reconciliation without restore/cache/rewrite writes. The new guard cannot prove completion of an old unguarded process.

   If several historical operations are pending, reconcile each original ID independently. A legacy operation whose actual files already match its own baseline may finish readback while another operation remains pending; an interrupted version-2 preflight with no sync stage may close without writes. Other pending operations still block guarded recovery, candidate restoration/cache writes and new update/full deploy. Never clear history or modify a failed receipt to unlock the next action.
5. Check the original URLs, declared aliases, assets and affected business values. Cache/rewrite/route acceptance can still be pending after files have been restored. Preserve newly saved inquiries and content; recovery never imports SQL, resets content state, or claims a PHP data migration was reversed.
6. Record treatment, remaining unknowns and reusable checks in the existing phase record. Automatic recovery covers the defined states; an unknown partial transfer or external edit needs scoped reconciliation before further code writes.

| Observed state | Action and truthful result |
| --- | --- |
| A version-2 stage record shows that code sync never started | Close as `failed-preflight`; no backup/code/cache replay |
| Cache/rewrite failed; files still equal the recorded candidate | Retain code, resume cache/rewrite and original-route acceptance; `verified` only after those checks |
| Files equal `beforeFiles`; no changed synchronization result was recorded | No file write; verify baseline, then `failed-no-file-changes` |
| Files equal baseline; the original operation or latest linked attempt proved its restore | Do not restore twice; finish acceptance, then `files-restored` |
| Files equal baseline after a lost restore response; the writer/outcome was not proven | Do not restore again; `baseline-verified`, without claiming `filesRestored` |
| Baseline files match before and after full original-URL/alias/asset checks; only heading skips remain | `baseline-reconciled-quality-pending` ends this file operation, while strict page verification stays failed. Keep the quality issues and use a normal strictly verified update to repair them; do not record a healthy code baseline or claim the site passed |
| Known candidate still present, original action requires restore and server command guard was used | Restore only the original theme/plugin scope, read back baseline, then verify |
| Files are mixed, differ from both recorded states, or cannot be read | Retain files, backup and both failures; `recovery-pending` |

The quality-pending result applies only to baseline reconciliation. HTTP errors, wrong redirects, missing H1/content markers, fatal output, unreadable or unchecked assets, incomplete reports and file drift remain blocking. Candidate updates and candidate recovery retain the strict heading checks. Restoring files does not revert later CMS content, so remaining heading defects are current observations, not automatically proven historical defects.

## Different baseline and candidate routes

An update can add pages or change aliases, headings and homepage markers. Restored old files need their old acceptance contract. Candidate acceptance still uses the original failed operation's frozen routes; a passing baseline does not establish that the candidate was published.

A successful deploy/update stores the contract and target identity under `.wordpress-builder/code-baseline.json.verification`, alongside **only the file scope actually verified in that operation**. Merged top-level hashes continue to detect drift. The next update automatically freezes this baseline contract only when one stored verification covers every selected `beforeFiles` hash and matches the target. Hash-only or insufficient-scope history retains the older shared-operation contract; it does not invent an old page list.

For a historical pending operation whose old and new routes differ, Codex can select the actual preserved before-project JSON:

```bash
node MJ-WP-builder.mjs --project . update recover <operation-id> --baseline-project <path-to-before-project.json>
```

The snapshot must explicitly contain non-empty `livePages` and match the original project's domain, WordPress path, theme, plugin and SSH identity. It supplies only routes, markers and aliases. Its bytes/hash and selected contract are recorded as `requestedBaselineVerification`; the label `owner-supplied-before-project` identifies the source without claiming it was historically verified. Only the baseline file branch can use it as `baselineVerification`. It cannot replace a different original verified baseline, override the scope/action or validate the candidate. Preserve the source snapshot privately; a malformed new input retains the last valid choice, and an incorrect owner-supplied choice may be corrected through another explicit linked attempt. Never edit the original failed receipt.

The command still checks target, lease, remote command completion, backup, actual file fingerprints, public URLs, declared redirects and rendered assets. After baseline acceptance, finish any separate data-migration readback before a new ordinary update and its candidate acceptance. File recovery does not undo database changes.

If a hosting challenge blocks the normal HTTP transport, retain that failure. Codex may obtain actual anonymous HTTP responses with its available browser tools and use the existing `verifyPages(..., {fetchImpl})` / `recoverCodeUpdate(..., dependencies, {baselineProject})` interfaces in a private task script. Preserve real status, headers, final URL, response bytes, resource results and manual-redirect semantics, with the target files checked before and after verification. An authenticated admin page, challenge page or a supplied PASS receipt is not public-route evidence. This does not introduce a shared browser executor or a CLI receipt-import bypass.

The target lease and server-side command guard have different jobs. The lease serializes operations; an inherited `flock` descriptor remains held while the old remote command/children execute after an SSH response is lost. Each guarded write also checks the current lease token, rejecting delayed commands from a released lease. Missing `flock` capability or an active guard stops before the next write; read-only checks may retry. An abandoned lease is not automatically stolen. This guard covers Builder code updates/recovery and standalone `media`/seed `content`; it cannot serialize arbitrary hPanel, wp-admin, REST, plugin or external-process writes. See the [Linux `flock` interface](https://man7.org/linux/man-pages/man1/flock.1.html). The server must actually support this lock; missing capability is a stop condition, not permission to continue with a local-only lock.

For standalone media/seed failures, follow the [selective reconciliation sequence](deployment.md) and preserve confirmed map/seed state. They take the shared lease and guard, but do not create code-update recovery receipts: `update recover` is not a general content undo command. A confirmed import followed by failed cleanup remains a nonzero result, with the imported ID retained; do not turn that cleanup error into a second upload or full-database restore.

A failed full first deployment has additional plugin/configuration/content side effects and follows its actual project policy in [backup and rollback](backup-rollback.md). Identify which actions occurred and the owned backup scope before recovery; a first publish may lack old owned code. Do not retry a destructive operation without understanding the failure, steal a lock automatically, or use a local database to overwrite live records.

When writes completed before a confirmed [hosting browser check](https://www.hostinger.com/support/hostinger-cdn-the-browser-verification-page/) blocked the final HTTP checks, retain the failed deployment outcome and reconcile the remaining plugin/configuration, imported-record, SEO and original-URL/resource checks on that target. A later scoped update verifies its own file/route changes; it does not complete those first-publish or inquiry/inbox checks, and must not manufacture a successful initial deployment receipt.
