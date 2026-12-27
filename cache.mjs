import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
const assets=['/','/manifest.webmanifest','/192.png','/512.png','/mark.svg','/buddies.svg',...readdirSync('.next/static',{recursive:true}).filter(x=>/\.(js|css|woff2)$/.test(x)).map(x=>'/_next/static/'+x)]
writeFileSync('public/sw.js','const cacheName="kitna-'+readFileSync('.next/BUILD_ID','utf8').trim()+'",assets='+JSON.stringify(assets)+';\n'+readFileSync('src/worker.js','utf8'))
