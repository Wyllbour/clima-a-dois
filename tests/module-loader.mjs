import {readFileSync} from 'node:fs';
import ts from 'typescript';
export function moduleUrl(name){let source=readFileSync('lib/'+name+'.ts','utf8');for(const dependency of ['social-service','game-service','community-service','partner-signup','truth-game','truth-deck'])if(source.includes("'./"+dependency+"'"))source=source.replaceAll("'./"+dependency+"'",JSON.stringify(moduleUrl(dependency)));const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;return 'data:text/javascript;base64,'+Buffer.from(js).toString('base64');}
