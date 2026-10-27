import {readFileSync} from 'node:fs';
import {posix} from 'node:path';
import ts from 'typescript';
const cache=new Map();
export function moduleUrl(name){if(cache.has(name))return cache.get(name);let source=readFileSync('lib/'+name+'.ts','utf8');source=source.replace(/(['"])(\.\.?\/[^'"]+)\1/g,(_all,_quote,path)=>JSON.stringify(moduleUrl(posix.normalize(posix.join(posix.dirname(name),path)))));source=source.replaceAll("'@block65/webcrypto-web-push'",JSON.stringify(import.meta.resolve('@block65/webcrypto-web-push')));const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;const url='data:text/javascript;base64,'+Buffer.from(js).toString('base64');cache.set(name,url);return url;}
