import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {codexSkillInstallation} from '../../harness/lib/skill-installation.mjs';

const names = ['MJ-WP-builder', 'MJ-WP-builder-setup', 'MJ-WP-builder-content', 'MJ-WP-builder-design', 'MJ-WP-builder-delivery'];
const linkType = process.platform === 'win32' ? 'junction' : 'dir';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'builder-skills-'));
  const repoRoot = join(root, '中文 source (one)');
  const source = join(repoRoot, '.agents', 'skills');
  for (const name of names) {
    mkdirSync(join(source, name), {recursive: true});
    writeFileSync(join(source, name, 'SKILL.md'), `---\nname: ${name}\ndescription: Test fixture\n---\n`);
  }
  writeFileSync(join(source, 'MJ-WP-builder/suite-manifest.json'), JSON.stringify({skills: names.map(name => ({name}))}));
  writeFileSync(join(repoRoot, 'MJ-WP-builder.mjs'), '// fixture');
  writeFileSync(join(repoRoot, 'package.json'), JSON.stringify({version: '1.0.0'}));
  return {root, repoRoot, source, destination: join(root, 'user/.agents/skills')};
}

test('read-only Skill inspection does not create user directories', () => {
  const f = fixture();
  try {
    const result = codexSkillInstallation(f);
    assert.equal(result.status, 'not-installed');
    assert.equal(result.changed, false);
    assert.equal(result.skills.length, 5);
    assert.equal(existsSync(join(f.root, 'user')), false);
  } finally { rmSync(f.root, {recursive: true, force: true}); }
});

test('five complete sibling links preserve modules, cross-Skill resources, updates and other Skills', () => {
  const f = fixture();
  try {
    const resources = ['MJ-WP-builder-design/modules/detail/SKILL.md', 'MJ-WP-builder-design/references/layout.md',
      'MJ-WP-builder/scripts/wp.mjs', 'MJ-WP-builder/vendor/upstream/SKILL.md'];
    for (const path of resources) {
      mkdirSync(join(f.source, path, '..'), {recursive: true});
      writeFileSync(join(f.source, path), `Resource: ${path}`);
    }
    const other = join(f.destination, 'my-skill/SKILL.md');
    mkdirSync(join(other, '..'), {recursive: true});
    writeFileSync(other, 'Customer-owned skill');
    const result = codexSkillInstallation({...f, setup: true});
    assert.equal(result.status, 'installed');
    assert.equal(result.ready, true);
    assert.equal(result.builderVersion, '1.0.0');
    assert.equal(result.layout, 'five-sibling-skills');
    assert.equal(existsSync(join(f.destination, 'wordpress-builder-suite')), false);
    for (const name of names) {
      const target = join(f.destination, name);
      assert.equal(lstatSync(target).isSymbolicLink(), true);
      assert.equal(realpathSync(target), realpathSync(join(f.source, name)));
    }
    for (const path of resources) assert.equal(readFileSync(join(f.destination, path), 'utf8'), `Resource: ${path}`);
    assert.equal(readFileSync(join(f.destination, 'MJ-WP-builder-design/references/../../MJ-WP-builder-content/SKILL.md'), 'utf8'),
      readFileSync(join(f.source, 'MJ-WP-builder-content/SKILL.md'), 'utf8'));
    writeFileSync(join(f.source, 'MJ-WP-builder-content/SKILL.md'), 'Updated source');
    assert.equal(readFileSync(join(f.destination, 'MJ-WP-builder-content/SKILL.md'), 'utf8'), 'Updated source');
    assert.equal(readFileSync(other, 'utf8'), 'Customer-owned skill');
    const again = codexSkillInstallation({...f, setup: true});
    assert.equal(again.status, 'available');
    assert.equal(again.changed, false);
    assert.equal(codexSkillInstallation(f).ready, true);
  } finally { rmSync(f.root, {recursive: true, force: true}); }
});

test('a conflict in the fifth Skill is detected before any missing link is created', () => {
  for (const kind of ['directory', 'other-source', 'broken']) {
    const f = fixture();
    try {
      const conflict = join(f.destination, names[4]);
      mkdirSync(f.destination, {recursive: true});
      if (kind === 'directory') {
        mkdirSync(conflict);
        writeFileSync(join(conflict, 'user.txt'), 'Keep me');
      } else {
        const other = join(f.root, 'other');
        if (kind === 'other-source') mkdirSync(other);
        symlinkSync(other, conflict, linkType);
      }
      const before = kind === 'directory' ? readFileSync(join(conflict, 'user.txt'), 'utf8') : readlinkSync(conflict);
      const result = codexSkillInstallation({...f, setup: true});
      assert.equal(result.status, 'conflict');
      assert.equal(result.changed, false);
      assert.deepEqual(result.conflicts, [conflict]);
      assert.equal(existsSync(join(f.destination, names[0])), false);
      assert.equal(kind === 'directory' ? readFileSync(join(conflict, 'user.txt'), 'utf8') : readlinkSync(conflict), before);
    } finally { rmSync(f.root, {recursive: true, force: true}); }
  }
});

