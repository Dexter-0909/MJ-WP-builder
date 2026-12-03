import {acfMetaKeyHasDefinition, flattenAcfFields} from './acf-meta.mjs';

const CMS_AUDIT_PHP = `<?php
if (!defined('ABSPATH')) exit('CLI only');
$declared_counts = [];
$declared_posts = array_column(array_filter($declared_counts, static fn($item) => ($item['kind'] ?? 'post') !== 'term'), 'postType');
$declared_taxonomies = array_column(array_filter($declared_counts, static fn($item) => ($item['kind'] ?? 'post') === 'term'), 'postType');
$registered_types = get_post_types([], 'objects');
$post_types = [];
foreach ($registered_types as $type) {
  $post_types[$type->name] = [
    'public' => (bool) $type->public,
    'rest' => (bool) $type->show_in_rest,
    'showUi' => (bool) $type->show_ui,
    'archive' => (bool) $type->has_archive,
    'hierarchical' => (bool) $type->hierarchical,
    'labels' => $type->labels,
    'supports' => array_keys(get_all_post_type_supports($type->name)),
    'taxonomies' => get_object_taxonomies($type->name),
  ];
}
$taxonomies = [];
foreach (get_taxonomies([], 'objects') as $taxonomy) {
  $taxonomies[$taxonomy->name] = [
    'public' => (bool) $taxonomy->public,
    'rest' => (bool) $taxonomy->show_in_rest,
    'showUi' => (bool) $taxonomy->show_ui,
    'hierarchical' => (bool) $taxonomy->hierarchical,
    'labels' => $taxonomy->labels,
    'object_type' => array_values($taxonomy->object_type ?? []),
  ];
}
$acf_groups = [];
function cms_audit_field(array $field): array {
  $children = [];
  foreach ($field['sub_fields'] ?? [] as $child) $children[] = cms_audit_field($child);
  $layouts = [];
  foreach (array_values($field['layouts'] ?? []) as $layout) {
    $layout_fields = [];
    foreach ($layout['sub_fields'] ?? [] as $child) $layout_fields[] = cms_audit_field($child);
    $layouts[] = ['name' => (string) ($layout['name'] ?? ''), 'sub_fields' => $layout_fields];
  }
  return [
    'name' => (string) ($field['name'] ?? ''),
    'key' => (string) ($field['key'] ?? ''),
    'label' => (string) ($field['label'] ?? ''),
    'type' => (string) ($field['type'] ?? ''),
    'required' => (bool) ($field['required'] ?? false),
    'instructions' => (string) ($field['instructions'] ?? ''),
    'rest' => (bool) ($field['show_in_rest'] ?? false),
    'sub_fields' => $children,
    'layouts' => $layouts,
    'clone' => array_values($field['clone'] ?? []),
    'prefix_name' => (bool) ($field['prefix_name'] ?? false),
    'display' => (string) ($field['display'] ?? ''),
  ];
}
foreach (acf_get_field_groups() as $group) {
  $fields = [];
  foreach (acf_get_fields($group['key']) as $field) {
    $fields[] = cms_audit_field($field);
  }
  $locations = [];
  foreach ($group['location'] ?? [] as $and) {
    $locations[] = array_map(static fn($condition) => [
      'param' => (string) $condition['param'],
      'operator' => (string) $condition['operator'],
      'value' => (string) $condition['value'],
    ], $and);
  }
  $acf_groups[] = [
    'key' => (string) $group['key'],
    'title' => (string) $group['title'],
    'active' => (bool) ($group['active'] ?? true),
    'rest' => (bool) ($group['show_in_rest'] ?? false),
    'rawFields' => array_values(array_map('cms_audit_field', acf_get_local_fields($group['key']) ?: [])),
    'locations' => $locations,
    'fields' => $fields,
  ];
}
$posts = [];
$theme = wp_get_theme();
function cms_audit_acf_meta_keys(array $meta): array {
  $keys = [];
  foreach ($meta as $key => $references) {
    if (!str_starts_with((string) $key, '_') || !array_key_exists(substr($key, 1), $meta)) continue;
    foreach ($references as $reference) {
      if (is_string($reference) && acf_is_field_key($reference)) {
        $keys[] = substr($key, 1);
        break;
      }
    }
  }
  return $keys;
}
foreach (array_unique(array_merge(get_post_types(['show_ui' => true]), $declared_posts)) as $type) {
  if (!post_type_exists($type)) continue;
  if (in_array($type, ['attachment', 'revision', 'nav_menu_item', 'custom_css', 'customize_changeset', 'oembed_cache', 'user_request', 'wp_block', 'wp_template', 'wp_template_part', 'wp_global_styles', 'wp_navigation'], true)) continue;
  $objects = get_posts(['post_type' => $type, 'post_status' => ['publish', 'draft', 'pending', 'private', 'future'], 'numberposts' => -1]);
  foreach ($objects as $object) {
    $meta = get_post_meta($object->ID);
    $values = [];
    foreach ($meta as $key => $value) {
      if (str_starts_with((string) $key, '_')) continue;
      $values[$key] = count($value) === 1 ? maybe_unserialize($value[0]) : array_map('maybe_unserialize', $value);
    }
    $template = (string) get_page_template_slug($object);
    $posts[$type][] = ['id' => (int) $object->ID, 'slug' => $object->post_name, 'title' => $object->post_title, 'status' => $object->post_status, 'template' => $template, 'availableTemplates' => $template !== '' && $template !== 'default' ? array_keys($theme->get_page_templates($object, $type)) : [], 'values' => $values, 'acfMetaKeys' => cms_audit_acf_meta_keys($meta), 'groups' => array_column(acf_get_field_groups(['post_id' => $object->ID]), 'key')];
  }
}
$terms = [];
$term_inventory = [];
foreach (array_unique(array_merge(get_taxonomies(['public' => true]), $declared_taxonomies)) as $taxonomy) {
  if (!taxonomy_exists($taxonomy)) continue;
  $objects = get_terms(['taxonomy' => $taxonomy, 'hide_empty' => false]);
  $term_inventory[$taxonomy] = ['complete' => !is_wp_error($objects)];
  if (is_wp_error($objects)) continue;
  foreach ($objects as $term) {
    $meta = get_term_meta($term->term_id);
    $values = [];
    foreach ($meta as $key => $value) {
      if (str_starts_with((string) $key, '_')) continue;
      $values[$key] = count($value) === 1 ? maybe_unserialize($value[0]) : array_map('maybe_unserialize', $value);
    }
    $terms[] = ['taxonomy' => $taxonomy, 'id' => (int) $term->term_id, 'parent' => (int) $term->parent, 'slug' => $term->slug, 'name' => $term->name, 'values' => $values, 'acfMetaKeys' => cms_audit_acf_meta_keys($meta), 'groups' => array_column(acf_get_field_groups(['taxonomy' => $taxonomy]), 'key')];
  }
}
$options = [];
foreach (acf_get_field_groups() as $group) {
  foreach ($group['location'] ?? [] as $and) {
    foreach ($and as $condition) {
      if (($condition['param'] ?? '') !== 'options_page') continue;
      $slug = (string) $condition['value'];
      $fields = acf_get_fields($group['key']);
      $values = [];
      foreach ($fields as $field) {
        $value = function_exists('get_field') ? get_field($field['name'], 'option') : get_option($field['name']);
        $values[$field['name']] = $value;
      }
      $options[$slug][] = ['group' => $group['key'], 'fields' => $fields, 'values' => $values];
    }
  }
}
$pages = [];
foreach (get_pages(['post_status' => 'publish,draft,pending,private,future']) as $page) {
  $pages[] = [
    'id' => (int) $page->ID,
    'slug' => $page->post_name,
    'title' => $page->post_title,
    'status' => $page->post_status,
    'template' => (string) get_page_template_slug($page),
    'is_front' => (int) get_option('page_on_front') === (int) $page->ID,
    'is_posts_page' => (int) get_option('page_for_posts') === (int) $page->ID,
  ];
}
$page_templates = [];
$theme = wp_get_theme();
foreach (array_keys($post_types) as $type) {
  $templates = $theme->get_page_templates(null, $type);
  $page_templates[$type] = array_keys($templates);
}
echo wp_json_encode([
  'knownTypes' => array_keys(acf_get_field_types()),
  'postTypes' => $post_types,
  'taxonomies' => $taxonomies,
  'groups' => $acf_groups,
  'posts' => $posts,
  'terms' => $terms,
  'termInventory' => $term_inventory,
  'options' => $options,
  'pages' => $pages,
  'pageTemplates' => $page_templates,
  'settings' => [
    'pageOnFront' => (int) get_option('page_on_front'),
    'pageForPosts' => (int) get_option('page_for_posts'),
    'showOnFront' => (string) get_option('show_on_front'),
  ],
], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
`;

