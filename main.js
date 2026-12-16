const {app, BrowserWindow, dialog, ipcMain, Menu} = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const {randomUUID} = require('node:crypto')
const {pathToFileURL} = require('node:url')
const page = path.join(__dirname, 'DungeonViewer.html')
// Reuse existing installations' Chromium storage, including IndexedDB and localStorage.
const legacy = path.join(app.getPath('appData'), 'Atlas')
if (path.basename(app.getPath('userData')) === 'DungeonViewer' &&
    require('node:fs').existsSync(path.join(legacy,'collection.json'))) {
  app.setPath('userData',legacy)
  app.setPath('sessionData',legacy)
}
const settings = path.join(app.getPath('userData'), 'collection.json')
let files = new Map()
let win

async function scan(dir, results, errors) {
  const entries = await fs.readdir(dir, {withFileTypes:true})
  for (const entry of entries) {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      try { await scan(file, results, errors) }
      catch { errors.push('Нет доступа к папке ' + file) }
    } else if (entry.isFile() && /\.dungeondraft_pack$/i.test(file)) results.push(file)
  }
}

function handle(channel, fn) {
  ipcMain.handle('dungeonviewer:' + channel, (event,...args) => {
    if (event.sender !== win.webContents || event.senderFrame !== event.sender.mainFrame ||
        event.senderFrame.url !== pathToFileURL(page).href) throw Error('Недоступно')
    return fn(...args)
  })
}
handle('dictionary', () => fs.readFile(path.join(__dirname, 'words.txt'), 'utf8'))
handle('translate', lines => require('./translation/service').translate(lines))
handle('select', async mode => {
  let selection
  if (mode === 'restore') {
    try { selection = JSON.parse(await fs.readFile(settings, 'utf8')) }
    catch { return null }
  } else {
    if (!['folder','files'].includes(mode)) throw Error('Неизвестный режим')
    const result = await dialog.showOpenDialog(win, mode === 'folder'
      ? {title:'Выберите папку с ассетами',properties:['openDirectory']}
      : {title:'Выберите ассеты',properties:['openFile','multiSelections'],
         filters:[{name:'Dungeondraft',extensions:['dungeondraft_pack']}]})
    if (result.canceled) return null
    selection = {mode, paths:result.filePaths}
  }
  const paths = [], errors = [], list = [], next = new Map()
  if (selection.mode === 'folder') {
    const root = selection.paths[0]
    await scan(root, paths, errors)
    paths.sort()
    paths.push(path.join(root,'words.txt'))
  } else paths.push(...selection.paths)
  for (const file of paths) {
    const name = path.basename(file)
    if (!/\.dungeondraft_pack$/i.test(name) && name !== 'words.txt') continue
    try {
      const stat = await fs.lstat(file)
      if (!stat.isFile()) continue
      const id = randomUUID()
      next.set(id, file)
      list.push({id,name,size:stat.size,lastModified:stat.mtimeMs,webkitRelativePath:file})
    } catch { if(name !== 'words.txt') errors.push('Файл недоступен — ' + file) }
  }
  if (list.some(f=>f.name!=='words.txt')) {
    files = next
    if (mode !== 'restore') {
      try { await fs.writeFile(settings, JSON.stringify(selection)) }
      catch { errors.push('Не удалось запомнить выбор') }
    }
  }
  return {list, errors}
})
handle('read', async (id,start,end) => {
  if (!files.has(id) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      start<0 || end<start || end-start>128*1024*1024) throw Error('Ошибка диапазона')
  const file = await fs.open(files.get(id),'r')
  try {
    const bytes = Buffer.alloc(end-start)
    let pos = 0
    while (pos < bytes.length) {
      const {bytesRead} = await file.read(bytes,pos,bytes.length-pos,start+pos)
      if (!bytesRead) throw Error('Файл изменился')
      pos += bytesRead
    }
    return bytes
  } finally { await file.close() }
})

function createWindow() {
  win = new BrowserWindow({icon:path.join(__dirname,'branding','logo.png'),width:1280,height:840,minWidth:640,minHeight:480,
    backgroundColor:'#141519',autoHideMenuBar:true,
    webPreferences:{preload:path.join(__dirname,'preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.loadFile(page)
}
app.whenReady().then(()=>{
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform==='darwin'?[{role:'appMenu'}]:[]),
    {label:'Правка',submenu:[{role:'copy'},{role:'paste'},{role:'cut'},{role:'selectAll'}]},
    {label:'Вид',submenu:[{role:'reload'},{role:'zoomIn'},{role:'zoomOut'},{role:'resetZoom'},{role:'togglefullscreen'}]}
  ]))
  createWindow()
  app.on('activate',()=>{if(!BrowserWindow.getAllWindows().length)createWindow()})
})
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()})
