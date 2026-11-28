import { contextBridge, ipcRenderer, webUtils, webFrame } from 'electron';

contextBridge.exposeInMainWorld('interfaceSettings', {
  setScale: (scale: number) => {
    if ([80, 90, 100, 110, 120].includes(scale)) webFrame.setZoomFactor(scale / 100);
  },
});

contextBridge.exposeInMainWorld('songMetadata', {
  reveal: (path: string) => ipcRenderer.invoke('reveal-song', path),
  read: (file: File) => ipcRenderer.invoke('song-metadata', webUtils.getPathForFile(file)),
});

