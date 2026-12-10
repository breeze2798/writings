const fs=require('node:fs'),path=require('node:path');
const files=['index.html','app.js','engine.js','excel-import.js','student-list.js','vault.js','auth.js','style.css'];fs.mkdirSync('docs',{recursive:true});
for(const file of files)fs.copyFileSync(path.join('dist',file),path.join('docs',file));
fs.cpSync('dist/vendor','docs/vendor',{recursive:true});
fs.writeFileSync('docs/.nojekyll','');console.log('Prepared GitHub Pages: docs/');
