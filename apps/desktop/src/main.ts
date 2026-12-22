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

function ensureHudWindow(): BrowserWindow {
  if (hudWindow && !hudWindow.isDestroyed()) {
    return hudWindow;
  }

  const { bounds } = screen.getPrimaryDisplay();
  const hud = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Always float above other desktop apps while passing clicks cleanly through to them
  hud.setAlwaysOnTop(true, "screen-saver");
  hud.setIgnoreMouseEvents(true, { forward: true });
  hud.loadURL(resolveAppUrl("#/hud-overlay"));
  hud.on("closed", () => {
    hudWindow = null;
  });

  hudWindow = hud;
  return hud;
}

function toggleHudOverlay(forceState?: boolean): boolean {
  const currentlyVisible = Boolean(hudWindow && !hudWindow.isDestroyed() && hudWindow.isVisible());
  const next = forceState ?? !currentlyVisible;

  if (next) {
    const hud = ensureHudWindow();
    hud.showInactive();
    return true;
  }
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.hide();
  }
  return false;
}

app.whenReady().then(() => {
  mainWindow = createMainWindow();

  ipcMain.handle("fixlens:list-sources", async () => {
    const sources = await desktopCapturer.getSources({
      types: ["screen", "window"],
      thumbnailSize: { width: 320, height: 180 },
    });
    return sources.map((src) => ({
      id: src.id,
      name: src.name,
      thumbnailDataUrl: src.thumbnail.toDataURL(),
    }));
  });

  ipcMain.handle("fixlens:toggle-hud", (_event, enabled: boolean) => {
    return toggleHudOverlay(enabled);
  });

  ipcMain.on("fixlens:hud-state", (_event, payload) => {
    if (hudWindow && !hudWindow.isDestroyed()) {
      hudWindow.webContents.send("fixlens:hud-state-update", payload);
    }
  });

  // Emergency & quick HUD toggle shortcut
  globalShortcut.register("CommandOrControl+Shift+H", () => {
    toggleHudOverlay();
  });

  app.on("activate", () => {
    if (!mainWindow || BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow();
    }
  });
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
