const { uIOhook, UiohookKey } = require('uiohook-napi');
const { screen } = require('electron');

class MacroRecorder {
  constructor() {
    this.events = [];
    this.isRecording = false;
    this.startTime = 0;
    this.maxDuration = 30 * 60 * 1000; // 30分钟
    this.recordingTimer = null;
    this.ignoreWindowBounds = null;
    this.recordingResolution = null;
    
    // 双击检测
    this.lastClickTime = 0;
    this.lastClickButton = null;
    this.lastClickPosition = null;
    this.doubleClickThreshold = 500; // 双击时间阈值(ms)
    this.doubleClickDistanceThreshold = 5; // 双击位置阈值(像素)
    
    // uiohook 键码到按键名称的映射
    this.uiohookKeyMap = {
      // 字母键 A-Z
      30: 'A', 48: 'B', 46: 'C', 32: 'D', 18: 'E',
      33: 'F', 34: 'G', 35: 'H', 23: 'I', 36: 'J',
      37: 'K', 38: 'L', 50: 'M', 49: 'N', 24: 'O',
      25: 'P', 16: 'Q', 19: 'R', 31: 'S', 20: 'T',
      22: 'U', 47: 'V', 17: 'W', 45: 'X', 21: 'Y', 44: 'Z',
      
      // 数字键 0-9 (主键盘)
      11: '0', 2: '1', 3: '2', 4: '3', 5: '4',
      6: '5', 7: '6', 8: '7', 9: '8', 10: '9',
      
      // 小键盘数字
      82: 'Numpad0', 79: 'Numpad1', 80: 'Numpad2', 81: 'Numpad3',
      75: 'Numpad4', 76: 'Numpad5', 77: 'Numpad6',
      71: 'Numpad7', 72: 'Numpad8', 73: 'Numpad9',
      
      // 功能键
      1: 'Escape',
      59: 'F1', 60: 'F2', 61: 'F3', 62: 'F4',
      63: 'F5', 64: 'F6', 65: 'F7', 66: 'F8',
      67: 'F9', 68: 'F10', 87: 'F11', 88: 'F12',
      
      // 控制键
      14: 'Backspace', 15: 'Tab', 28: 'Enter', 57: 'Space',
      42: 'LeftShift', 54: 'RightShift',
      29: 'LeftControl', 3613: 'RightControl',
      56: 'LeftAlt', 3640: 'RightAlt',
      3675: 'LeftMeta', 3676: 'RightMeta',
      58: 'CapsLock',
      
      // 方向键
      57416: 'Up', 57424: 'Down', 57419: 'Left', 57421: 'Right',
      
      // 导航键
      57426: 'Insert', 57427: 'Delete', 57415: 'Home', 57423: 'End',
      57417: 'PageUp', 57425: 'PageDown',
      
      // 符号键
      12: 'Minus', 13: 'Equal', 26: 'LeftBracket', 27: 'RightBracket',
      43: 'Backslash', 39: 'Semicolon', 40: 'Quote',
      41: 'Backquote', 51: 'Comma', 52: 'Period', 53: 'Slash',
      
      // 小键盘符号
      55: 'NumpadMultiply', 74: 'NumpadSubtract',
      78: 'NumpadAdd', 3612: 'NumpadDivide', 3637: 'NumpadEnter',
      83: 'NumpadDecimal'
    };
  }

  // 开始录制
  startRecording(windowBounds) {
    if (this.isRecording) return false;
    
    this.events = [];
    this.isRecording = true;
    this.startTime = Date.now();
    this.ignoreWindowBounds = windowBounds;
    
    // 记录当前屏幕分辨率
    const primaryDisplay = screen.getPrimaryDisplay();
    this.recordingResolution = {
      width: primaryDisplay.size.width,
      height: primaryDisplay.size.height
    };
    
    // 设置最大录制时长保护
    this.recordingTimer = setTimeout(() => {
      this.stopRecording();
    }, this.maxDuration);
    
    this.attachListeners();
    return true;
  }

  // 停止录制
  stopRecording() {
    if (!this.isRecording) return null;
    
    this.isRecording = false;
    this.detachListeners();
    
    if (this.recordingTimer) {
      clearTimeout(this.recordingTimer);
      this.recordingTimer = null;
    }
    
    return {
      events: this.events,
      duration: Date.now() - this.startTime,
      resolution: this.recordingResolution,
      timestamp: new Date().toISOString()
    };
  }

