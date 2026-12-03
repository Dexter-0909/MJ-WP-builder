import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {shellQuote} from './ssh.mjs';

const start = '<!-- MJ-WP-builder:project:start -->';
const end = '<!-- MJ-WP-builder:project:end -->';
const cli = fileURLToPath(new URL('../../MJ-WP-builder.mjs', import.meta.url));
const suite = fileURLToPath(new URL('../../.agents/skills/', import.meta.url));
const router = join(suite, 'MJ-WP-builder', 'SKILL.md');

export function projectEntryCapsule(previous) {
  const first = previous.indexOf(start);
  const last = previous.indexOf(end);
  if ((first < 0) !== (last < 0) || (first >= 0 && (last < first || first !== previous.lastIndexOf(start) || last !== previous.lastIndexOf(end)))) throw new Error('Malformed managed project AGENTS capsule; preserve and repair it explicitly');
  const scope = first < 0 ? previous : previous.slice(first, last);
  const labels = [...scope.matchAll(/^- Current summary:/gm)];
  const pointers = [...scope.matchAll(/^- Current summary: \[[^\]\r\n]*\]\((?:<([^>\r\n]+)>|([^\s()<>]+))\)/gm)];
  if (labels.length > 1) throw new Error('Ambiguous current summary links; select one project summary before refreshing AGENTS.md');
  if (labels.length !== pointers.length) throw new Error('Current summary must contain a Markdown link; preserve and repair the project entry before continuing');
  const currentDocument = pointers[0]?.[1] ?? pointers[0]?.[2];
  return {first, last, currentDocument};
}

