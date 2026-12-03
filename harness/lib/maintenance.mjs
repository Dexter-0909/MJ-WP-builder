import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {projectFile} from './config.mjs';
import {shellQuote} from './ssh.mjs';
import {collectCmsAudit, auditStoredFields} from './cms-audit.mjs';

const STATE_FILE = '.content-state.json';

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function argValue(args, name, fallback = undefined) {
  const index = args.indexOf(name);
  return index >= 0 && index + 1 < args.length ? args[index + 1] : fallback;
}

export function hasFlag(args, name) {
  return args.includes(name);
}

export function firstPositional(args) {
  return args.filter(item => !item.startsWith('--'))[0];
}

function readState(root) {
  try {
    return JSON.parse(readFileSync(join(root, STATE_FILE), 'utf8'));
  } catch {
    return {};
  }
}

function writeState(root, state) {
  writeFileSync(join(root, STATE_FILE), JSON.stringify(state, null, 2) + '\n');
}

function stateKey(postType, slug) {
  return `${postType}:${slug}`;
}

function writeOperationSnapshot(root, kind, data) {
  const dir = join(root, '.backups', 'external-writes');
  const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${kind}`;
  const path = join(dir, `${id}.json`);
  mkdirSync(dir, {recursive: true});
  const manifest = {
    id,
    kind,
    createdAt: new Date().toISOString(),
    ...data,
  };
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`, {mode:0o600});
  return {...manifest, id, path};
}

function externalWordPressShape(site) {
  return site.project.remote || {};
}

function assertClassicNavigationSupported(site) {
  const shape = externalWordPressShape(site).navigation;
  if (shape === 'block-navigation' || shape === 'mixed') {
    throw new Error('remote navigation includes block navigation; classic menu writes cannot safely change the rendered navigation.');
  }
  if (shape === 'unknown') throw new Error('remote navigation shape is unknown; run `project inspect` before changing navigation.');
  return undefined;
}

function assertClassicPageTemplateSupported(site) {
  const remote = externalWordPressShape(site);
  const shape = remote.pageTemplates;
  if (shape === 'fse') {
    throw new Error('remote page templates are FSE-managed; classic page-template assignment cannot change the rendered template.');
  }
  if (shape === 'mixed' && (remote.authoringSystems ?? []).includes('block-fse')) {
    throw new Error('remote page templates mix Classic PHP and Block/FSE ownership; run route diagnosis and use the rendering owner for this route.');
  }
  if (shape === 'unknown') {
    throw new Error('remote page-template shape is unknown; run `project inspect` before assigning a template.');
  }
}

const managedFieldNames = ['title','content','excerpt','status'];

function managedHash(fields, author) {
  return sha256(JSON.stringify({...fields,author}));
}

export async function fetchFingerprint(ssh, postType, slug) {
  const output = ssh.wp(['post', 'list', '--post_type=' + postType, '--name=' + slug,
    '--post_status=publish,draft,pending,private,future',
    '--fields=ID,post_status,post_content,post_title,post_excerpt,post_modified_gmt,post_author', '--format=json']);
  const rows = JSON.parse(output);
  if (!Array.isArray(rows)) throw new Error('Invalid post fingerprint response');
  const post = rows[0];
  if (!post) return {exists:false};
  const id = Number(post.ID);
  if (!Number.isInteger(id) || id <= 0 || typeof post.post_content !== 'string' || typeof post.post_status !== 'string') {
    throw new Error('Invalid post fingerprint record');
  }
  const fields = {title:String(post.post_title ?? ''),content:post.post_content,excerpt:String(post.post_excerpt ?? ''),status:post.post_status};
  const author = Number(post.post_author ?? 0);
  return {exists:true,id,...fields,fields,hash:sha256(fields.content),managedHash:managedHash(fields,author),modified:post.post_modified_gmt,author};
}

