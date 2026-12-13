# QuietDesk Todo — Windows 11 桌面版使用指南

项目已经针对 Windows 11 进行了全新适配与智能诊断，提供了两种启动方式：

---

## 方式 1：用 Edge 打开已启动的本地应用

先按 [README](README.md) 启动本地服务器，再双击 **`start-edge-app.bat`** 打开待办窗口。

---

## 方式 2：双击 `start-windows.bat`（智能桌面版启动器）

- 会自动检测您的系统环境：
  - **若检测到电脑已安装 Node.js**：会自动安装依赖并启动真正的 **Electron 桌面半透明悬浮窗**（支持跨应用置顶、Windows 右下角系统托盘菜单与开机自启）。
  - **若检测到电脑尚未安装 Node.js**：请先安装 Node.js，否则无法启动本地应用。

---

## 常见问题排查

1. **双击 .bat 窗口一闪而过？**
   - 之前版本如果因为缺少 Node.js 会自动退出，现已全部更新并加入状态检测和 `pause`，窗口会完整展示错误提示信息。
2. **想使用原生系统托盘与跨应用置顶？**
   - 前往 [Node.js 官方网站 (nodejs.org)](https://nodejs.org/) 下载安装 LTS 版本，安装完成后重新双击 `start-windows.bat` 即可启动完整 Electron 桌面悬浮窗。
