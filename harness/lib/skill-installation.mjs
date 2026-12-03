import {existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, symlinkSync, unlinkSync} from 'node:fs';
import {homedir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const installationRoot = fileURLToPath(new URL('../../', import.meta.url));
const expected = ['MJ-WP-builder', 'MJ-WP-builder-setup', 'MJ-WP-builder-content', 'MJ-WP-builder-design', 'MJ-WP-builder-delivery'];

function entryAt(path) {
  try { return lstatSync(path); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

function sameSourceLink(path, source) {
  if (!entryAt(path)?.isSymbolicLink()) return false;
  try { return realpathSync(path) === realpathSync(source); }
  catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ELOOP') throw error; }
  return false;
}

/** Register five complete sibling Skills; preserve every other installation. */
export function codexSkillInstallation({
  setup = false,
  repoRoot = installationRoot,
  destination = join(homedir(), '.agents', 'skills'),
  platform = process.platform,
  link = symlinkSync,
} = {}) {
  const source = resolve(repoRoot, '.agents', 'skills');
  const report = {source, destination: resolve(destination), layout: 'five-sibling-skills', ready: false, changed: false};
  const created = [];
  try {
    const manifest = JSON.parse(readFileSync(join(source, 'MJ-WP-builder', 'suite-manifest.json'), 'utf8'));
    const names = manifest.skills.map(skill => skill.name);
    if (names.length !== expected.length || expected.some(name => !names.includes(name))
      || expected.some(name => !existsSync(join(source, name, 'SKILL.md')))
      || !existsSync(join(repoRoot, 'MJ-WP-builder.mjs'))) {
      return {...report, status: 'invalid-source', next: 'Use a complete MJ-WP-builder checkout before installing its Skill suite.'};
    }
    report.builderVersion = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')).version;
    report.skills = expected.map(name => {
      const target = join(report.destination, name);
      const skillSource = join(source, name);
      return {name, source: skillSource, destination: target,
        status: !entryAt(target) ? 'missing' : sameSourceLink(target, skillSource) ? 'available' : 'conflict'};
    });
    const legacy = join(report.destination, 'wordpress-builder-suite');
    report.legacy = {destination: legacy, status: !entryAt(legacy) ? 'absent' : sameSourceLink(legacy, source) ? 'same-source' : 'conflict'};
    const conflicts = report.skills.filter(skill => skill.status === 'conflict').map(skill => skill.destination);
    if (report.legacy.status === 'conflict') conflicts.push(legacy);
    if (conflicts.length) {
      return {...report, status: 'conflict', conflicts, next: 'Inspect the conflicting Skill directories or links and select one complete source; existing Skills were preserved and no links were created.'};
    }
    const missing = report.skills.filter(skill => skill.status === 'missing');
    if (!setup) return {...report, status: missing.length ? 'not-installed' : 'available', ready: !missing.length,
      ...((missing.length || report.legacy.status === 'same-source') ? {next: 'Run node scripts/harness-doctor.mjs --setup from this checkout to register five sibling Skills and replace only its matching legacy suite link.'} : {})};
    if (missing.length) mkdirSync(report.destination, {recursive: true});
    for (const skill of missing) {
      link(skill.source, skill.destination, platform === 'win32' ? 'junction' : 'dir');
      created.push(skill);
    }
    if (!report.skills.every(skill => sameSourceLink(skill.destination, skill.source))) throw new Error('Skill link readback failed');
    if (report.legacy.status === 'same-source') {
      if (!sameSourceLink(legacy, source)) throw new Error('Legacy Skill link changed during setup');
      unlinkSync(legacy);
      report.legacy.status = 'removed';
    }
    report.skills.forEach(skill => { skill.status = 'available'; });
    report.changed = created.length > 0 || report.legacy.status === 'removed';
    return {...report, status: report.changed ? 'installed' : 'available', ready: true};
  } catch (error) {
    for (const skill of created.reverse()) {
      try {
        if (sameSourceLink(skill.destination, skill.source)) unlinkSync(skill.destination);
        else if (entryAt(skill.destination)) report.cleanupIncomplete = true;
      }
      catch { report.cleanupIncomplete = true; }
    }
    report.changed = report.cleanupIncomplete === true;
    return {...report, status: 'error', errorCode: error.code ?? 'INVALID_SUITE', next: 'Inspect the Skill source and directory permissions, then retry the setup step; no existing Skill was replaced.'};
  }
}
