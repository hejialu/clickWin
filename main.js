const { app, BrowserWindow, ipcMain, globalShortcut, dialog } = require('electron');
const { mouse, Button } = require('@nut-tree/nut-js');
const path = require('path');
const fs = require('fs').promises;

const MacroRecorder = require('./recorder');
const MacroPlayback = require('./playback');
const MacroEditor = require('./macroEditor');
const MacroManager = require('./macroManager');

let mainWindow;
let clickInterval = null;
let isClicking = false;
let currentHotkey = 'F8';
let recordHotkey = 'F9';
let playbackHotkey = 'F10';
let pauseHotkey = 'F11';

// 录制和回放实例
const recorder = new MacroRecorder();
const playback = new MacroPlayback();
const editor = new MacroEditor();
const macroManager = new MacroManager();

// 连点器统计
let clickCount = 0;
let clickStartTime = 0;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 750,
    height: 580,
    resizable: true,
    // minWidth: 750,
    // minHeight: 580,
    frame: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    },
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: '#ffffff'
  });

  mainWindow.loadFile('index.html');
  // 开启调试
  // mainWindow.webContents.openDevTools();
  // 注册默认热键
  registerHotkey(currentHotkey);
}

function registerHotkey(key) {
  globalShortcut.unregisterAll();
  
  try {
    // 注册连点器热键
    let success1 = globalShortcut.register(currentHotkey, () => {
      mainWindow.webContents.send('clicker-hotkey-triggered');
    });
    
    // 注册录制热键
    let success2 = globalShortcut.register(recordHotkey, () => {
      mainWindow.webContents.send('record-hotkey-triggered');
    });
    
    // 注册回放热键
    let success3 = globalShortcut.register(playbackHotkey, () => {
      mainWindow.webContents.send('playback-hotkey-triggered');
    });
    
    // 注册暂停热键
    let success4 = globalShortcut.register(pauseHotkey, () => {
      mainWindow.webContents.send('pause-hotkey-triggered');
    });
    
    return success1 && success2 && success3 && success4;
  } catch (error) {
    console.error('注册热键失败:', error);
    return false;
  }
}

function checkHotkeyConflict(newKey, type) {
  const keys = [currentHotkey, recordHotkey, playbackHotkey, pauseHotkey];
  const types = ['连点器', '录制', '回放', '暂停'];
  
  for (let i = 0; i < keys.length; i++) {
    if (keys[i] === newKey) {
      if ((type === 'clicker' && i !== 0) || 
          (type === 'record' && i !== 1) || 
          (type === 'playback' && i !== 2)) {
        return { conflict: true, with: types[i] };
      }
    }
  }
  return { conflict: false };
}

function getMouseButton(clickType) {
  switch(clickType) {
    case 'left': return Button.LEFT;
    case 'right': return Button.RIGHT;
    case 'middle': return Button.MIDDLE;
    default: return Button.LEFT;
  }
}

// ============= 连点器功能 =============
ipcMain.on('start-clicking', async (event, config) => {
  if (isClicking) return;
  
  isClicking = true;
  clickCount = 0;
  clickStartTime = Date.now();
  
  const { clickType, interval } = config;
  const button = getMouseButton(clickType);
  
  mouse.config.mouseSpeed = 1000;
  
  // 定时更新统计
  const statsInterval = setInterval(() => {
    if (!isClicking) {
      clearInterval(statsInterval);
      return;
    }
    const duration = (Date.now() - clickStartTime) / 1000;
    const speed = duration > 0 ? (clickCount / duration).toFixed(1) : 0;
    event.reply('clicking-stats', {
      count: clickCount,
      duration: duration.toFixed(1),
      speed: speed
    });
  }, 100);
  
  clickInterval = setInterval(async () => {
    try {
      await mouse.click(button);
      clickCount++;
    } catch (error) {
      console.error('点击失败:', error);
    }
  }, interval);
  
  event.reply('clicking-status', true);
});

ipcMain.on('stop-clicking', (event) => {
  if (clickInterval) {
    clearInterval(clickInterval);
    clickInterval = null;
  }
  isClicking = false;
  
  // 发送最终统计
  const duration = (Date.now() - clickStartTime) / 1000;
  const speed = duration > 0 ? (clickCount / duration).toFixed(1) : 0;
  event.reply('clicking-stats', {
    count: clickCount,
    duration: duration.toFixed(1),
    speed: speed
  });
  
  event.reply('clicking-status', false);
});

