import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
mkdirSync('public/vendor',{recursive:true});
writeFileSync('public/vendor/qrcode-2.0.4.js',readFileSync(require.resolve('qrcode-generator')));
console.log('Vendored qrcode-generator 2.0.4; copyright/license header preserved.');
