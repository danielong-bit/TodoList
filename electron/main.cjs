const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  screen,
  nativeImage,
  ipcMain,
  shell,
} = require('electron');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const url = require('url');

let mainWindow = null;
let tray = null;

// ============================================================================
// Official Google OAuth 2.0 for Desktop Apps (Windows Electron)
// Loopback IP Flow (http://127.0.0.1:<port>) + PKCE (S256)
// Scope: https://www.googleapis.com/auth/drive.appdata
// ============================================================================
function base64UrlEncode(buffer) {
  return buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function generatePkcePair() {
  const verifier = base64UrlEncode(crypto.randomBytes(32));
  const challenge = base64UrlEncode(
    crypto.createHash('sha256').update(verifier).digest()
  );
  return { verifier, challenge };
}

ipcMain.handle('quietdesk:google-oauth-pkce', async (_event, { clientId }) => {
  const effectiveClientId =
    process.env.GOOGLE_DESKTOP_CLIENT_ID || clientId;
  if (!effectiveClientId) {
    throw new Error('Missing Google Desktop OAuth Client ID');
  }

  const { verifier, challenge } = generatePkcePair();
  const stateToken = base64UrlEncode(crypto.randomBytes(16));
  const scope = 'https://www.googleapis.com/auth/drive.appdata openid email profile';

  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const parsedUrl = url.parse(req.url, true);
        if (parsedUrl.pathname !== '/oauth2callback') {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }

        const { code, state, error } = parsedUrl.query;
        if (error) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h3>Google 授权已取消或失败，请返回 QuietDesk 重试。</h3>');
          server.close();
          reject(new Error(`Google OAuth error: ${error}`));
          return;
        }

        if (!code || state !== stateToken) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h3>无效的 OAuth 回调状态参数。</h3>');
          server.close();
          reject(new Error('Invalid OAuth state or missing authorization code'));
          return;
        }

        const address = server.address();
        const redirectUri = `http://127.0.0.1:${address.port}/oauth2callback`;

        // Exchange authorization code + PKCE code_verifier for tokens
        const tokenParams = new URLSearchParams({
          client_id: effectiveClientId,
          code: String(code),
          code_verifier: verifier,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        });

        if (process.env.GOOGLE_DESKTOP_CLIENT_SECRET) {
          tokenParams.set('client_secret', process.env.GOOGLE_DESKTOP_CLIENT_SECRET);
        }

        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: tokenParams.toString(),
        });

        if (!tokenRes.ok) {
          const errBody = await tokenRes.text();
          throw new Error(`Token exchange failed (${tokenRes.status}): ${errBody}`);
        }

        const tokenData = await tokenRes.json();

        // Fetch user email for UI display
        let userEmail = 'Windows Desktop User';
        try {
          const userInfoRes = await fetch(
            'https://www.googleapis.com/oauth2/v3/userinfo',
            {
              headers: { Authorization: `Bearer ${tokenData.access_token}` },
            }
          );
          if (userInfoRes.ok) {
            const profile = await userInfoRes.json();
            userEmail = profile.email || userEmail;
          }
        } catch {
          // ignore userinfo error
        }

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`
          <!DOCTYPE html>
          <html>
            <head><meta charset="utf-8"><title>QuietDesk — 授权成功</title></head>
            <body style="font-family: system-ui, sans-serif; background: #F2F1EC; color: #2B2B28; display:flex; align-items:center; justify-content:center; height:100vh; margin:0;">
              <div style="background:#fff; padding:28px 36px; border-radius:20px; box-shadow:0 10px_30px rgba(0,0,0,0.08); text-align:center;">
                <h2 style="margin:0 0 8px; font-size:18px;">✓ Google Drive (appDataFolder) 授权已完成</h2>
                <p style="margin:0; font-size:13px; color:#6E6D68;">您可以安全关闭此浏览器标签页并返回 QuietDesk 桌面小部件。</p>
              </div>
            </body>
          </html>
        `);

        server.close();
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }

        resolve({
          accessToken: tokenData.access_token,
          refreshToken: tokenData.refresh_token,
          expiresIn: tokenData.expires_in,
          email: userEmail,
        });
      } catch (err) {
        server.close();
        reject(err);
      }
    });

    // Listen on ephemeral loopback port on 127.0.0.1 as required by Google OAuth Desktop spec
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const redirectUri = `http://127.0.0.1:${address.port}/oauth2callback`;
      const authParams = new URLSearchParams({
        client_id: effectiveClientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state: stateToken,
        access_type: 'offline',
        prompt: 'select_account',
      });

      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${authParams.toString()}`;
      shell.openExternal(authUrl);
    });
  });
});

function createWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth } = primaryDisplay.workAreaSize;

  mainWindow = new BrowserWindow({
    width: 440,
    height: 720,
    x: Math.max(20, screenWidth - 460),
    y: 60,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: true,
    skipTaskbar: false,
    hasShadow: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  // Windows 11 置顶到屏幕上层
  mainWindow.setAlwaysOnTop(true, 'screen-saver');

  // 如果本地有构建好的 dist 则直接以文件形式极速加载，否则连接本地开发服务
  const distPath = path.join(__dirname, '../dist/index.html');
  const devUrl = 'http://127.0.0.1:3000';

  if (require('fs').existsSync(distPath)) {
    mainWindow.loadFile(distPath);
  } else {
    mainWindow.loadURL(devUrl).catch(() => {
      setTimeout(() => {
        mainWindow && mainWindow.loadURL(devUrl);
      }, 1500);
    });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  let icon = null;
  const iconPath = path.join(__dirname, '../public/assets/icon.svg');
  try {
    icon = nativeImage.createFromPath(iconPath);
  } catch (e) {
    icon = nativeImage.createEmpty();
  }

  tray = new Tray(icon);
  tray.setToolTip('QuietDesk Todo — 桌面待办小部件 (Google Drive Sync)');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示 / 隐藏部件',
      click: () => {
        if (!mainWindow) return;
        if (mainWindow.isVisible()) {
          mainWindow.hide();
        } else {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: '跨应用置顶 (Always on Top)',
      type: 'checkbox',
      checked: true,
      click: (menuItem) => {
        if (!mainWindow) return;
        mainWindow.setAlwaysOnTop(menuItem.checked, 'screen-saver');
      },
    },
    { type: 'separator' },
    {
      label: '开机自动启动',
      type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (menuItem) => {
        app.setLoginItemSettings({
          openAtLogin: menuItem.checked,
          path: process.execPath,
        });
      },
    },
    { type: 'separator' },
    {
      label: '退出 QuietDesk Todo',
      click: () => {
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  try {
    createTray();
  } catch (e) {
    console.warn('System Tray setup warning:', e.message);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