// ============= 录制功能 =============
ipcMain.on('start-recording', (event) => {
  const bounds = mainWindow.getBounds();
  const success = recorder.startRecording(bounds);
  event.reply('recording-status', { recording: success });
});

ipcMain.on('stop-recording', (event) => {
  const macroData = recorder.stopRecording();
  if (macroData) {
    const macro = macroManager.addMacro(macroData);
    editor.loadMacro(macroData);
    event.reply('recording-complete', { 
      macro: macro,
      allMacros: macroManager.getAllMacros()
    });
  }
});

ipcMain.on('get-recording-status', (event) => {
  const status = recorder.getStatus();
  event.reply('recording-status', status);
});

// 获取所有宏列表
ipcMain.on('get-all-macros', (event) => {
  event.reply('all-macros', macroManager.getAllMacros());
});

// 选择宏（用于回放）
ipcMain.on('select-macro', (event, macroId) => {
  const macro = macroManager.selectMacro(macroId);
  if (macro) {
    editor.loadMacro(macro.data);
    event.reply('macro-selected', { success: true, macro });
  } else {
    event.reply('macro-selected', { success: false });
  }
});

// 更新宏名称
ipcMain.on('update-macro-name', (event, { macroId, name }) => {
  const success = macroManager.updateMacroName(macroId, name);
  if (success) {
    event.reply('macro-name-updated', { macroId, name });
  }
});

// 删除宏
ipcMain.on('delete-macro', (event, macroId) => {
  const success = macroManager.deleteMacro(macroId);
  if (success) {
    event.reply('macro-deleted', { 
      macroId,
      allMacros: macroManager.getAllMacros()
    });
  }
});

// ============= 回放功能 =============
ipcMain.on('start-playback', async (event, options) => {
  const macro = macroManager.getCurrentMacro();
  if (!macro || !macro.data) {
    event.reply('playback-error', { message: '没有可用的宏数据' });
    return;
  }
  
  event.reply('playback-status', { playing: true, starting: true });
  
  playback.onProgress = (progress) => {
    event.reply('playback-progress', progress);
  };
  
  playback.onComplete = () => {
    event.reply('playback-complete');
    event.reply('playback-status', { playing: false });
  };
  
  playback.onError = (error) => {
    event.reply('playback-error', error);
    event.reply('playback-status', { playing: false });
  };
  
  try {
    const success = await playback.startPlayback(macro.data, options);
    if (!success) {
      event.reply('playback-status', { playing: false });
    }
  } catch (error) {
    console.error('回放错误:', error);
    event.reply('playback-error', { message: error.message });
    event.reply('playback-status', { playing: false });
  }
});

ipcMain.on('pause-playback', (event) => {
  playback.pause();
  event.reply('playback-paused', true);
});

ipcMain.on('resume-playback', (event) => {
  playback.resume();
  event.reply('playback-resumed', true);
});

ipcMain.on('stop-playback', (event) => {
  playback.stop();
  event.reply('playback-stopped', true);
  event.reply('playback-status', { playing: false });
});

// ============= 编辑功能 =============
ipcMain.on('delete-event', (event, eventId) => {
  const macro = macroManager.getCurrentMacro();
  if (!macro) {
    event.reply('event-deleted', { success: false });
    return;
  }
  
  editor.loadMacro(macro.data);
  const success = editor.deleteEvent(eventId);
  
  if (success) {
    macro.data = editor.getMacroData();
    event.reply('event-deleted', { success, macroData: macro.data });
  }
});

ipcMain.on('update-event-delay', (event, { eventId, delay }) => {
  const macro = macroManager.getCurrentMacro();
  if (!macro) {
    event.reply('event-updated', { success: false });
    return;
  }
  
  editor.loadMacro(macro.data);
  const success = editor.updateDelay(eventId, delay);
  
  if (success) {
    macro.data = editor.getMacroData();
    event.reply('event-updated', { success, macroData: macro.data });
  }
});

ipcMain.on('update-event-coords', (event, { eventId, x, y }) => {
  const macro = macroManager.getCurrentMacro();
  if (!macro) {
    event.reply('event-updated', { success: false });
    return;
  }
  
  editor.loadMacro(macro.data);
  const success = editor.updateCoordinates(eventId, x, y);
  
  if (success) {
    macro.data = editor.getMacroData();
    event.reply('event-updated', { success, macroData: macro.data });
  }
});

