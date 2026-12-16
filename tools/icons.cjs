// Regenerate the checked-in application icons on macOS from the original PNG.
const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const dir=path.resolve(__dirname,'../branding')
const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'dv-icon-'))
function png(size){
  const file=path.join(temp,size+'.png')
  if(!fs.existsSync(file))execFileSync('sips',['-Z',String(size),path.join(dir,'logo.png'),'--out',file])
  return file
}
// Let macOS encode Finder's small icons and distinguish 1x from Retina sizes.
const iconset=path.join(temp,'DungeonViewer.iconset')
fs.mkdirSync(iconset)
for(const size of [16,32,128,256,512]){
  for(const scale of [1,2]){
    const name='icon_'+size+'x'+size+(scale===2?'@2x':'')+'.png'
    fs.copyFileSync(png(size*scale),path.join(iconset,name))
  }
}
execFileSync('iconutil',['-c','icns',iconset,'-o',path.join(dir,'DungeonViewer.icns')])
if(process.argv.includes('--mac-only'))process.exit(0)
const sizes=[16,24,32,48,64,128,256]
const header=Buffer.alloc(6+16*sizes.length)
header.writeUInt16LE(1,2)
header.writeUInt16LE(sizes.length,4)
let offset=header.length
const images=sizes.map((size,i)=>{
  const data=fs.readFileSync(png(size)),pos=6+i*16
  header[pos]=header[pos+1]=size%256
  header.writeUInt16LE(1,pos+4)
  header.writeUInt16LE(32,pos+6)
  header.writeUInt32LE(data.length,pos+8)
  header.writeUInt32LE(offset,pos+12)
  offset+=data.length
  return data
})
fs.writeFileSync(path.join(dir,'DungeonViewer.ico'),Buffer.concat([header,...images]))
