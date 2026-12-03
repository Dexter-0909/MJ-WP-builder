import {existsSync, readFileSync} from 'node:fs';
import {projectFile} from './config.mjs';

export const attributionFields = [
  'wb_first_landing_url', 'wb_first_referrer', 'wb_first_touch_at',
  'wb_last_landing_url', 'wb_last_referrer', 'wb_last_touch_at',
  'wb_submission_url', 'wb_attribution_status',
];
export const attributionTransport = 'wb_attribution_payload';
export const defaultAttributionContract = {
  required: true, module: 'includes/inquiry-attribution.php',
  script: 'assets/js/inquiry-attribution.js', entryRoute: '/',
};

/** Declared capability checks apply to Starter and custom source alike; no theme selectors. */
export function checkInquiryAttributionSource(root, project) {
  if (project.inquiryAttribution?.required !== true) return {name:'inquiry-attribution', pass:true, status:'not-required', checks:[]};
  const checks=[];
  try {
    const pluginRoot=projectFile(root,project.paths.plugin);
    const main=projectFile(pluginRoot,project.pluginMain ?? `${project.plugin}.php`);
    const module=projectFile(pluginRoot,project.inquiryAttribution.module);
    const script=projectFile(pluginRoot,project.inquiryAttribution.script);
    checks.push({name:'module-file',pass:existsSync(module)}, {name:'public-script-file',pass:existsSync(script)});
    const bootstrap=existsSync(main)?readFileSync(main,'utf8'):'';
    checks.push({name:'business-plugin-boots-module',pass:/\\Attribution\\Module::boot\s*\(/.test(bootstrap)});
    checks.push({name:'fluent-forms-dependency',pass:project.requiredPlugins.includes('fluentform')});
  } catch(error) {checks.push({name:'owned-module-paths',pass:false,detail:error.message});}
  return {name:'inquiry-attribution',pass:checks.every(check=>check.pass),checks};
}

/** A synthetic campaign on the project's actual route; never an external navigation. */
export function attributionProbeUrl(base, entryRoute, operationId) {
  const origin=new URL(base);
  const url=new URL(entryRoute,origin);
  if (!['http:','https:'].includes(url.protocol) || url.origin !== origin.origin) throw new Error('Attribution entry route must remain on the verified site origin');
  const probe=`utm_source=wordpress-builder-verification&gclid=wb-${encodeURIComponent(operationId)}&wb_probe=a%2Bb&wb_probe=two%20words`;
  url.search += (url.search?'&':'?')+probe;
  return url.href;
}

export function compareAttributionResponse(response,expected) {
  const mismatchedFields=attributionFields.filter(key=>typeof expected?.[key]!=='string' || response?.[key]!==expected[key]);
  if (Object.hasOwn(response ?? {},attributionTransport)) mismatchedFields.push(attributionTransport);
  return {pass:mismatchedFields.length===0,mismatchedFields};
}
