// Audit a base dictionary using the same pack reader and lookup rules as DungeonViewer.
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const root = path.resolve(__dirname, '..')
const input = path.resolve(process.argv[2] || path.join(root,'assets'))
const output = path.resolve(process.argv[3] || path.join(root,'.atlas-audit'))
const dictionary = path.resolve(process.argv[4] || path.join(root,'words.txt'))
const html = fs.readFileSync(path.join(root,'DungeonViewer.html'),'utf8')
function section(start,end) {
  const a=html.indexOf(start), b=html.indexOf(end,a+start.length)
  if(a<0||b<0) throw Error('Проверьте границы функций DungeonViewer.html — '+start)
  return html.slice(a,b)
}
const atlas=vm.runInNewContext([
  'const machine=new Map(),pending=new Set(),collecting=true,window={dungeonViewer:true}',
  section('const keepNames=', 'function updateAction('),
  section('const encoder=new TextEncoder()', 'const cache=new Promise('),
  section('const original=item=>','\n'),
  ';({parsePack,original,loadWords,dict,norm,translate,pending})'
].join('\n'),{TextEncoder,TextDecoder,DataView,Uint8Array})
const text=fs.readFileSync(dictionary,'utf8')
const issues=[], duplicates=[], seen=new Map()
for(const [i,line] of text.split(/\r?\n/).entries()){
  for(const entry of line.split('|')){
    if(!entry.trim())continue
    const [key,value,...extra]=entry.trim().split('=')
    const id=atlas.norm(key)
    if(!id||value===undefined||extra.length>1||(!value.trim()&&id!=='drink glass'))
      issues.push({line:i+1,entry,problem:'Формат'})
    if(seen.has(id)) (entry===seen.get(id)?duplicates:issues).push({line:i+1,entry,previous:seen.get(id),problem:'Повтор ключа'})
    seen.set(id,entry)
  }
}
atlas.loadWords(text)
function* walk(dir){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
    const file=path.join(dir,entry.name)
    if(entry.isDirectory())yield* walk(file)
    else if(entry.isFile()&&/\.dungeondraft_pack$/i.test(file))yield file
  }
}
async function readPack(file){
  const fd=fs.openSync(file,'r')
  try{
    const size=fs.fstatSync(fd).size
    function slice(start,end){
      const length=Math.min(end,size)-start
      if(length<0||length>128*1024*1024)throw Error('Недопустимый размер записи')
      const data=Buffer.alloc(length)
      let n=0
      while(n<length){
        const read=fs.readSync(fd,data,n,length-n,start+n)
        if(!read)throw Error('Неполный файл')
        n+=read
      }
      return {arrayBuffer:()=>data.buffer,text:()=>data.toString('utf8').replace(/^\uFEFF/,'')}
    }
    return await atlas.parsePack({name:path.basename(file),size,slice})
  }finally{fs.closeSync(fd)}
}
const terms=new Map(),unknown=new Map()
function track(type,source,example){
  const id=JSON.stringify([type,source])
  if(!terms.has(id)){
    atlas.pending.clear()
    const [title,search]=atlas.translate(source)
    terms.set(id,{type,source,title,search,missing:[...atlas.pending],count:0,examples:[]})
  }
  const row=terms.get(id)
  row.count++
  if(row.examples.length<3&&!row.examples.some(x=>x.pack===example.pack&&x.path===example.path))row.examples.push(example)
  for(const word of row.missing)unknown.set(word,(unknown.get(word)||0)+1)
}
async function main(){
  const packs=[],errors=[]
  for(const file of walk(input)){
    const pack=path.relative(input,file)
    try{
      const data=await readPack(file)
      packs.push({pack,name:data.name,count:data.items.length})
      for(const item of data.items){
        const context={pack,path:item.path,tags:item.tags}
        track('object',atlas.original(item),context)
        track('kind',item.kind,context)
        for(const tag of item.tags)track('tag',tag,context)
      }
    }catch(error){errors.push({pack,message:error.message})}
  }
  const rows=[...terms.values()].sort((a,b)=>b.count-a.count||a.source.localeCompare(b.source))
  const summary={packs,errors,objects:packs.reduce((n,p)=>n+p.count,0),unique:rows.length,
    needsReview:rows.filter(r=>r.missing.length).length,issues,duplicates,
    unknown:[...unknown].sort((a,b)=>b[1]-a[1])}
  fs.mkdirSync(output,{recursive:true})
  fs.writeFileSync(path.join(output,'summary.json'),JSON.stringify(summary,null,2))
  for(const type of ['kind','tag','object'])
    fs.writeFileSync(path.join(output,type+'.jsonl'),rows.filter(r=>r.type===type).map(r=>JSON.stringify(r)).join('\n')+'\n')
  console.log({packs:packs.length,objects:summary.objects,unique:rows.length,needsReview:summary.needsReview,
    unknown:unknown.size,duplicates:duplicates.length,issues:issues.length,errors:errors.length,output})
  if(!packs.length||errors.length||issues.length)process.exitCode=1
}
main().catch(error=>{console.error(error);process.exitCode=1})
