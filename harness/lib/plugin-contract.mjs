/** Shared read-only directory-plugin contract; never installs or changes plugins. */
export function inspectPluginContract(project, installed, {requireActive = false, includeModel = false} = {}) {
  if (!Array.isArray(installed) || installed.some(plugin => !plugin || typeof plugin.name !== 'string')) {
    throw new Error('WordPress plugin inventory is invalid');
  }
  const required = [...new Set([...(project.requiredPlugins ?? []), ...(includeModel ? [project.plugin] : [])])];
  const missing = required.filter(name => !installed.some(plugin => plugin.name === name
    && (!requireActive || ['active', 'active-network'].includes(plugin.status))));
  if (requireActive && missing.length) throw new Error(`Update requires existing active plugins: ${missing.join(', ')}. Complete plugin setup first.`);
  const versions = {};
  for (const name of required) {
    const current = installed.find(plugin => plugin.name === name);
    const pinned = project.pluginVersions?.[name];
    if (pinned && current && current.version !== pinned) {
      throw new Error(`Remote ${name} version ${current.version} differs from project pin ${pinned}; review and update the project lock before changing code`);
    }
    if (current) versions[name] = current.version ?? null;
  }
  return {required, missing, versions};
}