/** Update only the owned project capsule; preserve other project/user instructions. */
export function writeProjectAgents(root, project, {currentDocument, commandRoot = root} = {}) {
  const path = join(root, 'AGENTS.md');
  const previous = existsSync(path) ? readFileSync(path, 'utf8') : `# ${project.title}\n`;
  const {first, last, currentDocument: priorDocument} = projectEntryCapsule(previous);
  const document = currentDocument ?? priorDocument ?? 'docs/CURRENT.md';
  const documentPath = resolve(root, document);
  const documentRelative = relative(resolve(root), documentPath);
  if (isAbsolute(document) || documentRelative === '..' || documentRelative.startsWith(`..${sep}`) || !document.endsWith('.md') || /[<>\r\n]/.test(document) || documentPath === resolve(path)) throw new Error('Current summary must be a Markdown file within the customer project, separate from AGENTS.md');
  const documentLink = documentRelative.split(sep).join('/');
  const mode = project.mode ?? 'source';
  const command = `node ${shellQuote(cli)} --project ${shellQuote(commandRoot)}`;
  const capsule = `${start}
## Managed WordPress project

- Current summary: [Website state and next task](<${documentLink}>). Start here, then inspect only the source, configuration and actual target relevant to the request. Reconcile pending/unknown operations before retrying. Update this summary at delivery, meaningful changes or handoff; link existing preferences, design and history instead of duplicating them. Follow Setup's project-agents reference for portable configuration and receipts; this summary is not live acceptance.
- Project configuration: project.json declares domain, environment, mode, sourceProfile, paths and plugin pins. Confirm the actual WordPress destination and current state through inspection/readback; a configuration value or old receipt alone is not live acceptance. Creation mode: ${mode}/${project.sourceProfile ?? 'custom'}; environment defaults to production, recoveryPolicy to files-only.
- ${mode === 'external' ? 'Source custody is external. Preserve the existing theme, editor pages and plugins; inspect route ownership before scoped content writes. Do not provision, deploy, update, seed or synchronize local code.' : `Owned presentation: ${project.paths?.theme ?? 'theme'}/; business models and field definitions: ${project.paths?.plugin ?? 'plugin'}/. WordPress owns live field values, media and inquiries.`}
- Builder CLI for this installation: \`${command}\`. Recheck this path if the repository moves. Use this project's contract and checks, not the Builder repository's example values or tests.
- Matching Skill source: [MJ-WP-builder Router](<${router}>); complete Suite: [Skill directory](<${suite}>). These references and the CLI above belong to the same installation. At first entry or a changed task, consult this Router and only the selected domain/references. Reuse confirmed unchanged facts when continuing; a valid direct domain/module selection does not require a routing loop. Global installation makes the Suite discoverable but does not pin this project's tool version. If a path is missing or points to another installation, repair the source/Skill link before continuing; do not initialize or adopt this site again.
- Workflow: distinguish local preview, first publish, live content maintenance, live redesign/model extension and recovery through the Builder Router's workflow-routing reference. Inspect actual target/receipts and retain the unfinished step; mode expresses code custody, not publication stage. Local-only work does not authorize public provisioning; a published source project remains source.
- Content maintenance: add/import products, category pages, articles, media and Header menu entries using installed templates through Content's content-maintenance reference and supported destination CLI/API operations. A new record is not a new CPT. Local input files are not a live database mirror; no full deploy/reseed for ordinary content changes. Verify destination IDs/fields/template/classification and preserve newer remote edits.
- Check local source: \`${command} check\`. Remote inspect: \`${command} project inspect\`; remote acceptance: \`${command} verify\`; these require a configured remote destination. For local-only work, use the project's local preview/CMS workflow; missing remote SSH does not require hosting setup or publishing. Use the actual local preview or original live URL, backend save/readback and affected business flow; visual quality and inbox receipt need explicit evidence. Codex chooses available browser tools, page actions and evidence for the actual task; no fixed screenshot command or Chrome preparation is required. editor-audit applies only to enabled editor patterns, not ordinary Classic/ACF editing.
- Inquiry attachments: when requested, follow docs/INQUIRY-ATTACHMENTS.md and Content's forms contract. Keep optional bounded uploads in the owned business plugin, private persistent storage outside the web root, per-form authorized downloads and explicit business notification attachments; verify actual entry, downloads and matching inbox MIME bytes. Source gates do not establish mail delivery.
- Inquiry attribution: ${project.inquiryAttribution?.required===true?'required by this project; preserve the business-plugin module during redesign. For each actual form/route, the default strict path collects the eight currently bound attribution strings into private JSON, then runs verify-form prepare --route <route> --form-id <id> --fields <JSON> --attribution-file <private-file> before one browser submission using the returned marked fields. Run verify-form readback --operation <UUID> even if page confirmation fails; never automatically resubmit. Prepare only fixes private intent; readback covers its declared DB/attribution checks. If browser tooling cannot disclose the actual attribution values, follow the limited path in Content/Delivery: known defects still fail, and PARTIAL is not full attribution acceptance. Record browser confirmation, the same backend entry and matching real inbox receipt separately in docs/acceptance/. See docs/INQUIRY-ATTRIBUTION.md and Content’s forms reference.':'inspect the actual inquiry adapter before claiming global tracking; adding plugin code requires source custody. For ordinary entry verification, prepare the actual fields before one browser submission and read back the same operation; this does not establish attribution or inbox receipt.'}
- Inquiry adapter: verify-form supports Fluent Forms JSON fields, including native names and multi-select values. Select an existing custom marker with --marker-field <text-name> or --marker-email-field <email-name>; preserve the actual form schema. For the owned inquiry_attachments adapter, use Content's private --attachments-file manifest to verify saved bindings and file fingerprints. Other adapters use existing WordPress tools with the same pre-submit intent and exact same-entry readback boundary; record helper coverage honestly.
- Template CMS ownership: for owned Classic PHP page/CPT templates, bind one complete content editor to each template using native ACF Location Rules; switch complete groups, allow unrelated templates to own different schemas, reuse canonical fields at the data layer, and preserve hidden values. Verify native switching, save/reopen and return-to-template values. Rich category landing pages needing publishing/preview use a Page/CPT linked to taxonomy classification, with one public URL and an independent product query. Lightweight taxonomy archives may use term-field conditions. Follow Design's page-template/ACF contract; preserve historical external editor pages.
- Optional CMS modules: on owned or authorized new Builder-managed templates, define valid content for this project's fields and hide empty modules, wrappers and navigation together. Validate empty → one valid item → partial rows → delete last item through backend save/reopen and the original page; saved empty values must not revive legacy content. Follow Design's component contract and Delivery's visibility matrix with the customer's own design. Preserve external historical editor pages; missing required components remain acceptance failures.
- ${mode === 'source' ? 'Routine code maintenance uses update --scope theme|plugin|code; review PHP data migrations separately. Production database rollback is blocked; only explicitly disposable test sites may use full rollback.' : 'Install Builder Core only for authorized new managed pages; historical third-party editor pages stay with their native editor.'}
- Credentials, backups and private receipts belong in ignored .wordpress-builder/ and .backups/ with private permissions; never put secrets into Git or shared evidence.
- ${mode === 'source' ? 'Formal complete publication: read Delivery\'s indexing-release reference and docs/RELEASE-CHECKLIST.md. Review the actual homepage and selected core category content/SEO titles; other products/articles need not all be finished. Fill docs/release-checklist.json from actual review and existing formal release authorization, then directly run configure-seo --release to open native indexing and verify core URLs/sitemaps. Review deploy noindex requires an explicit reminder; manual fallback is Settings → Reading → uncheck Discourage search engines → Save, then read back. Do not report formal publication complete before confirmation. Preserve later native choices and Rank Math single-page/thank-you noindex.' : 'Native indexing and publication changes require the existing-site task scope; source release automation is blocked in external mode.'}
- Reuse existing user authorization. Before production writes identify the exact target, scope and recovery plan. Keep project-specific acceptance and failures in docs/acceptance/ or docs/process/.
${end}`;
  const text = first < 0 ? `${previous.trimEnd()}\n\n${capsule}\n`
    : previous.slice(0, first) + capsule + previous.slice(last + end.length);
  for (const name of ['acceptance', 'process']) mkdirSync(join(root, 'docs', name), {recursive: true});
  if (!existsSync(documentPath)) {
    mkdirSync(dirname(documentPath), {recursive: true});
    const entry = relative(dirname(documentPath), path).split(sep).join('/');
    writeFileSync(documentPath, `# Current website summary

Start with [project instructions](<${entry}>). This is a concise handoff, not a live status service. Its creation does not establish whether the site is new or already published.

- Last reconciled time and evidence: not recorded.
- Website target and current live result: not reconciled; inspect project configuration and the actual destination.
- Local changes not yet published: not reconciled.
- Pending task or operation with an unknown outcome: not reconciled; check existing receipts before retrying.
- Preferences, design and content structure: link the existing brief/design/field map and record only important decisions.
- Tool source and verified customer code: record the installation/ref and relevant deployment evidence when checked.
- History and acceptance: link the relevant existing project records.

At delivery, significant changes or handoff, reread and update the changed facts with their time/source. Preserve other contributors' entries. Keep credentials and raw private receipts in their existing private locations; summarize results and locations only. A moved project also needs its actual configuration and necessary operation/code-baseline records, which Git may omit.
`, {flag: 'wx'});
  }
  writeFileSync(path, text);
  return path;
}