export function cmsAuditPhp(project = {}) {
  // Counts select additional records to inspect, not their public/editor policy.
  const declared = (project.contentCounts ?? []).map(({postType, kind}) => ({postType, kind}));
  const encoded = Buffer.from(JSON.stringify(declared), 'utf8').toString('base64');
  return CMS_AUDIT_PHP.replace('$declared_counts = [];', `$declared_counts = json_decode(base64_decode('${encoded}'), true);`);
}

export async function collectCmsAudit(site, project = site.project ?? {}) {
  const dir = `/tmp/wordpress-builder-cms-audit-${Date.now()}`;
  site.ssh.run(`mkdir -p ${dir}`);
  try {
    site.ssh.run(`cat > ${dir}/audit.php`, {input: Buffer.from(cmsAuditPhp(project), 'utf8')});
    const output = site.ssh.wp(['eval-file', `${dir}/audit.php`]);
    const start = output.indexOf('{');
    if (start < 0) throw new Error('CMS audit did not return JSON');
    return JSON.parse(output.slice(start));
  } finally {
    site.ssh.run(`rm -rf ${dir}`);
  }
}

function groupMatchesLocation(group, param, value) {
  return (group.locations ?? []).some(or => or.some(condition => condition.param === param && condition.operator === '==' && condition.value === value));
}