/** Compare the actual requested state; a legacy body hash cannot authorize other fields. */
function checkDrift(state, key, remote, desired, requested, {adoptRemote = false} = {}) {
  if (!remote.exists) return {action:'push'};
  if (remote.managedHash === managedHash(desired,remote.author)) return {action:'noop'};
  const known = state[key];
  const current = known?.id === remote.id && (known?.managedHash
    ? known.managedHash === remote.managedHash
    : Object.keys(requested).filter(field => remote[field] !== desired[field]).every(field => field === 'content') && known?.hash === remote.hash);
  if (!current && !adoptRemote) return {action:'conflict',detail:`remote ${key} has unadopted or changed managed fields; inspect then use --adopt-remote`};
  return {action:'push'};
}

function pageBuilderOwnership(ssh, postId, content = '', remoteShape = {}) {
  const markers = ['_elementor_edit_mode','_et_pb_use_builder','_fl_builder_enabled','_wpb_vc_js_status','_bricks_page_content_2','ct_builder_shortcodes','ct_builder_json'];
  const rows = JSON.parse(ssh.wp(['post', 'meta', 'list', String(postId), '--keys='+markers.join(','), '--format=json']));
  if (!Array.isArray(rows) || rows.some(row => !row || typeof row.meta_key !== 'string' || !('meta_value' in row))) {
    throw new Error('Invalid editor metadata response');
  }
  const values = new Map(rows.map(row => [row.meta_key,row.meta_value]));
  if (values.get('_elementor_edit_mode') === 'builder') return 'elementor';
  if (values.get('_et_pb_use_builder') === 'on' || /\[(?:et_pb_section|et_pb_row|et_pb_column)\b/.test(content)) return 'divi';
  if (['1',1,true].includes(values.get('_fl_builder_enabled'))) return 'beaver-builder';
  if (['true','1',1,true].includes(values.get('_wpb_vc_js_status')) || /\[(?:vc_row|vc_section|vc_column)\b/.test(content)) return 'wpbakery';
  if (rows.some(row => row.meta_key === '_bricks_page_content_2' && !['',null,'[]','a:0:{}'].includes(row.meta_value))) return 'bricks';
  if (rows.some(row => ['ct_builder_shortcodes','ct_builder_json'].includes(row.meta_key) && !['',null,'[]','a:0:{}'].includes(row.meta_value))) return 'oxygen';
  // Elementor documents have an explicit per-record marker; other installed builders
  // require a public native-record predicate before absent signals are treated as native.
  const systems = [...new Set([...(remoteShape.authoringSystems ?? []),remoteShape.pageBuilder].filter(Boolean))]
    .filter(system => !['classic-php','block-fse','elementor'].includes(system));
  if (!systems.length) return null;
  const probe = `echo wp_json_encode((function(){
    $id = ${Number(postId)}; $checked = array(); $owned = array();
    if (class_exists('FLBuilderModel') && method_exists('FLBuilderModel', 'is_builder_enabled')) {
      $checked[] = 'beaver-builder'; if (FLBuilderModel::is_builder_enabled($id)) $owned[] = 'beaver-builder';
    }
    return array('checked' => $checked, 'owned' => $owned);
  })());`;
  const result = JSON.parse(ssh.wp(['eval',probe]));
  if (!Array.isArray(result?.checked) || !Array.isArray(result?.owned)) throw new Error('Invalid record ownership response');
  if (result.owned.length) return result.owned.join(', ');
  return systems.every(system => result.checked.includes(system)) ? null : 'unknown editor ownership';
}

async function stageAndRun(ssh, projectRoot, tag, files, readback) {
  const dir = `/tmp/${tag}-maintenance`;
  ssh.run(`rm -rf ${shellQuote(dir)} && mkdir -p ${shellQuote(dir)}`);
  for (const file of files) {
    ssh.run(`cat > ${shellQuote(dir + '/' + file.name)}`, {input: Buffer.from(file.content, 'utf8')});
  }
  const output = ssh.wp(['eval-file', `${dir}/${files[0].name}`, ...files.slice(1).map(file => `${dir}/${file.name}`)]);
  const parsed = JSON.parse(output.slice(output.indexOf('{')));
  if (readback) await readback(parsed);
  return parsed;
}

const UPDATE_POST_PHP = `<?php
if (!defined('ABSPATH')) exit('CLI only');
$p = json_decode(file_get_contents($args[0]), true);
if (!post_type_exists($p['type'])) { fwrite(STDERR, 'post-type-not-registered'); exit(1); }
$post = get_page_by_path($p['slug'], OBJECT, [$p['type']]);
if (!$post && $p['mode'] !== 'create') { fwrite(STDERR, 'post-not-found'); exit(1); }
if (!$post) {
  $author = null;
  if ($p['type'] === 'post') {
    $author = get_user_by('login', $p['author'] ?? '');
    if (!$author || !user_can($author->ID, 'edit_posts')) { fwrite(STDERR, 'article-author-not-found-or-ineligible'); exit(1); }
  }
  $id = wp_insert_post(wp_slash([
    'post_type' => $p['type'], 'post_status' => $p['status'] ?? 'publish', 'post_name' => $p['slug'],
    'post_title' => $p['title'], 'post_content' => $p['content'], 'post_excerpt' => $p['excerpt'] ?? '',
    'post_author' => $author ? (int) $author->ID : get_current_user_id(),
  ]), true);
} else {
  if (isset($p['id']) && (int) $post->ID !== (int) $p['id']) { fwrite(STDERR, 'post-identity-changed'); exit(1); }
  foreach ($p['expected'] ?? [] as $key => $value) {
    $field = ['title' => 'post_title', 'content' => 'post_content', 'excerpt' => 'post_excerpt', 'status' => 'post_status', 'author' => 'post_author'][$key];
    if ((string) get_post_field($field, $post->ID, 'raw') !== (string) $value) { fwrite(STDERR, 'managed-fields-drifted-before-write'); exit(1); }
  }
  $payload = ['ID' => $post->ID, 'post_content' => $p['content']];
  foreach (['title' => 'post_title', 'excerpt' => 'post_excerpt', 'status' => 'post_status'] as $key => $field) {
    if (array_key_exists($key, $p)) $payload[$field] = $p[$key];
  }
  $id = wp_update_post(wp_slash($payload), true);
}
if (is_wp_error($id)) { fwrite(STDERR, $id->get_error_message()); exit(1); }
echo wp_json_encode(['id' => (int) $id, 'author' => (int) get_post_field('post_author', $id)]);
`;

async function restoreManagedPost(site, snapshot) {
  const previous = snapshot.previous;
  if (!previous) throw new Error('New record outcome requires inspection; no uncertain record is deleted');
  const current = await fetchFingerprint(site.ssh,snapshot.postType,snapshot.slug);
  if (!current.exists || current.id !== previous.id || current.author !== previous.author
    || managedFieldNames.some(field => current[field] !== previous[field] && current[field] !== snapshot.next[field])) {
    throw new Error('Restore refused: record identity/author or managed fields changed outside this operation');
  }
  if (current.managedHash !== previous.managedHash) {
    const owner = pageBuilderOwnership(site.ssh,current.id,current.content,site.project.remote);
    if (owner) throw new Error('Restore refused: editor ownership changed to ' + owner);
    await stageAndRun(site.ssh,site.root,snapshot.slug.replace(/[^a-z0-9-]/gi,'-'),[
      {name:'restore.php',content:UPDATE_POST_PHP},
      {name:'payload.json',content:JSON.stringify({slug:snapshot.slug,type:snapshot.postType,id:previous.id,...previous.fields,expected:{...current.fields,author:current.author},mode:'restore'})},
    ]);
  }
  const verified = await fetchFingerprint(site.ssh,snapshot.postType,snapshot.slug);
  if (verified.managedHash !== previous.managedHash || verified.id !== previous.id) throw new Error('Restore readback failed');
  return {pass:true,id:previous.id};
}

async function pushContent(site, {postType, slug, title, content, excerpt, mode, status, author}, {adoptRemote = false} = {}) {
  const {root,ssh} = site;
  const requested = Object.fromEntries(Object.entries({title,content,excerpt,status}).filter(([,value]) => value !== undefined));
  for (const [field,value] of Object.entries(requested)) {
    if (typeof value !== 'string') throw new Error(`Article ${field} must be a string`);
  }
  if (status !== undefined && !['publish','draft','pending','private','future'].includes(status)) throw new Error('Unsupported article status');
  if (author !== undefined && postType !== 'post') {
    throw new Error('post push author is supported only for new ordinary posts; use the scoped native content adapter for Page/CPT authors');
  }
  const remote = await fetchFingerprint(ssh,postType,slug);
  if (!remote.exists && postType === 'post' && (typeof author !== 'string' || !author.trim())) {
    throw new Error('new article JSON requires author: an existing WordPress user login; CLI has no logged-in author');
  }
  const desired = {...(remote.exists ? remote.fields : {title:'',content:'',excerpt:'',status:'publish'}),...requested};
  const key = stateKey(postType,slug);
  const state = readState(root);
  const drift = checkDrift(state,key,remote,desired,requested,{adoptRemote});
  if (drift.action === 'conflict') throw new Error(`Manual edit conflict: ${drift.detail}`);
  if (drift.action === 'push' && remote.exists) {
    const owner = pageBuilderOwnership(ssh,remote.id,remote.content,site.project.remote);
    if (owner) throw new Error(`refusing to update ${postType}:${slug}: ${owner} owns the rendered content through builder metadata. Generic post_content edits would be invisible; edit it in its native editor or create a Builder-managed page.`);
  }
  let verified = remote;
  let snapshot;
  if (drift.action === 'push') {
    if (mode === 'create-only' && remote.exists) throw new Error(`post ${postType}:${slug} already exists; edit-page is for updates`);
    snapshot = writeOperationSnapshot(root,'post-push',{postType,slug,previous:remote.exists ? remote : null,next:desired});
    try {
      const result = await stageAndRun(ssh,root,slug.replace(/[^a-z0-9-]/gi,'-'),[
        {name:'update.php',content:UPDATE_POST_PHP},
        {name:'payload.json',content:JSON.stringify({slug,type:postType,...desired,mode,author,...(remote.exists ? {id:remote.id,expected:{...remote.fields,author:remote.author}} : {})})},
      ]);
      verified = await fetchFingerprint(ssh,postType,slug);
      if (!verified.exists || verified.id !== result.id || managedFieldNames.some(field => verified[field] !== desired[field])) {
        throw new Error(`managed-field readback failed after pushing ${postType}:${slug}`);
      }
      if (postType === 'post' && ((!remote.exists && (!result.author || verified.author !== result.author)) || (remote.exists && verified.author !== remote.author))) {
        throw new Error(`author readback failed after pushing ${postType}:${slug}`);
      }
    } catch (error) {
      try { snapshot.recovery = await restoreManagedPost(site,snapshot); }
      catch (recoveryError) { snapshot.recovery = {pass:false,detail:recoveryError.message}; }
      snapshot.failure = error.message;
      writeFileSync(snapshot.path,JSON.stringify(snapshot,null,2)+'\n');
      throw new Error(`${error.message}; ${snapshot.recovery.pass ? 'prior managed fields restored' : 'recovery failed: '+snapshot.recovery.detail}`,{cause:error});
    }
  }
  state[key] = {hash:verified.hash,managedHash:verified.managedHash,id:verified.id,pushedAt:new Date().toISOString()};
  writeState(root,state);
  return {id:verified.id,action:drift.action,snapshot,author:{id:verified.author,source:remote.exists?'preserved-existing':'creation-context',inputApplied:!remote.exists&&postType==='post'}};
}

export async function editPage(site, args, logger = () => {}) {
  const slug = firstPositional(args);
  const file = argValue(args, '--file');
  const postType = argValue(args, '--post-type', 'page');
  if (!slug || !file) throw new Error('usage: harness edit-page <slug> --file <content.html> [--post-type page] [--adopt-remote]');
  const path = resolve(projectFile(site.root, file));
  if (!existsSync(path)) throw new Error(`content file not found: ${path}`);
  const result = await pushContent(site, {
    postType, slug, content: readFileSync(path, 'utf8'), mode: 'update',
  }, {adoptRemote: hasFlag(args, '--adopt-remote')});
  logger(`  ${result.action === 'noop' ? 'OK  no changes' : 'OK  updated'} ${postType}:${slug} (id ${result.id})`);
  return result;
}

export async function pushPost(site, args, logger = () => {}) {
  const file = firstPositional(args);
  if (!file) throw new Error('usage: harness post push <article.json> [--adopt-remote]');
  const path = resolve(projectFile(site.root, file));
  if (!existsSync(path)) throw new Error(`article file not found: ${path}`);
  const payload = JSON.parse(readFileSync(path, 'utf8'));
  if (!payload.title || !payload.slug || typeof payload.content !== 'string') {
    throw new Error('article JSON requires title, slug and content');
  }
  const result = await pushContent(site, {
    postType: payload.type ?? 'post',
    slug: payload.slug,
    title: payload.title,
    excerpt: payload.excerpt,
    content: payload.content,
    status: payload.status,
    author: payload.author,
    mode: 'create',
  }, {adoptRemote: hasFlag(args, '--adopt-remote')});
  logger(`  ${result.action === 'noop' ? 'OK  no changes' : 'OK  pushed'} ${payload.type ?? 'post'}:${payload.slug} (id ${result.id})`);
  return result;
}

const menuFields = 'db_id,title,link,position,menu_item_parent,type,object,object_id,target,classes,attr_title,description,xfn';

function readMenuState(ssh, menu) {
  const rows = JSON.parse(ssh.wp(['menu', 'item', 'list', menu, '--fields=' + menuFields, '--format=json']));
  const number = value => typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Array.isArray(rows)) throw new Error('Invalid menu items response');
  const items = rows.map(row => {
    if (!row || ['title','link','type','object','target','attr_title','description','xfn'].some(key => typeof row[key] !== 'string') ||
        !(typeof row.classes === 'string' || (Array.isArray(row.classes) && row.classes.every(value => typeof value === 'string')))) {
      throw new Error('Incomplete menu item fields; cannot prove navigation preservation');
    }
    const item = {id:number(row.db_id), title:row.title, url:row.link, position:number(row.position),
      parentId:number(row.menu_item_parent), type:row.type, object:row.object, objectId:number(row.object_id),
      target:row.target, classes:row.classes, attrTitle:row.attr_title, description:row.description, xfn:row.xfn};
    if (![item.id,item.position,item.parentId,item.objectId].every(value => Number.isSafeInteger(value) && value >= 0) || item.id === 0) {
      throw new Error('Invalid menu item identity/order');
    }
    return item;
  });
  if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('Duplicate menu item identities');
  const locations = JSON.parse(ssh.wp(['eval', 'echo wp_json_encode((object) get_nav_menu_locations());']));
  if (!locations || Array.isArray(locations) || typeof locations !== 'object' ||
      Object.values(locations).some(value => !Number.isSafeInteger(value) || value < 0)) throw new Error('Invalid menu locations response');
  return {items, locations};
}

function assertMenuPreserved(before, after, removedIds = []) {
  const removed = new Set(removedIds);
  for (const item of before.items.filter(item => !removed.has(item.id))) {
    const actual = after.items.find(value => value.id === item.id);
    // WordPress renumbers positions. Parent assignments and order among surviving siblings carry the meaning.
    for (const key of Object.keys(item).filter(key => key !== 'position')) {
      if (!actual || JSON.stringify(item[key]) !== JSON.stringify(actual[key])) throw new Error(`menu preservation failed: item ${item.id} ${key}`);
    }
  }
  const survivingIds = new Set(before.items.filter(item => !removed.has(item.id)).map(item => item.id));
  const ordered = items => [...items].sort((a,b) => a.position - b.position);
  for (const parentId of new Set(before.items.map(item => item.parentId))) {
    const siblings = items => ordered(items).filter(item => item.parentId === parentId && survivingIds.has(item.id)).map(item => item.id);
    if (JSON.stringify(siblings(before.items)) !== JSON.stringify(siblings(after.items))) throw new Error(`menu preservation failed: sibling order under ${parentId}`);
  }
  if (JSON.stringify(Object.entries(before.locations).sort()) !== JSON.stringify(Object.entries(after.locations).sort())) {
    throw new Error('menu preservation failed: location assignments');
  }
}

async function writeMenu(site, kind, payload, php, verify, preflight = () => {}) {
  const before = readMenuState(site.ssh, payload.menu);
  preflight(before);
  const snapshot = writeOperationSnapshot(site.root, kind, {...payload, ...before});
  try {
    const result = await stageAndRun(site.ssh, site.root, kind, [
      {name:'nav.php', content:php}, {name:'payload.json', content:JSON.stringify(payload)},
    ]);
    snapshot.result = result;
    snapshot.after = readMenuState(site.ssh, payload.menu);
    verify(before, snapshot.after, result);
    snapshot.verification = {pass:true};
    writeFileSync(snapshot.path, JSON.stringify(snapshot,null,2) + '\n', {mode:0o600});
    return {...result, snapshot};
  } catch (error) {
    // A lost reply may follow a completed write. Preserve evidence; do not repeat or restore a whole menu.
    if (!snapshot.after) {
      try { snapshot.after = readMenuState(site.ssh, payload.menu); }
      catch (readError) { snapshot.readbackError = readError.message; }
    }
    snapshot.verification = {pass:false, detail:error.message};
    writeFileSync(snapshot.path, JSON.stringify(snapshot,null,2) + '\n', {mode:0o600});
    throw new Error(`${error.message}; inspect navigation before retrying; snapshot: ${snapshot.path}`, {cause:error});
  }
}

const NAV_ADD_PHP = `<?php
if (!defined('ABSPATH')) exit('CLI only');
$p = json_decode(file_get_contents($args[0]), true);
$menu = wp_get_nav_menu_object($p['menu']);
if (!$menu) { fwrite(STDERR, 'menu-not-found'); exit(1); }
$parentId = 0;
if (!empty($p['parent'])) {
  foreach (wp_get_nav_menu_items($menu->term_id) ?: [] as $item) {
    if (trim($item->title) === $p['parent']) { $parentId = (int) $item->ID; break; }
  }
  if (!$parentId) { fwrite(STDERR, 'parent-not-found'); exit(1); }
}
$id = wp_update_nav_menu_item($menu->term_id, 0, [
  'menu-item-title' => $p['label'], 'menu-item-status' => 'publish',
  'menu-item-type' => 'custom', 'menu-item-object' => 'custom', 'menu-item-url' => $p['url'],
  'menu-item-position' => (int) ($p['position'] ?? 0),
  'menu-item-parent-id' => $parentId,
]);
if (is_wp_error($id)) { fwrite(STDERR, $id->get_error_message()); exit(1); }
echo wp_json_encode(['id' => (int) $id, 'parent' => $parentId]);
`;

const NAV_REMOVE_PHP = `<?php
if (!defined('ABSPATH')) exit('CLI only');
$p = json_decode(file_get_contents($args[0]), true);
$menu = wp_get_nav_menu_object($p['menu']);
if (!$menu) { fwrite(STDERR, 'menu-not-found'); exit(1); }
$removed = 0;
foreach (wp_get_nav_menu_items($menu->term_id) ?: [] as $item) {
  if (trim($item->title) === $p['label']) { wp_delete_post($item->ID, true); $removed++; }
}
echo wp_json_encode(['removed' => $removed]);
`;

export async function navAdd(site, args, logger = () => {}) {
  const label = firstPositional(args);
  const url = argValue(args, '--url');
  const menu = argValue(args, '--menu', 'primary');
  const parent = argValue(args, '--parent');
  if (!label || !url) throw new Error('usage: harness nav add <label> --url <path> [--menu primary] [--parent <item-label>]');
  const navigationWarning = assertClassicNavigationSupported(site);
  const result = await writeMenu(site, 'nav-add', {menu,label,url,position:argValue(args,'--position'),parent}, NAV_ADD_PHP,
    (before, after, written) => {
      assertMenuPreserved(before, after);
      const added = after.items.filter(item => !before.items.some(old => old.id === item.id));
      const expectedParent = parent ? before.items.find(item => item.title.trim() === parent)?.id : 0;
      if (added.length !== 1 || added[0].id !== written.id || added[0].title !== label || added[0].url !== url ||
          added[0].parentId !== expectedParent || written.parent !== expectedParent || added[0].type !== 'custom' || added[0].object !== 'custom') {
        throw new Error(`readback failed: new menu item identity/link/parent differs for ${label}`);
      }
    }, before => {
      if (parent && before.items.filter(item => item.title.trim() === parent).length !== 1) {
        throw new Error('parent-not-found-or-ambiguous; inspect menu item identities');
      }
      const position = argValue(args,'--position');
      if (position !== undefined && (!/^\d+$/.test(position) || !Number.isSafeInteger(Number(position)))) {
        throw new Error('invalid menu position');
      }
    });
  logger(`  OK  nav item added: ${label} -> ${url}${parent ? ` (child of ${parent})` : ''} (id ${result.id})`);
  return {...result, navigationWarning};
}

export async function navRemove(site, args, logger = () => {}) {
  const label = firstPositional(args);
  const menu = argValue(args, '--menu', 'primary');
  if (!label) throw new Error('usage: harness nav remove <label> [--menu primary]');
  const navigationWarning = assertClassicNavigationSupported(site);
  const result = await writeMenu(site, 'nav-remove', {menu,label}, NAV_REMOVE_PHP, (before, after, written) => {
    const removed = before.items.filter(item => item.title.trim() === label).map(item => item.id);
    assertMenuPreserved(before, after, removed);
    if (written.removed !== removed.length || after.items.length !== before.items.length - removed.length ||
        after.items.some(item => removed.includes(item.id) || !before.items.some(old => old.id === item.id))) {
      throw new Error(`readback failed: removed menu item identities differ for ${label}`);
    }
  }, before => {
    const removed = before.items.filter(item => item.title.trim() === label).map(item => item.id);
    if (before.items.some(item => removed.includes(item.parentId) && !removed.includes(item.id))) {
      throw new Error('menu item has surviving children; use a deliberate native reparent/subtree operation before removal');
    }
  });
  logger(`  OK  nav items removed: ${result.removed} (${label})`);
  return {...result, navigationWarning};
}

const TEMPLATE_PREPARE = `
if (!defined('ABSPATH')) exit('CLI only');
$p = json_decode(file_get_contents($args[0]), true);
`;
const TEMPLATE_ACTION = `
$post = get_page_by_path($p['slug'], OBJECT, [$p['postType'] ?? 'page']);
if (!$post) { fwrite(STDERR, 'post-not-found'); exit(1); }
update_post_meta($post->ID, '_wp_page_template', $p['template']);
echo wp_json_encode(['id' => (int) $post->ID, 'template' => get_page_template_slug($post->ID) ?: 'default']);
`;

export async function assignTemplate(site, args, logger = () => {}) {
  const slug = firstPositional(args);
  const template = argValue(args, '--template');
  const postType = argValue(args, '--post-type', 'page');
  if (!/^[a-z0-9_-]+$/.test(postType)) throw new Error(`invalid post type: ${postType}`);
  if (!slug || !template) throw new Error('usage: harness template assign <slug> --template <file.php|default> [--post-type page]');
  if (template !== 'default' && !/^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*\.php$/.test(template)) {
    throw new Error(`invalid template name: ${template}`);
  }
  if (site.project.mode === 'external') {
    assertClassicPageTemplateSupported(site);
  } else if (template !== 'default') {
    const themeDir = projectFile(site.root, site.project.paths.theme);
    const templatePath = join(themeDir, template);
    if (!existsSync(templatePath)) {
      throw new Error(`template not found in theme: ${template} (deploy the theme first)`);
    }
    const source = readFileSync(templatePath, 'utf8');
    if (!/Template\s*Name:/.test(source)) throw new Error(`${template} is missing the "Template Name:" header`);
    const allowedTypes = (source.match(/Template\s*Post\s*Type:\s*([^\r\n]+)/)?.[1] ?? 'page').replace(/\s*(?:\*\/|\?>).*$/, '').split(',').map(value => value.trim());
    if (!allowedTypes.includes(postType)) throw new Error(`${template} does not support post type ${postType}`);
    if (!/the_content\s*\(/.test(source) && !/Template\s+Content\s+Source:\s*ACF\b/i.test(source)) {
      throw new Error(`${template} must render the editable body (the_content) or declare "Template Content Source: ACF"`);
    }
  }
  const validation = `
if (!post_type_exists($p['postType'])) { fwrite(STDERR, 'post-type-not-registered'); exit(1); }
if ($p['template'] !== 'default') {
$theme = wp_get_theme();
$postType = $p['postType'] ?? 'page';
$templates = $theme->get_page_templates(null, $postType);
if (empty($templates[$p['template']])) { fwrite(STDERR, 'remote-template-not-found'); exit(1); }
$template_path = get_theme_file_path($p['template']);
if (str_starts_with($p['template'], 'builder-templates/') && function_exists('wordpress_builder_core_template_path')) {
  $template_path = wordpress_builder_core_template_path($p['template']);
}
$source = (string) file_get_contents($template_path);
if (!preg_match('/Template\\s*Name:/', $source)) { fwrite(STDERR, 'remote-template-missing-name'); exit(1); }
if (!preg_match('/the_content\\s*\\(/', $source) && !preg_match('/Template\\s+Content\\s+Source:\\s*ACF\\b/i', $source)) { fwrite(STDERR, 'remote-template-missing-content-source'); exit(1); }
}
`;
  const php = `<?php\n${TEMPLATE_PREPARE}${validation}${TEMPLATE_ACTION}`;
  const pageRows = JSON.parse(site.ssh.wp([
    'post', 'list', `--post_type=${postType}`, `--name=${slug}`, '--fields=ID', '--format=json',
  ]) || '[]');
  const pageRow = Array.isArray(pageRows) ? pageRows[0] : undefined;
  let previousTemplate = 'default';
  if (pageRow) {
    try {
      const metadata = JSON.parse(site.ssh.wp(['post', 'meta', 'list', String(pageRow.ID), '--format=json']) || '[]');
      previousTemplate = String(metadata.find(item => item.meta_key === '_wp_page_template')?.meta_value || 'default');
    } catch {
      previousTemplate = 'default';
    }
  }
  const snapshot = writeOperationSnapshot(site.root, 'template-assign', {
    slug,
    postType,
    previousTemplate,
    nextTemplate: template,
  });
  const result = await stageAndRun(site.ssh, site.root, 'template', [
    {name: 'template.php', content: php},
    {name: 'payload.json', content: JSON.stringify({slug, template, postType})},
  ]);
  const remote = site.ssh.wp(['post', 'meta', 'get', String(result.id), '_wp_page_template']).trim();
  if (remote !== template) throw new Error(`readback failed: meta is ${remote}`);
  logger(`  OK  template assigned: ${slug} -> ${template}`);
  return {...result, snapshot};
}

export async function auditFields(site, args, logger = console.log) {
  const report = auditStoredFields(await collectCmsAudit(site));
  if (args.includes('--json')) {
    logger(JSON.stringify(report, null, 2));
    return report;
  }
  for (const problem of report.problems.slice(0, 20)) {
    logger(`    FAIL ${problem.name}:${problem.post ?? problem.term ?? ''} field "${problem.field}" — ${problem.issue}`);
  }
  for (const warning of report.warnings.slice(0, 20)) {
    logger(`    WARN ${warning.name}:${warning.post ?? warning.term ?? ''} field "${warning.field}" — ${warning.issue}`);
  }
  if (report.problems.length > 20 || report.warnings.length > 20) {
    logger(`  Showing ${Math.min(20, report.problems.length)}/${report.problems.length} problems and ${Math.min(20, report.warnings.length)}/${report.warnings.length} warnings; use audit-fields --json for all findings.`);
  }
  if (report.pass) logger(`  OK  field audit: ${report.checked} stored values; ${report.warnings.length} retained-data findings require review`);
  return report;
}