test('incomplete suite fails before writing the install target', () => {
  const f = fixture();
  try {
    rmSync(join(f.source, 'MJ-WP-builder-design'), {recursive: true});
    const result = codexSkillInstallation({...f, setup: true});
    assert.equal(result.status, 'invalid-source');
    assert.equal(existsSync(join(f.root, 'user')), false);
  } finally { rmSync(f.root, {recursive: true, force: true}); }
});

test('matching legacy suite link is removed only after all five sibling links are ready', () => {
  const f = fixture();
  try {
    const legacy = join(f.destination, 'wordpress-builder-suite');
    mkdirSync(f.destination, {recursive: true});
    symlinkSync(f.source, legacy, linkType);
    const before = codexSkillInstallation(f);
    assert.equal(before.legacy.status, 'same-source');
    assert.equal(before.changed, false);
    assert.equal(lstatSync(legacy).isSymbolicLink(), true);
    assert.equal(existsSync(join(f.destination, names[0])), false);
    const result = codexSkillInstallation({...f, setup: true});
    assert.equal(result.ready, true);
    assert.equal(result.legacy.status, 'removed');
    assert.equal(existsSync(legacy), false);
    for (const skill of result.skills) assert.equal(realpathSync(skill.destination), realpathSync(skill.source));
    assert.equal(existsSync(join(f.source, names[0], 'SKILL.md')), true);
    assert.equal(codexSkillInstallation({...f, setup: true}).changed, false);
  } finally { rmSync(f.root, {recursive: true, force: true}); }
});

test('foreign legacy directories, alternate sources and broken links are preserved', () => {
  for (const kind of ['directory', 'other-source', 'broken']) {
    const f = fixture();
    try {
      const legacy = join(f.destination, 'wordpress-builder-suite');
      mkdirSync(f.destination, {recursive: true});
      if (kind === 'directory') {
        mkdirSync(legacy);
        writeFileSync(join(legacy, 'user.txt'), 'Keep legacy');
      } else {
        const other = join(f.root, 'other');
        if (kind === 'other-source') mkdirSync(other);
        symlinkSync(other, legacy, linkType);
      }
      const before = kind === 'directory' ? readFileSync(join(legacy, 'user.txt'), 'utf8') : readlinkSync(legacy);
      const result = codexSkillInstallation({...f, setup: true});
      assert.equal(result.status, 'conflict');
      assert.equal(result.changed, false);
      assert.equal(existsSync(join(f.destination, names[0])), false);
      assert.equal(kind === 'directory' ? readFileSync(join(legacy, 'user.txt'), 'utf8') : readlinkSync(legacy), before);
    } finally { rmSync(f.root, {recursive: true, force: true}); }
  }
});

test('partial same-source installation is completed without replacing existing links', () => {
  const f = fixture();
  try {
    mkdirSync(f.destination, {recursive: true});
    const existing = join(f.destination, names[0]);
    symlinkSync(join(f.source, names[0]), existing, linkType);
    const before = readlinkSync(existing);
    assert.equal(codexSkillInstallation(f).ready, false);
    const result = codexSkillInstallation({...f, setup: true});
    assert.equal(result.ready, true);
    assert.equal(readlinkSync(existing), before);
    assert.equal(codexSkillInstallation({...f, setup: true}).changed, false);
  } finally { rmSync(f.root, {recursive: true, force: true}); }
});

test('interrupted link installation removes only links created in this attempt and retains legacy', () => {
  const f = fixture();
  try {
    mkdirSync(f.destination, {recursive: true});
    const existing = join(f.destination, names[0]);
    const legacy = join(f.destination, 'wordpress-builder-suite');
    symlinkSync(join(f.source, names[0]), existing, linkType);
    symlinkSync(f.source, legacy, linkType);
    let calls = 0;
    const result = codexSkillInstallation({...f, setup: true, link: (source, target, type) => {
      if (++calls === 3) throw Object.assign(new Error('Controlled permissions failure'), {code: 'EACCES'});
      symlinkSync(source, target, type);
    }});
    assert.equal(result.status, 'error');
    assert.equal(result.errorCode, 'EACCES');
    assert.equal(result.ready, false);
    assert.equal(result.changed, false);
    assert.equal(realpathSync(existing), realpathSync(join(f.source, names[0])));
    assert.equal(realpathSync(legacy), realpathSync(f.source));
    for (const name of names.slice(1)) assert.equal(existsSync(join(f.destination, name)), false);
    assert.equal(codexSkillInstallation({...f, setup: true}).ready, true);
  } finally { rmSync(f.root, {recursive: true, force: true}); }
});
