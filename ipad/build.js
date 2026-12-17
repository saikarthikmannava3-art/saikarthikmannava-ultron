const fs=require('node:fs')
fs.mkdirSync('public',{recursive:true})
for(const file of ['app.js','hybrid.js','voice.js','index.html','icon.png'])
  fs.copyFileSync(file,'public/'+file)
const root='node_modules/@wllama/wllama/'
fs.copyFileSync(root+'esm/index.js','public/engine.js')
fs.copyFileSync(root+'esm/single-thread/wllama.wasm','public/wllama.wasm')
fs.copyFileSync(root+'LICENCE','public/wllama-license.txt')
