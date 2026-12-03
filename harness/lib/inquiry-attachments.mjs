import {existsSync, readFileSync} from 'node:fs';
import {projectFile} from './config.mjs';
export const attachmentFiles=['includes/inquiry-attachments.php','includes/inquiry-attachment-field.php','assets/js/inquiry-attachments.js','assets/css/inquiry-attachments.css'];
export const defaultAttachmentContract={required:true};
/** Source distribution gate; actual upload, permissions and MIME delivery require live acceptance. */
export function checkInquiryAttachmentSource(root, project) {
  if (project.inquiryAttachments?.required !== true) return {name:'inquiry-attachments',pass:true,status:'not-required',checks:[]};
  const checks=[];
  try {
    const pluginRoot=projectFile(root,project.paths.plugin);
    for(const path of attachmentFiles) checks.push({name:path,pass:existsSync(projectFile(pluginRoot,path))});
    const main=projectFile(pluginRoot,project.pluginMain ?? `${project.plugin}.php`);
    const code=existsSync(main)?readFileSync(main,'utf8'):'';
    checks.push({name:'business-plugin-boots-attachments',pass:/\\Attachments\\Module::boot\s*\(/.test(code)});
    checks.push({name:'fluent-forms-dependency',pass:project.requiredPlugins.includes('fluentform')});
  }catch(error){checks.push({name:'owned-module-paths',pass:false,detail:error.message});}
  return {name:'inquiry-attachments',pass:checks.every(check=>check.pass),checks};
}
