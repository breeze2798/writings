const fs=require('node:fs'),path=require('node:path');
const files=['index.html','app.js','engine.js','style.css'];fs.mkdirSync('docs',{recursive:true});
for(const file of files)fs.copyFileSync(path.join('dist',file),path.join('docs',file));
fs.writeFileSync('docs/.nojekyll','');console.log('Prepared GitHub Pages: docs/');
