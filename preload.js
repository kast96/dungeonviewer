const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('dungeonViewer', {
  readDictionary: () => ipcRenderer.invoke('dungeonviewer:dictionary'),
  translate: lines => ipcRenderer.invoke("dungeonviewer:translate", lines),
  select: mode => ipcRenderer.invoke('dungeonviewer:select', mode),
  read: (id, start, end) => ipcRenderer.invoke('dungeonviewer:read', id, start, end)
})
