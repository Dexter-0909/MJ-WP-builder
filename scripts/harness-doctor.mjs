import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {setupHostinger} from '../.agents/skills/MJ-WP-builder/scripts/hostinger-setup.mjs';
import {codexSkillInstallation} from '../harness/lib/skill-installation.mjs';
const installationRoot=fileURLToPath(new URL('../',import.meta.url));
const execute=(name,args,timeout=30000,cwd)=>execFileSync(name,args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout,maxBuffer:8*1024*1024});
export function harnessDoctor({setup=false,installSystem=false,deploy=false,connect=false,platform=process.platform,run=execute,exists=existsSync,nodeVersion=process.versions.node,skills=codexSkillInstallation}={}){
 const checks={node:Number(nodeVersion.split('.')[0])>=22};const actions=[];
 const probe=(name,args)=>{try{return run(name,args,30000,name==='npm'?installationRoot:undefined).trim();}catch{return null;}};
 const report={scope:'harness-prerequisites-not-site-acceptance',checks,actions,ready:false,siteCreated:false,deployed:false};
 if(!checks.node){report.next='Codex should prepare supported Node.js 22+ from an official source, refresh its execution PATH and rerun this check; request only any required user-owned system confirmation.';return report;}
 checks.npm=probe('npm',['--version'])!==null;
 checks.unzip=probe('unzip',['-v'])!==null;
 if(!checks.unzip)actions.push('Install unzip before creating or deploying a Starter project with the pinned ACF PRO archive.');
 checks.dependencies=exists(resolve(installationRoot,'node_modules/.package-lock.json'))&&probe('npm',['ls','--depth=0'])!==null;
 if(setup&&checks.npm&&!checks.dependencies){try{run('npm',['ci'],180000,installationRoot);actions.push('npm-ci');checks.dependencies=true;}catch{report.next='npm ci failed; inspect local dependency installation';return report;}}
 checks.skillRuntime=exists(resolve(installationRoot,'.agents/skills/MJ-WP-builder/scripts/wp.mjs'));
 if(setup&&checks.dependencies){try{run('npm',['run','build'],180000,installationRoot);checks.skillRuntime=true;actions.push('build-and-verify-bundled-skills');}catch{report.next='Build or bundled Skill integrity check failed';return report;}}
 checks.skillIntegrity=false;
 if(checks.skillRuntime){try{const r=JSON.parse(run(process.execPath,[resolve(installationRoot,'.agents/skills/MJ-WP-builder/scripts/wp.mjs'),'--help']));checks.skillIntegrity=r.ok===true&&Array.isArray(r.result?.commands);}catch{/* Fail closed. */}}
 report.codexSkills=skills({setup:setup&&checks.dependencies&&checks.skillIntegrity,platform});
 checks.codexSkills=report.codexSkills.ready;
 if(report.codexSkills.changed)actions.push('install-codex-skill-suite');
 checks.dockerCli=probe('docker',['--version'])!==null;
 if(!checks.dockerCli&&installSystem&&platform==='darwin'&&probe('brew',['--version'])){
  try{run('brew',['install','--cask','docker'],180000);actions.push('install-docker-desktop');checks.dockerCli=probe('docker',['--version'])!==null;}catch{report.next='Docker Desktop installation requires local attention; no raw installer output published';return report;}
 }
 checks.compose=checks.dockerCli&&probe('docker',['compose','version'])!==null;
 checks.dockerEngine=checks.dockerCli&&probe('docker',['info','--format','{{.ServerVersion}}'])!==null;
 report.wordpress={core:'isolated WordPress Playground preview via scripts/lab.mjs --project <site-dir>; verifies the project plugin contract',wpCli:'remote WP-CLI over project SSH; host wp command unnecessary',plugins:'new-site baseline declared in project.json; installed during setup/deploy',mcp:'not-used-by-harness'};
 if(deploy)report.hostinger=setupHostinger({install:setup,connect,platform,run});
 report.ready=['node','npm','unzip','dependencies','skillRuntime','skillIntegrity','codexSkills'].every(name=>checks[name])&&(!deploy||(report.hostinger.cli==='available'&&(!connect||report.hostinger.account==='hosting-orders-readable')));
 report.next=report.ready?'Local tooling and five sibling Codex Skills are ready. Return to the matching MJ-WP-builder Router and continue the customer\'s current authorized stage. Project preparation, source initialization and preview follow that stage and the actual customer workspace. This check does not create a site or establish website, SMTP or deployment acceptance.':!checks.codexSkills?report.codexSkills.next:'Codex should resolve the failed required checks using Setup and rerun the relevant check; use --setup when installation or build repair is needed.';
 return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=process.argv.slice(2);if(args.some(a=>!['--setup','--install-system','--deploy','--connect'].includes(a))||args.includes('--connect')&&!args.includes('--deploy'))throw new Error('Usage: harness-doctor.mjs [--setup] [--install-system] [--deploy [--connect]]');
 const report=harnessDoctor({setup:args.includes('--setup'),installSystem:args.includes('--install-system'),deploy:args.includes('--deploy'),connect:args.includes('--connect')});console.log(JSON.stringify(report,null,2));if(!report.ready)process.exitCode=1;
}