/** Use ACF's actual location resolution; legacy payloads keep their type-level compatibility. */
function recordFields(remote, record, param, type) {
  const groups = remote.groups ?? [];
  return groups.flatMap(group => {
    const matches = Array.isArray(record.groups)
      ? record.groups.includes(group.key)
      : groupMatchesLocation(group, param, type);
    return matches && group.active !== false ? group.fields ?? [] : [];
  });
}

export function auditStoredFields(remote) {
  const problems = [], warnings = [];
  const knownTypes = remote.knownTypes ? new Set(remote.knownTypes) : null;
  const allDefinitions = (remote.groups ?? []).flatMap(group => [...(group.fields ?? []), ...(group.rawFields ?? [])]);
  for (const group of remote.groups ?? []) {
    if (group.active === false) continue;
    for (const field of flattenAcfFields(group.fields)) {
      if (knownTypes && field.type && !knownTypes.has(field.type)) {
        problems.push({kind: 'field', name: group.key, field: field.name, issue: 'field type not available in the installed ACF edition'});
      }
    }
  }
  let checked = 0;
  const inspect = (record, type, param, kind) => {
    const definitions = recordFields(remote, record, param, type);
    const ownershipKnown = Object.hasOwn(record, 'acfMetaKeys');
    if (ownershipKnown && (!Array.isArray(record.acfMetaKeys) || record.acfMetaKeys.some(key => typeof key !== 'string' || !key))) {
      problems.push({kind, name:type, [param === 'taxonomy' ? 'term' : 'post']:record.slug, issue:'ACF metadata ownership inventory is invalid'});
      return;
    }
    for (const key of Object.keys(record.values ?? {})) {
      if (key.startsWith('rank_math')) continue;
      checked++;
      if (acfMetaKeyHasDefinition(key, definitions)) continue;
      const finding = {kind, name: type, [param === 'taxonomy' ? 'term' : 'post']: record.slug, field: key};
      if (acfMetaKeyHasDefinition(key, allDefinitions)) {
        // Describe a possible structural parent without downgrading retained-data review.
        // Require actual record locations; legacy payloads must not infer this from type alone.
        const rawMatches = (remote.groups ?? []).flatMap(group => (group.rawFields ?? [])
          .filter(field => field.name === key).map(field => ({group, field})));
        const candidate = rawMatches.length === 1 ? rawMatches[0] : null;
        const emptyClone = candidate && Array.isArray(record.groups) && record.groups.includes(candidate.group.key)
          && candidate.group.active !== false && candidate.field.type === 'clone'
          && candidate.field.display === 'seamless' && candidate.field.prefix_name === false
          && record.values[key] === '';
        warnings.push({...finding, issue: emptyClone
          ? 'empty seamless Clone parent marker; review expanded child fields and other consumers before treating it as unused'
          : 'registered value is outside the current editor; review retained data or migration fallback'});
      } else if (!ownershipKnown || record.acfMetaKeys.includes(key)) {
        problems.push({...finding, issue: 'stored value has no editable ACF definition'});
      } else {
        warnings.push({...finding, issue:'metadata owner is unconfirmed; inspect native WordPress or plugin ownership before assessing editability'});
      }
    }
  };
  for (const [type, posts] of Object.entries(remote.posts ?? {})) {
    for (const post of posts) inspect(post, type, 'post_type', 'stored_meta');
  }
  for (const term of remote.terms ?? []) inspect(term, term.taxonomy, 'taxonomy', 'stored_term_meta');
  return {pass: problems.length === 0, checked, problems, warnings};
}

