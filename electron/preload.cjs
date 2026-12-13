const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('quietDeskElectron', {
  platform: process.platform,
  startGoogleOAuth: (clientId) =>
    ipcRenderer.invoke('quietdesk:google-oauth-pkce', { clientId }),
});
