import path from "node:path";
import {
  app,
  BrowserWindow,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  screen,
} from "electron";

let mainWindow: BrowserWindow | null = null;
let hudWindow: BrowserWindow | null = null;

function resolveAppUrl(hashRoute = ""): string {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    return `${devUrl.replace(/\/$/, "")}/${hashRoute}`;
  }
  const prodHtml = app.isPackaged
    ? path.join(process.resourcesPath, "app", "web-dist", "index.html")
    : path.resolve(__dirname, "../../web/dist/index.html");
  return `file://${prodHtml.replace(/\\/g, "/")}${hashRoute}`;
}

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1420,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: "#080B10",
    title: "FixLens Desktop — Live Multimodal Visual Copilot",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadURL(resolveAppUrl());
  win.on("closed", () => {
    mainWindow = null;
    if (hudWindow && !hudWindow.isDestroyed()) {
      hudWindow.close();
      hudWindow = null;
    }
  });
  return win;
}

