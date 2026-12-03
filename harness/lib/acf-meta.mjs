function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function indexFields(fields, index = new Map(), visited = new Set()) {
  for (const field of fields ?? []) {
    if (!field || typeof field !== 'object' || visited.has(field)) continue;
    visited.add(field);
    if (typeof field.key === 'string' && field.key) index.set(field.key, field);
    indexFields(field.sub_fields, index, visited);
    for (const layout of field.layouts ?? []) indexFields(layout.sub_fields, index, visited);
  }
  return index;
}

export function flattenAcfFields(fields = []) {
  return fields.flatMap(field => [
    field,
    ...flattenAcfFields(field.sub_fields),
    ...(field.layouts ?? []).flatMap(layout => flattenAcfFields(layout.sub_fields)),
  ]);
}

/** Match an ACF meta key against the field tree that can edit its value. */
export function acfMetaKeyHasDefinition(metaKey, fields) {
  const fieldIndex = indexFields(fields);
  const matches = (field, prefix = '', stack = new Set()) => {
    if (!field || typeof field.name !== 'string' || !field.name) return false;
    const name = `${prefix}${escapeRegExp(field.name)}`;
    if (new RegExp(`^${name}$`).test(metaKey)) return true;
    if (stack.has(field)) return false;
    const nextStack = new Set(stack).add(field);
    const childMatches = (children, childPrefix) => (children ?? []).some(child => matches(child, childPrefix, nextStack));

    if (field.type === 'group' && childMatches(field.sub_fields, `${name}_`)) return true;
    if (field.type === 'repeater' && childMatches(field.sub_fields, `${name}_\\d+_`)) return true;
    if (field.type === 'flexible_content') {
      for (const layout of field.layouts ?? []) {
        if (childMatches(layout.sub_fields, `${name}_\\d+_`)) return true;
      }
    }
    if (field.type === 'clone') {
      const cloned = (field.clone ?? []).map(key => fieldIndex.get(key)).filter(Boolean);
      const clonePrefix = field.prefix_name ? `${name}_` : prefix;
      if (childMatches(cloned, clonePrefix)) return true;
    }
    return false;
  };

  return (fields ?? []).some(field => matches(field));
}
