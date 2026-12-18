// Produce static site files with regular same-origin module URLs for mobile browsers.
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const [input,out]=process.argv.slice(2);
const html=readFileSync(input,'utf8');
const token=html.match(/<script type="importmap">(.*?)<\/script><script type="module">import "tankrush\/main\.mjs";<\/script>/);
if(!token)throw Error('Missing practice module bundle');
mkdirSync(out,{recursive:true});
for(const [path,url] of Object.entries(JSON.parse(token[1]).imports)){
  const content=Buffer.from(url.split(',',2)[1],'base64').toString().replaceAll("from 'tankrush/","from './");
  writeFileSync(join(out,path.split('/').at(-1)),content);
}
writeFileSync(join(out,'index.html'),html.replace(token[0],'<script type="module" src="./main.mjs"></script>'));
