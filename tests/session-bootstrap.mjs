import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import assert from 'node:assert/strict';
const source=readFileSync('public/app.js','utf8');
const initialize=source.slice(source.indexOf('async function initialize(){'),source.indexOf('function updateAccount(){'));
function bootstrap(request){const elements={},classes=new Set(['locked','auth-boot']);const context=createContext({accountEpoch:0,ready:false,account:null,allData:{},scope:'me',currentView:'feed',navigator:{onLine:true},document:{body:{classList:{add(...v){v.forEach(x=>classes.add(x));},remove(...v){v.forEach(x=>classes.delete(x));}}}},$:id=>elements[id]??=( {} ),request,valid:()=>true,pendingInvite:()=>'',updateAccount(){},render(){},view(){},showLogin(message){context.ready=false;context.account=null;context.loginMessage=message;classes.delete('auth-boot');classes.add('locked');},loginMessage:null});runInContext(initialize,context);return {context,elements,classes};}
let b=bootstrap(async path=>path==='account'?{user:{id:'a'}}:{me:{},partner:{},us:{},legacy:{}});await b.context.initialize();assert.equal(b.context.ready,true);assert(!b.classes.has('locked'));assert(!b.classes.has('auth-boot'));assert.equal(b.context.loginMessage,null);
b=bootstrap(async()=>{throw Object.assign(Error('indisponível'),{status:503});});await b.context.initialize();assert(b.classes.has('auth-boot'));assert.equal(b.context.loginMessage,null);assert.equal(b.elements.bootRetry.hidden,false);
b=bootstrap(async()=>{throw Object.assign(Error('sessão encerrada'),{status:401});});await b.context.initialize();assert(!b.classes.has('auth-boot'));assert.equal(b.context.loginMessage,'');
let resolve;const waiting=new Promise(r=>resolve=r);b=bootstrap(async path=>path==='account'?waiting:{me:{},partner:{},us:{},legacy:{}});const pending=b.context.initialize();b.context.accountEpoch++;b.context.account={user:{id:'other'}};resolve({user:{id:'old'}});await pending;assert.equal(b.context.account.user.id,'other','Late old-account response cannot replace a new account');assert.equal(b.context.ready,false);
// Two tabs share the browser Web Lock, but each has its own in-memory single-flight.
const requestSource=source.slice(source.indexOf('async function request('),source.indexOf('function pendingInvite('));let authenticated=false,refreshCalls=0,tail=Promise.resolve();
const locks={request(name,fn){assert.equal(name,'clima-session-refresh');const next=tail.then(fn);tail=next.catch(()=>{});return next;}};
const fetch=async(url,init)=>{if(url==='/api/auth'){refreshCalls++;assert.equal(JSON.parse(init.body).action,'refresh');authenticated=true;return new Response('{}');}return new Response('{}',{status:authenticated?200:401});};
function tab(){const c=createContext({fetch,navigator:{locks},AbortSignal,Error,refreshPromise:null});runInContext(requestSource,c);return c;}
const a=tab(),c=tab();await Promise.all([a.request('entries'),a.request('account'),c.request('account')]);assert.equal(refreshCalls,1,'Concurrent tabs must not rotate the same provider token repeatedly');
console.log('PASS: bootstrap avoids login flash, preserves offline/retry state, rejects late account responses and coordinates silent refresh across tabs.');
