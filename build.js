const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const platform = process.argv[2] || process.platform
const mac = platform === 'darwin'
const out = path.resolve('dist',mac?'mac':platform==='win32'?'windows':'linux')
const runtime = process.argv[3] || path.join(__dirname,'node_modules','electron','dist')
if (!fs.existsSync(runtime)) throw Error('Run npm install before building')
fs.mkdirSync(out,{recursive:true})
const app = mac ? path.join(out,'DungeonViewer.app') : out
if (mac) {
  execFileSync('ditto',[path.join(runtime,'Electron.app'),app])
  for (const [k,v] of Object.entries({CFBundleName:'DungeonViewer',CFBundleDisplayName:'DungeonViewer',CFBundleIdentifier:'local.dungeondraft.dungeonviewer',CFBundleIconFile:'DungeonViewer.icns',CFBundleExecutable:'DungeonViewer'}))
    execFileSync('plutil',['-replace',k,'-string',v,path.join(app,'Contents/Info.plist')])
  fs.renameSync(path.join(app,'Contents/MacOS/Electron'),path.join(app,'Contents/MacOS/DungeonViewer'))
  fs.copyFileSync('branding/DungeonViewer.icns',path.join(app,'Contents/Resources/DungeonViewer.icns'))
  for(const name of ['LICENSE','LICENSES.chromium.html'])
    fs.copyFileSync(path.join(runtime,name),path.join(out,name))
} else {
  fs.cpSync(runtime,out,{recursive:true})
  const ext = platform==='win32'?'.exe':''
  fs.renameSync(path.join(out,'electron'+ext),path.join(out,'DungeonViewer'+ext))
}
const resources = path.join(app,mac?'Contents/Resources':'resources')
const dest = path.join(resources,'app')
fs.mkdirSync(dest,{recursive:true})
for (const name of ['package.json','main.js','preload.js','DungeonViewer.html','words.txt'])
  fs.copyFileSync(name,path.join(dest,name))
fs.mkdirSync(path.join(dest,'branding'),{recursive:true})
fs.copyFileSync('branding/logo.png',path.join(dest,'branding/logo.png'))
fs.cpSync('translation',path.join(dest,'translation'),{recursive:true})
if(mac)execFileSync('codesign',['--force','--deep','--sign','-',app],{stdio:'inherit'})

async function brandWindows(file) {
  const {NtExecutable,NtExecutableResource,Resource,Data}=await require('resedit/cjs').load()
  const exe=NtExecutable.from(fs.readFileSync(file),{ignoreCert:true})
  const resources=NtExecutableResource.from(exe)
  const icons=Data.IconFile.from(fs.readFileSync('branding/DungeonViewer.ico')).icons.map(i=>i.data)
  for(const group of Resource.IconGroupEntry.fromEntries(resources.entries)){
    Resource.IconGroupEntry.replaceIconsForResource(resources.entries,group.id,group.lang,icons)
  }
  for(const info of Resource.VersionInfo.fromEntries(resources.entries)){
    for(const lang of info.getAllLanguagesForStringValues()){
      info.setStringValues(lang,{ProductName:'DungeonViewer',FileDescription:'DungeonViewer',
        InternalName:'DungeonViewer',OriginalFilename:'DungeonViewer.exe'})
    }
    info.outputToResourceEntries(resources.entries)
  }
  resources.outputResource(exe)
  fs.writeFileSync(file,Buffer.from(exe.generate()))
}
if(platform==='win32')brandWindows(path.join(out,'DungeonViewer.exe')).catch(e=>{console.error(e);process.exitCode=1})