export function auditCmsModel(remote, project = {}) {
  const problems = [];
  const checks = [];
  const warnings = [];
  const expectedTypes = (project.contentCounts ?? []).filter(item => item.kind !== 'term' && !['post', 'page'].includes(item.postType));
  const expectedTaxonomies = (project.contentCounts ?? []).filter(item => item.kind === 'term');

  for (const item of expectedTypes) {
    const type = Object.hasOwn(remote.postTypes ?? {}, item.postType) ? remote.postTypes[item.postType] : null;
    if (!type) {
      problems.push({kind: 'post_type', name: item.postType, issue: 'registered custom post type is missing'});
      continue;
    }
    for (const label of type.showUi === false ? [] : ['name', 'singular_name', 'menu_name', 'all_items', 'edit_item', 'add_new_item', 'search_items']) {
      if (!type.labels?.[label]) warnings.push({kind: 'post_type', name: item.postType, issue: `missing admin label: ${label}`});
    }
    checks.push({name: `post-type:${item.postType}`, pass: true, public: type.public, rest: type.rest, showUi: type.showUi, supports: type.supports ?? []});
  }

  for (const item of expectedTaxonomies) {
    const taxonomy = Object.hasOwn(remote.taxonomies ?? {}, item.postType) ? remote.taxonomies[item.postType] : null;
    if (!taxonomy) {
      problems.push({kind: 'taxonomy', name: item.postType, issue: 'registered taxonomy is missing'});
      continue;
    }
    for (const label of taxonomy.showUi === false ? [] : ['name', 'singular_name', 'menu_name', 'all_items', 'edit_item', 'add_new_item']) {
      if (!taxonomy.labels?.[label]) warnings.push({kind: 'taxonomy', name: item.postType, issue: `missing admin label: ${label}`});
    }
    checks.push({name: `taxonomy:${item.postType}`, pass: true, public: taxonomy.public, rest: taxonomy.rest, showUi: taxonomy.showUi});
  }

  const groups = remote.groups ?? [];
  for (const group of groups) {
    if (group.active === false) {
      warnings.push({kind: 'field_group', name: group.key, issue: 'inactive field group retained; not an active editor'});
      continue;
    }
    if (!group.locations?.length) problems.push({kind: 'field_group', name: group.key, issue: 'field group has no edit location'});
    if (!group.fields?.length) problems.push({kind: 'field_group', name: group.key, issue: 'field group has no fields'});
    for (const field of flattenAcfFields(group.fields)) {
      if (['tab', 'message', 'accordion'].includes(field.type)) {
        if (!field.label && field.type === 'tab') problems.push({kind: 'field', name: field.name, issue: 'tab has no label'});
        continue;
      }
      if (!field.label) problems.push({kind: 'field', name: field.name, issue: 'admin label is empty'});
      if (!field.instructions) warnings.push({kind: 'field', name: field.name, issue: 'admin instructions are empty; review whether this control needs guidance'});
      if (!field.type) problems.push({kind: 'field', name: field.name, issue: 'field type is empty'});
    }
    checks.push({name: `field-group:${group.key}`, pass: true, fields: group.fields?.length ?? 0});
  }

  const stored = auditStoredFields(remote);
  problems.push(...stored.problems);
  warnings.push(...stored.warnings);

  const pageOnFront = remote.settings?.pageOnFront ?? 0;
  const pageForPosts = remote.settings?.pageForPosts ?? 0;
  if (remote.settings?.showOnFront === 'page') {
    const pages = new Map((remote.pages ?? []).map(page => [page.id, page]));
    for (const [name, id, required] of [['page_on_front', pageOnFront, true], ['page_for_posts', pageForPosts, false]]) {
      if (!id && !required) continue; // A site can deliberately have no native posts index.
      if (!Number.isInteger(id) || id <= 0) {
        problems.push({kind: 'settings', name, issue: 'active page assignment requires a positive Page ID'});
        continue;
      }
      const page = pages.get(id);
      if (!page) problems.push({kind: 'settings', name, issue: `assigned Page ${id} is missing from the page inventory`});
      else if (page.status !== 'publish') problems.push({kind: 'settings', name, issue: `assigned Page ${id} is not published (${page.status})`});
    }
    if (pageOnFront > 0 && pageOnFront === pageForPosts) {
      problems.push({kind: 'settings', name: 'page_assignment', issue: 'front page and posts page must be different Pages'});
    }
  }
  const availablePageTemplates = Array.isArray(remote.pageTemplates?.page) ? remote.pageTemplates.page : null;
  if (!availablePageTemplates) {
    problems.push({kind: 'page_template_inventory', name: 'page', issue: 'available page-template inventory is missing'});
  }
  for (const page of remote.pages ?? []) {
    if (!page.template || page.template === 'default') continue;
    if (availablePageTemplates && !availablePageTemplates.includes(page.template)) {
      problems.push({kind: 'page_template', name: page.slug, field: page.template, issue: 'page template is not available to WordPress'});
    }
  }

  let templatesChecked = 0;
  const templatesUnchecked = [];
  for (const [type, posts] of Object.entries(remote.posts ?? {})) {
    if (type === 'page') continue; // Native Pages retain their existing inventory contract.
    for (const post of posts) {
      if (!Object.hasOwn(post, 'template')) {
        templatesUnchecked.push({type, id: post.id});
        continue;
      }
      if (!post.template || post.template === 'default') { templatesChecked++; continue; }
      const available = post.availableTemplates ?? remote.pageTemplates?.[type];
      if (!Array.isArray(available)) {
        templatesUnchecked.push({type, id: post.id});
        warnings.push({kind: 'post_template_inventory', name: type, id: post.id, issue: 'named template assignment was not checked: applicable template inventory is missing'});
      } else if (!available.includes(post.template)) {
        templatesChecked++;
        problems.push({kind: 'post_template', name: type, id: post.id, field: post.template, issue: 'assigned template is not available to this content object'});
      } else templatesChecked++;
    }
  }
  if (templatesUnchecked.length) warnings.push({kind: 'post_template_inventory', issue: 'some content template assignments were not checked; collect a current inventory', records: templatesUnchecked});

  let hierarchiesChecked = 0;
  const hierarchiesUnchecked = [];
  for (const [taxonomy, definition] of Object.entries(remote.taxonomies ?? {})) {
    if (!definition.hierarchical) continue;
    const inventory = remote.termInventory?.[taxonomy];
    const terms = (remote.terms ?? []).filter(term => term.taxonomy === taxonomy);
    if (inventory?.complete === false) {
      hierarchiesUnchecked.push(taxonomy);
      problems.push({kind: 'taxonomy_inventory', name: taxonomy, issue: 'term collection failed; hierarchy was not checked'});
      continue;
    }
    if (inventory?.complete !== true || terms.some(term => !Object.hasOwn(term, 'parent'))) {
      hierarchiesUnchecked.push(taxonomy);
      warnings.push({kind: 'taxonomy_inventory', name: taxonomy, issue: 'hierarchy was not checked: complete term/parent inventory is unavailable'});
      continue;
    }
    hierarchiesChecked++;
    const byId = new Map(terms.map(term => [term.id, term]));
    if (byId.size !== terms.length) problems.push({kind: 'taxonomy_hierarchy', name: taxonomy, issue: 'duplicate term IDs in inventory'});
    const visited = new Set();
    for (const term of terms) {
      if (!Number.isInteger(term.id) || term.id <= 0 || !Number.isInteger(term.parent) || term.parent < 0) {
        problems.push({kind: 'taxonomy_hierarchy', name: taxonomy, id: term.id, issue: 'term IDs and parent IDs must be valid integers'});
        continue;
      }
      if (term.parent && !byId.has(term.parent)) problems.push({kind: 'taxonomy_hierarchy', name: taxonomy, id: term.id, issue: `parent term ${term.parent} is absent from this taxonomy`});
      const path = new Set();
      let current = term.id;
      while (byId.has(current) && !visited.has(current)) {
        if (path.has(current)) {
          problems.push({kind: 'taxonomy_hierarchy', name: taxonomy, id: current, issue: 'classification parent cycle'});
          break;
        }
        path.add(current);
        current = byId.get(current).parent;
      }
      for (const id of path) visited.add(id);
    }
  }

  checks.push({name: 'settings', pass: problems.every(problem => problem.kind !== 'settings'), front: pageOnFront, posts: pageForPosts});
  checks.push({name: 'page-templates', pass: !problems.some(problem => ['page_template', 'page_template_inventory'].includes(problem.kind)), available: availablePageTemplates?.length ?? 0});
  checks.push({name: 'content-templates', pass: !problems.some(problem => problem.kind === 'post_template'), checked: templatesChecked, complete: templatesUnchecked.length === 0, unchecked: templatesUnchecked});
  checks.push({name: 'taxonomy-hierarchy', pass: !problems.some(problem => ['taxonomy_inventory', 'taxonomy_hierarchy'].includes(problem.kind)), checked: hierarchiesChecked, complete: hierarchiesUnchecked.length === 0, unchecked: hierarchiesUnchecked});
  checks.push({name: 'stored-values', pass: !problems.some(problem => ['stored_meta', 'stored_term_meta'].includes(problem.kind)), checked: stored.checked});
  return {pass: problems.length === 0, checks, problems, warnings};
}
