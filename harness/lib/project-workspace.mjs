import {constants, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, unlinkSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {basename, dirname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {slugify} from './config.mjs';
import {projectEntryCapsule, writeProjectAgents} from './project-agents.mjs';

const installation = fileURLToPath(new URL('../../', import.meta.url));
const sourceNames = new Set(['project.json', 'project.example.json', 'theme', 'plugin', 'config', 'vendor', 'src', 'app', 'public', 'package.json', 'composer.json', 'wp-config.php', 'wp-content', 'wp-admin', 'wp-includes', '.wordpress-builder', '.backups', '.deploy-state.json', '.content-state.json', '.seed-state.json']);
// Customer documents may already use these folders before source initialization.
const sharedPlanningRoots = new Set(['content', 'scripts']);

function entry(path) {
  try { return lstatSync(path); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

function physicalPath(path) {
  const missing = [];
  let parent = resolve(path);
  while (!entry(parent)) {
    missing.unshift(basename(parent));
    parent = dirname(parent);
  }
  return resolve(realpathSync(parent), ...missing);
}

function inside(path, parent) {
  const suffix = relative(parent, path);
  return suffix === '' || !isAbsolute(suffix) && suffix !== '..' && !suffix.startsWith(`..${sep}`);
}

function websiteAt(root) {
  if (existsSync(join(root, 'project.json')) || existsSync(join(root, 'wp-config.php'))
    || existsSync(join(root, 'theme')) && existsSync(join(root, 'plugin'))) return true;
  const agents = join(root, 'AGENTS.md');
  return entry(agents)?.isFile() && /<!-- MJ-WP-builder:workspace -->|<!-- MJ-WP-builder:project:start -->/.test(readFileSync(agents, 'utf8'));
}

function assertIndependent(root, sources) {
  const actual = physicalPath(root);
  for (const source of [installation, ...sources]) {
    const shared = physicalPath(source);
    if (inside(actual, shared) || inside(shared, actual)) throw new Error(
      `Website workspace must be separate from the Harness and source templates; neither directory may contain the other.\nWebsite: ${actual}\nHarness/template: ${shared}\nUse independent directories (for example, sibling tools/MJ-WP-builder and sites/my-site). Preserve existing files and correct the installation/project paths before retrying; no files were moved or deleted.`,
    );
  }
  for (let parent = dirname(actual); ; parent = dirname(parent)) {
    if (websiteAt(parent)) throw new Error(`Cannot create a website inside another website workspace: ${parent}`);
    if (dirname(parent) === parent) break;
  }
}

function sourcePath(path) {
  const parts = path.split(/[\\/]/);
  return sourceNames.has(parts[0]) || (parts.length === 1 || sharedPlanningRoots.has(parts[0])) && /\.(?:php|[cm]?js|jsx|tsx?|py|go|rs|java|rb|cs)$/i.test(path);
}

function inspectWorkspaceFiles(root, parent = '') {
  for (const item of readdirSync(join(root, parent), {withFileTypes: true})) {
    const name = join(parent, item.name);
    if (sourcePath(name)) throw new Error(`Workspace already contains source or website state (${name}); inspect and resume the original project: ${root}`);
    if (!item.isDirectory() || item.name === '.git' || item.name === '.codex' || item.name === 'node_modules') continue;
    const child = join(root, name);
    if (websiteAt(child)) throw new Error(`Workspace already contains another website; choose a separate website directory: ${child}`);
    inspectWorkspaceFiles(root, name);
  }
}

function inspectWorkspace(root, into) {
  const info = entry(root);
  if (!info) return [];
  if (!into) throw new Error(`Project already exists: ${root}`);
  if (!info.isDirectory() && !info.isSymbolicLink() || !lstatSync(physicalPath(root)).isDirectory()) throw new Error(`Workspace must be a directory: ${root}`);
  inspectWorkspaceFiles(root);
  const agents = join(root, 'AGENTS.md');
  if (entry(agents)) {
    if (!entry(agents).isFile()) throw new Error('Workspace AGENTS.md must be a regular file');
    const previous = readFileSync(agents, 'utf8');
    const capsule = projectEntryCapsule(previous);
    if (capsule.first >= 0 || /## Managed WordPress project/.test(previous)) throw new Error(`Workspace already has a managed website entry; reconcile the original project: ${root}`);
  }
  if (entry(join(root, '.git'))) {
    let files;
    try {
      files = execFileSync('git', ['-C', root, 'ls-files', '-z'], {encoding: 'utf8', stdio: 'pipe'}).split('\0').filter(Boolean);
      try {
        files.push(...execFileSync('git', ['-C', root, 'ls-tree', '-r', '--name-only', '-z', 'HEAD'], {encoding: 'utf8', stdio: 'pipe'}).split('\0').filter(Boolean));
      } catch (error) { if (error.status !== 128) throw error; } // An unborn preparation repository has no HEAD.
    }
    catch { throw new Error(`Cannot inspect the existing workspace Git repository: ${root}`); }
    if (files.some(sourcePath)) throw new Error(`Workspace Git history/index contains source files; inspect and resume the original project: ${root}`);
    return files.map(name => name.split('/').join(sep));
  }
  return [];
}

function regularPath(root, name) {
  const path = resolve(root, name);
  if (!inside(path, resolve(root))) throw new Error('Workspace document must remain within its project');
  let current = resolve(root);
  for (const part of relative(current, path).split(sep)) {
    current = join(current, part);
    if (entry(current)?.isSymbolicLink()) throw new Error(`Workspace document must not traverse a symbolic link: ${current}`);
  }
  return path;
}

function generatedSourceFiles(stage) {
  const files = new Set();
  for (const name of sharedPlanningRoots) {
    const directory = join(stage, name);
    if (!entry(directory)?.isDirectory()) continue;
    for (const file of readdirSync(directory, {recursive: true})) {
      if (lstatSync(join(directory, file)).isFile()) files.add(join(name, file));
    }
  }
  return files;
}

function publicationPlan(stage, root, documents, sourceFiles, trackedFiles) {
  const directories = [], files = [];
  function visit(parent = '') {
    for (const item of readdirSync(join(stage, parent), {withFileTypes: true})) {
      const name = join(parent, item.name);
      const target = regularPath(root, name);
      const prior = entry(target);
      if (item.isDirectory()) {
        if (prior && !prior.isDirectory()) throw new Error(`Workspace directory conflicts with a file: ${target}`);
        if (!prior) directories.push(name);
        visit(name);
      } else {
        if (!item.isFile() || prior && !prior.isFile()) throw new Error(`Workspace file type conflict: ${target}`);
        if (sourceFiles.has(name) && (prior || trackedFiles.has(name))) throw new Error(`Workspace conflicts with initialization source (${name}); inspect and resume the original project: ${root}`);
        if (documents.has(name)) {
          const previous = documents.get(name);
          const current = prior ? readFileSync(target) : undefined;
          if (current === undefined ? previous !== undefined : previous === undefined || !current.equals(previous)) throw new Error(`Workspace document changed during initialization; preserve and reconcile it: ${target}`);
          files.push({name, previous, mode: prior?.mode});
        } else if (!prior) files.push({name});
      }
    }
  }
  visit();
  // A complete project contract is published only after its source and entry.
  files.sort((left, right) => Number(left.name === 'project.json') - Number(right.name === 'project.json'));
  return {directories, files};
}

function replaceDocument(path, bytes, previous, mode) {
  if (!entry(path)?.isFile() || !readFileSync(path).equals(previous)) throw new Error(`Workspace document changed during initialization; preserve and reconcile it: ${path}`);
  const temporary = join(dirname(path), `.wordpress-init-${randomUUID()}`);
  try {
    writeFileSync(temporary, bytes, {flag: 'wx', mode: mode & 0o777});
    renameSync(temporary, path);
  } finally { if (existsSync(temporary)) unlinkSync(temporary); }
}

/** Generate privately; add new source files without replacing the customer's planning work. */
export function initializeProjectWorkspace({name, projectsRoot, into, git = true, sources = []}, build) {
  const slug = slugify(name);
  if (!slug || slug !== name) throw new Error('Project name must already be kebab-case (a-z, 0-9, hyphen).');
  const root = into ? resolve(into) : resolve(projectsRoot, slug);
  assertIndependent(root, sources);
  inspectWorkspace(root, into);
  const documents = new Map(['AGENTS.md', '.gitignore'].map(name => {
    const path = regularPath(root, name);
    const info = entry(path);
    if (info && !info.isFile()) throw new Error(`Workspace document must be a regular file: ${path}`);
    return [name, info ? readFileSync(path) : undefined];
  }));
  const previousAgents = documents.get('AGENTS.md');
  const stage = mkdtempSync(join(tmpdir(), 'wordpress-builder-init-'));
  try {
    build(stage);
    const sourceFiles = generatedSourceFiles(stage);
    if (previousAgents) writeFileSync(join(stage, 'AGENTS.md'), previousAgents);
    const project = JSON.parse(readFileSync(join(stage, 'project.json'), 'utf8'));
    writeProjectAgents(stage, project, {commandRoot: root});
    const document = projectEntryCapsule(readFileSync(join(stage, 'AGENTS.md'), 'utf8')).currentDocument;
    const summary = regularPath(root, document);
    if (entry(summary)) {
      if (!entry(summary).isFile()) throw new Error('Workspace current summary must be a regular file');
      writeFileSync(join(stage, document), readFileSync(summary));
    }
    const previousIgnore = documents.get('.gitignore');
    if (previousIgnore) {
      writeFileSync(join(stage, '.gitignore'), Buffer.concat([previousIgnore, Buffer.from('\n\n# MJ-WP-builder project files\n'), readFileSync(join(stage, '.gitignore'))]));
    }
    // Recheck after generation; never turn an intervening website into a fresh one.
    assertIndependent(root, sources);
    const trackedFiles = new Set(inspectWorkspace(root, into));
    const plan = publicationPlan(stage, root, documents, sourceFiles, trackedFiles);
    if (!entry(root)) {
      mkdirSync(dirname(root), {recursive: true});
      mkdirSync(root);
    }
    for (const name of plan.directories) mkdirSync(join(root, name));
    for (const {name: file, previous, mode} of plan.files) {
      const target = regularPath(root, file);
      if (previous) replaceDocument(target, readFileSync(join(stage, file)), previous, mode);
      else copyFileSync(join(stage, file), target, constants.COPYFILE_EXCL);
    }
    if (git && !entry(join(root, '.git'))) execFileSync('git', ['init', '-b', 'main'], {cwd: root, stdio: 'pipe'});
    return root;
  } finally { rmSync(stage, {recursive: true, force: true}); }
}
