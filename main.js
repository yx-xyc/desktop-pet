const { app, BrowserWindow, ipcMain, screen, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const ASSETS = path.join(__dirname, 'assets');
const config = JSON.parse(fs.readFileSync(path.join(ASSETS, 'pet.json'), 'utf8'));
const SIZE = config.size || 160;

let win;
let dragTimer = null;
let muted = false;

// 让声音不需要先点一下才能播放
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const MIME = {
  '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.apng': 'image/apng',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4',
};

// 把素材读成 data URL：路径里有中文/空格也没事，图片还能做像素级点击判定
function loadAsset(name) {
  if (!name) return null;
  const file = path.join(ASSETS, name);
  if (!file.startsWith(ASSETS) || !fs.existsSync(file)) return null;
  const mime = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

app.whenReady().then(() => {
  if (process.platform === 'darwin') app.dock?.hide();

  const area = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow({
    width: SIZE,
    height: SIZE,
    x: Math.round(area.x + area.width / 2),
    y: Math.round(area.y + area.height / 2),
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.setAlwaysOnTop(true, 'floating');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadFile('index.html');
});

app.on('window-all-closed', () => app.quit());

// ---- 渲染进程能调用的接口 ----

ipcMain.handle('get-config', () => config);
ipcMain.handle('load-asset', (_e, name) => loadAsset(name));

// 当前所有屏幕拼起来的可活动区域（宠物可以游到副屏）
ipcMain.handle('get-bounds', () => {
  const displays = screen.getAllDisplays().map((d) => d.workArea);
  return { displays, size: SIZE };
});

ipcMain.on('set-pos', (_e, x, y) => {
  if (win && !win.isDestroyed()) win.setPosition(Math.round(x), Math.round(y));
});

ipcMain.handle('get-pos', () => win.getPosition());

ipcMain.on('set-ignore-mouse', (_e, ignore) => {
  win.setIgnoreMouseEvents(ignore, { forward: true });
});

// 拖拽：主进程按光标位置移动窗口，甩得再快也不会脱手
ipcMain.on('drag-start', (_e, offX, offY) => {
  clearInterval(dragTimer);
  dragTimer = setInterval(() => {
    const p = screen.getCursorScreenPoint();
    win.setPosition(p.x - offX, p.y - offY);
  }, 16);
});

ipcMain.on('drag-end', () => {
  clearInterval(dragTimer);
  dragTimer = null;
});

ipcMain.on('context-menu', () => {
  Menu.buildFromTemplate([
    {
      label: muted ? '取消静音' : '静音',
      click: () => {
        muted = !muted;
        win.webContents.send('muted', muted);
      },
    },
    { label: '回到屏幕中间', click: () => win.webContents.send('recenter') },
    { type: 'separator' },
    { label: '退出', click: () => app.quit() },
  ]).popup({ window: win });
});