ipcMain.on('optimize-macro', (event) => {
  const macro = macroManager.getCurrentMacro();
  if (!macro) return;
  
  editor.loadMacro(macro.data);
  editor.optimizeMouseMoves(10);
  macro.data = editor.getMacroData();
  event.reply('macro-optimized', macro.data);
});

ipcMain.on('scale-delays', (event, factor) => {
  const macro = macroManager.getCurrentMacro();
  if (!macro) return;
  
  editor.loadMacro(macro.data);
  editor.scaleDelays(factor);
  macro.data = editor.getMacroData();
  event.reply('delays-scaled', macro.data);
});

ipcMain.on('get-macro-stats', (event) => {
  const stats = editor.getStatistics();
  event.reply('macro-stats', stats);
});

// ============= 导入导出 =============
// 清理文件名中的特殊字符
function sanitizeFileName(name) {
  // 移除Windows和大多数文件系统不允许的字符
  return name.replace(/[<>:"/\\|?*]/g, '-').replace(/\s+/g, '_');
}

ipcMain.on('export-macro', async (event) => {
  const exportData = macroManager.exportCurrentMacro();
  if (!exportData) {
    event.reply('export-complete', { success: false, message: '没有可导出的宏' });
    return;
  }
  
  // 清理文件名
  const safeFileName = sanitizeFileName(exportData.name);
  
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '导出宏',
    defaultPath: `${safeFileName}.json`,
    filters: [{ name: 'JSON Files', extensions: ['json'] }]
  });
  
  if (!result.canceled && result.filePath) {
    try {
      await fs.writeFile(result.filePath, JSON.stringify(exportData, null, 2), 'utf8');
      event.reply('export-complete', { success: true, path: result.filePath });
    } catch (error) {
      event.reply('export-complete', { success: false, message: error.message });
    }
  }
});

ipcMain.on('import-macro', async (event) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '导入宏',
    filters: [{ name: 'JSON Files', extensions: ['json'] }],
    properties: ['openFile', 'multiSelections']
  });
  
  if (!result.canceled && result.filePaths.length > 0) {
    let successCount = 0;
    
    for (const filePath of result.filePaths) {
      try {
        const data = await fs.readFile(filePath, 'utf8');
        const importData = JSON.parse(data);
        
        // 兼容旧格式和新格式
        const macroData = importData.data || importData;
        const name = importData.name || path.basename(filePath, '.json');
        
        macroManager.importMacro(macroData, name);
        successCount++;
      } catch (error) {
        console.error('导入失败:', filePath, error);
      }
    }
    
    if (successCount > 0) {
      event.reply('import-complete', { 
        success: true, 
        count: successCount,
        allMacros: macroManager.getAllMacros()
      });
    } else {
      event.reply('import-complete', { success: false });
    }
  }
});

// ============= 窗口控制 =============
ipcMain.on('update-hotkey', (event, newKey) => {
  currentHotkey = newKey;
  const success = registerHotkey(newKey);
  event.reply('hotkey-update-result', { success, key: newKey });
});

ipcMain.on('update-record-hotkey', (event, newKey) => {
  recordHotkey = newKey;
  const success = registerHotkey(currentHotkey);
  event.reply('record-hotkey-update-result', { success, key: newKey });
});

ipcMain.on('update-playback-hotkey', (event, newKey) => {
  playbackHotkey = newKey;
  const success = registerHotkey(currentHotkey);
  event.reply('playback-hotkey-update-result', { success, key: newKey });
});

ipcMain.on('update-pause-hotkey', (event, newKey) => {
  pauseHotkey = newKey;
  const success = registerHotkey(currentHotkey);
  event.reply('pause-hotkey-update-result', { success, key: newKey });
});

ipcMain.on('window-minimize', () => {
  mainWindow.minimize();
});

ipcMain.on('window-close', () => {
  mainWindow.close();
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (clickInterval) clearInterval(clickInterval);
  recorder.stopRecording();
  playback.stop();
  globalShortcut.unregisterAll();
  
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on('will-quit', () => {
  if (clickInterval) clearInterval(clickInterval);
  globalShortcut.unregisterAll();
});