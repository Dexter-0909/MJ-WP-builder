import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rankMathConfig, rankMathScopeConfig, configureRankMathScope, rankMathSitemapPaths, verifyRankMath} from '../../harness/lib/seo.mjs';

test('new inquiry Starter does not opt into Product rich snippets or overwrite explicit project choices', () => {
  const starter = JSON.parse(readFileSync(new URL('../../examples/classic-b2b-starter/project.example.json', import.meta.url), 'utf8'));
  const config = rankMathConfig(starter);
  assert.equal(config.postTypes.find(type => type.name === 'starter_product').richSnippet, 'off');
  assert.equal(config.postTypes.find(type => type.name === 'post').richSnippet, 'article');
  assert.equal(config.postTypes.find(type => type.name === 'page').richSnippet, 'off');
  starter.seo.postTypes.find(type => type.name === 'starter_product').richSnippet = 'product';
  assert.equal(rankMathConfig(starter).postTypes.find(type => type.name === 'starter_product').richSnippet, 'product');
});

test('Rank Math config derives content types and keeps approved modules only', () => {
  const config = rankMathConfig({
    title: 'Demo',
    contentCounts: [{label: 'Parts', postType: 'demo_part'}, {label: 'RFQ', postType: 'demo_rfq'}],
    seo: {
      organization: 'Demo Org',
      postTypes: [{name: 'demo_part'}, {name: 'demo_guide', richSnippet: 'article'}],
      taxonomies: [{name: 'demo_family'}],
      noindex: ['demo_archive'],
    },
  });
  assert.deepEqual(config.modules, ['sitemap', 'rich-snippet', 'acf', 'redirections', '404-monitor']);
  assert.deepEqual(config.postTypes.map(type => type.name), ['demo_part', 'demo_guide', 'post', 'page']);
  assert.equal(config.postTypes.find(type => type.name === 'demo_guide').richSnippet, 'article');
  assert.deepEqual(config.taxonomies.map(taxonomy => taxonomy.name), ['demo_family']);
});

test('Rank Math default includes post and page without private RFQ models', () => {
  const config = rankMathConfig({title: 'Demo', contentCounts: [{label: 'RFQ', postType: 'demo_rfq'}]});
  assert.deepEqual(config.postTypes.map(type => type.name), ['post', 'page']);
});

test('Rank Math verification derives every configured business sitemap', () => {
  const project = {
    title: 'Demo',
    contentCounts: [{label: 'Parts', postType: 'demo_part'}, {label: 'RFQ', postType: 'demo_rfq'}],
    seo: {
      postTypes: [{name: 'post'}, {name: 'page'}, {name: 'demo_part'}],
      taxonomies: [{name: 'demo_family'}],
    },
  };
  assert.deepEqual(rankMathSitemapPaths(project), [
    '/sitemap_index.xml',
    '/post-sitemap.xml',
    '/page-sitemap.xml',
    '/demo_part-sitemap.xml',
    '/demo_family-sitemap.xml',
  ]);
});

test('preview verification checks noindex without requiring indexable sitemaps', async () => {
  const visited = [];
  const ssh = {wp: () => JSON.stringify({version: '1.0.279', pro: false, registrationSkip: true, configured: true, frontend: true, blogPublic: 0})};
  const fetchImpl = async url => {
    visited.push(url);
    return {status: 200, text: async () => '<html><head><meta name="robots" content="follow, noindex"/></head></html>'};
  };
  const result = await verifyRankMath({domain: 'preview.example.com', title: 'Preview'}, ssh, {fetchImpl});
  assert.equal(result.pass, true);
  assert.deepEqual(visited, ['https://preview.example.com/']);
});

test('preview verification rejects a page missing noindex', async () => {
  const ssh = {wp: () => JSON.stringify({version: '1.0.279', pro: false, registrationSkip: true, configured: true, frontend: true, blogPublic: 0})};
  const fetchImpl = async () => ({status: 200, text: async () => '<html><head><title>Preview</title></head></html>'});
  await assert.rejects(verifyRankMath({domain: 'preview.example.com', title: 'Preview'}, ssh, {fetchImpl}), /Rank Math verification failed/);
});


test('scoped SEO selects declared types and refuses unknown names before staging', () => {
  const project = {title:'Demo',seo:{postTypes:[{name:'service',richSnippet:'off'}],taxonomies:[{name:'service_type'}],noindex:['service']}};
  const config = rankMathScopeConfig(project,{postTypes:['service','service']});
  assert.deepEqual(config.postTypes.map(type=>type.name),['service']);
  assert.equal(config.taxonomies.length,0);
  let writes=0;
  const ssh={run:()=>{writes++;}};
  assert.throws(()=>configureRankMathScope(project,ssh,{postTypes:['missing']}),/Declare SEO/);
  assert.throws(()=>configureRankMathScope(project,ssh,{}),/requires/);
  assert.equal(writes,0);
});

test('scoped SEO stages only selected type config and checks readback without setup', () => {
  const staged=[];
  const calls=[];
  const ssh={run:(command,options={})=>{if(options.input)staged.push({command,value:options.input.toString()});},
    wp:args=>{calls.push(args);return args[0]==='eval-file'?JSON.stringify({pass:true,postTypes:['service'],taxonomies:[]}):'';}};
  const result=configureRankMathScope({title:'Keep global title',seo:{postTypes:[{name:'service'},{name:'legacy'}]}},ssh,{postTypes:['service']});
  assert.equal(result.pass,true);
  const payload=JSON.parse(staged.find(item=>item.command.endsWith('config.json')).value);
  assert.deepEqual(payload.postTypes.map(type=>type.name),['service']);
  assert.equal(Object.hasOwn(payload,'organization'),false);
  assert.ok(!calls.some(args=>args.includes('install')||args.includes('activate')));
});
