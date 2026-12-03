import {createHash} from 'node:crypto';

export const modelKeyLimits = {post:20,term:32};

/** WordPress registration keys are storage identities, separate from project names. */
export function modelKeyError(value, kind = 'post') {
  const limit = modelKeyLimits[kind];
  if (typeof value !== 'string' || !/^[a-z0-9_-]+$/.test(value) || value.length > limit) {
    return `${kind === 'term' ? 'Taxonomy' : 'Post type'} key must contain 1-${limit} lowercase letters, digits, underscores or dashes`;
  }
  return undefined;
}

/** Keep existing short-name scaffolds; only new long-name projects need a compact key. */
export function productPostTypeKey(projectSlug) {
  const readable = `${projectSlug}_product`;
  if (!modelKeyError(readable)) return readable;
  const digest = createHash('sha256').update(projectSlug).digest('hex').slice(0,10);
  return `p_${digest}_product`;
}
