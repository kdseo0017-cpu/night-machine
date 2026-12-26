
import { build } from '@REPO@/node_modules/esbuild/lib/main.js';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const R='@REPO@/', S='@HERE@/';
const js = await build({ entryPoints:[S+'dev.ts'], bundle:true, format:'iife', platform:'browser', target:'es2022', minify:false, write:false, nodePaths:[R+'node_modules'], logLevel:'warning' });
const dir=R+'src/ui/look/baked/';
const baked=readdirSync(dir).filter(f=>/\.(avif|json)$/.test(f)).sort().map(f=>`<script type="text/plain" id="bake:${f}">${readFileSync(dir+f).toString(f.endsWith('.json')?'utf8':'base64')}</script>`).join('\n');
const E='@BAKED@/';const extra=readdirSync(E).filter(f=>/\.(avif|json)$/.test(f)).sort().map(f=>`<script type="text/plain" id="bake:${f}">${readFileSync(E+f).toString(f.endsWith('.json')?'utf8':'base64')}</script>`).join('\n');
writeFileSync(S+'dev.html', readFileSync(S+'page.html','utf8').replace('<!--BAKED-->',()=>baked+extra).replace('/*JS*/',()=>js.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')));
console.log('ok');
