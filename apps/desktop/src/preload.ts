import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("fixlensDesktop", {
  isElectron: true,
  platform: process.platform,
  listCaptureSources: () => ipcRenderer.invoke("fixlens:list-sources"),
  toggleHudOverlay: (enabled: boolean) =>
    ipcRenderer.invoke("fixlens:toggle-hud", enabled),
  pushHudState: (payload: unknown) => {
    ipcRenderer.send("fixlens:hud-state", payload);
  },
  onHudStateUpdate: (callback: (payload: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, data: unknown) => {
      callback(data);
    };
    ipcRenderer.on("fixlens:hud-state-update", listener);
    return () => {
      ipcRenderer.removeListener("fixlens:hud-state-update", listener);
    };
  },
});
