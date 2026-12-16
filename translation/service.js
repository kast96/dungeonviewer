const {Worker} = require('node:worker_threads')
const {readFile} = require('node:fs/promises')
const path = require('node:path')
const pair = {from:'en',to:'ru'}
let worker, busy=false, idle, id=0

function release(){
  clearTimeout(idle)
  worker?.terminate()
  worker=null
}
function call(name,...args){
  return new Promise((resolve,reject)=>{
    const current=worker
    const timeout=setTimeout(()=>end(Error('Translation timed out')),60000)
    function end(error,result){
      clearTimeout(timeout)
      current.off('error',end)
      current.off('message',onMessage)
      current.off('exit',onExit)
      if(error)reject(error)
      else resolve(result)
    }
    function onExit(){end(Error('Translation stopped'))}
    function onMessage({error,result}){end(error,result)}
    current.once('error',end)
    current.once('exit',onExit)
    current.once('message',onMessage)
    current.postMessage({id:++id,name,args})
  })
}
async function translate(lines){
  if(busy||!Array.isArray(lines)||lines.length>32||
     lines.some(s=>typeof s!=='string'||!s.trim()||s.length>200))throw Error('Invalid batch')
  busy=true
  clearTimeout(idle)
  try {
    if(!worker){
      worker=new Worker(path.join(__dirname,'worker/translator-worker.js'))
      await call('initialize',{})
      const load=async file=>new Uint8Array(await readFile(path.join(__dirname,file))).buffer
      await call('loadTranslationModel',pair,{
        model:await load('model.enru.intgemm.alphas.bin'),
        shortlist:await load('lex.50.50.enru.s2t.bin'),
        vocabs:[await load('vocab.enru.spm')]
      })
    }
    const result=await call('translate',{models:[pair],texts:lines.map(text=>({text,html:false,qualityScores:false}))})
    idle=setTimeout(release,15000)
    return result.map(r=>r.target.text.trim())
  }catch(error){release();throw error}
  finally{busy=false}
}
module.exports={translate,release}