  // 附加全局监听器
  attachListeners() {
    // 鼠标移动
    uIOhook.on('mousemove', (e) => {
      if (!this.isRecording || this.isInIgnoreArea(e.x, e.y)) return;
      this.addEvent('mousemove', { x: e.x, y: e.y });
    });

    // 鼠标点击
    uIOhook.on('mousedown', (e) => {
      if (!this.isRecording || this.isInIgnoreArea(e.x, e.y)) return;
      
      const currentTime = Date.now();
      const buttonName = this.getButtonName(e.button);
      
      // 检测双击
      let isDoubleClick = false;
      if (this.lastClickButton === buttonName && this.lastClickPosition) {
        const timeDiff = currentTime - this.lastClickTime;
        const distance = Math.sqrt(
          Math.pow(e.x - this.lastClickPosition.x, 2) + 
          Math.pow(e.y - this.lastClickPosition.y, 2)
        );
        
        if (timeDiff < this.doubleClickThreshold && distance < this.doubleClickDistanceThreshold) {
          isDoubleClick = true;
        }
      }
      
      // 如果是双击，添加双击事件
      if (isDoubleClick) {
        this.addEvent('doubleclick', { 
          x: e.x, 
          y: e.y, 
          button: buttonName 
        });
        // 重置双击检测状态
        this.lastClickTime = 0;
        this.lastClickButton = null;
        this.lastClickPosition = null;
      } else {
        // 添加普通鼠标按下事件
        this.addEvent('mousedown', { 
          x: e.x, 
          y: e.y, 
          button: buttonName 
        });
        
        // 更新双击检测状态
        this.lastClickTime = currentTime;
        this.lastClickButton = buttonName;
        this.lastClickPosition = { x: e.x, y: e.y };
      }
    });

    uIOhook.on('mouseup', (e) => {
      if (!this.isRecording || this.isInIgnoreArea(e.x, e.y)) return;
      this.addEvent('mouseup', { 
        x: e.x, 
        y: e.y, 
        button: this.getButtonName(e.button) 
      });
    });

    // 鼠标滚轮
    uIOhook.on('wheel', (e) => {
      if (!this.isRecording) return;
      this.addEvent('mousewheel', { 
        x: e.x, 
        y: e.y, 
        rotation: e.rotation,
        direction: e.direction 
      });
    });

    // 键盘按下
    uIOhook.on('keydown', (e) => {
      if (!this.isRecording) return;
      const keyName = this.uiohookKeyMap[e.keycode] || `Unknown_${e.keycode}`;
      this.addEvent('keydown', { 
        keycode: e.keycode,        // 保存原始 uiohook 键码
        keyName: keyName,          // 保存按键名称
        rawcode: e.rawcode,        // 保存原始系统键码
        keychar: keyName.length === 1 ? keyName : '',  // 单字符才显示
        // 【修复】记录修饰键状态 - 解决组合键问题（Ctrl+A等）
        ctrlKey: e.ctrlKey || false,
        shiftKey: e.shiftKey || false,
        altKey: e.altKey || false,
        metaKey: e.metaKey || false
      });
    });

    // 键盘释放
    uIOhook.on('keyup', (e) => {
      if (!this.isRecording) return;
      const keyName = this.uiohookKeyMap[e.keycode] || `Unknown_${e.keycode}`;
      this.addEvent('keyup', { 
        keycode: e.keycode,
        keyName: keyName,
        rawcode: e.rawcode,
        keychar: keyName.length === 1 ? keyName : '',
        // 【修复】记录修饰键状态 - 解决组合键问题（Ctrl+A等）
        ctrlKey: e.ctrlKey || false,
        shiftKey: e.shiftKey || false,
        altKey: e.altKey || false,
        metaKey: e.metaKey || false
      });
    });

    uIOhook.start();
  }

  // 移除监听器
  detachListeners() {
    uIOhook.stop();
  }

  // 添加事件
  addEvent(type, data) {
    const timestamp = Date.now() - this.startTime;
    const delay = this.events.length > 0 
      ? timestamp - this.events[this.events.length - 1].timestamp 
      : 0;
    
    this.events.push({
      id: this.generateId(),
      type,
      data,
      timestamp,
      delay
    });
  }

  // 检查坐标是否在忽略区域内
  isInIgnoreArea(x, y) {
    if (!this.ignoreWindowBounds) return false;
    
    const bounds = this.ignoreWindowBounds;
    return x >= bounds.x && 
           x <= bounds.x + bounds.width && 
           y >= bounds.y && 
           y <= bounds.y + bounds.height;
  }

  // 获取按钮名称
  getButtonName(button) {
    const buttonMap = {
      1: 'left',
      2: 'right',
      3: 'middle'
    };
    return buttonMap[button] || 'unknown';
  }

  // 生成唯一ID
  generateId() {
    return `event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // 获取录制状态
  getStatus() {
    return {
      isRecording: this.isRecording,
      eventCount: this.events.length,
      duration: this.isRecording ? Date.now() - this.startTime : 0
    };
  }
}

module.exports = MacroRecorder;