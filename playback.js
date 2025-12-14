const { mouse, keyboard, Button, Key, screen } = require('@nut-tree/nut-js');

class MacroPlayback {
  constructor() {
    this.isPlaying = false;
    this.isPaused = false;
    this.currentIndex = 0;
    this.loopCount = 1;
    this.currentLoop = 0;
    this.playbackTimer = null;
    this.events = [];
    this.onProgress = null;
    this.onComplete = null;
    this.onError = null;
    this.recordingResolution = null;
    this.currentResolution = null;
    
    // 【修复】添加修饰键状态跟踪 - 支持组合键（Ctrl+A等）
    this.pressedModifiers = {
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      metaKey: false
    };
    
    // 按键名称到 nut-js Key 的映射
    this.keyNameToNutKey = {
      // 字母键 A-Z
      'A': Key.A, 'B': Key.B, 'C': Key.C, 'D': Key.D, 'E': Key.E,
      'F': Key.F, 'G': Key.G, 'H': Key.H, 'I': Key.I, 'J': Key.J,
      'K': Key.K, 'L': Key.L, 'M': Key.M, 'N': Key.N, 'O': Key.O,
      'P': Key.P, 'Q': Key.Q, 'R': Key.R, 'S': Key.S, 'T': Key.T,
      'U': Key.U, 'V': Key.V, 'W': Key.W, 'X': Key.X, 'Y': Key.Y, 'Z': Key.Z,
      
      // 数字键 0-9
      '0': Key.Num0, '1': Key.Num1, '2': Key.Num2, '3': Key.Num3, '4': Key.Num4,
      '5': Key.Num5, '6': Key.Num6, '7': Key.Num7, '8': Key.Num8, '9': Key.Num9,
      
      // 小键盘数字
      'Numpad0': Key.NumPad0, 'Numpad1': Key.NumPad1, 'Numpad2': Key.NumPad2,
      'Numpad3': Key.NumPad3, 'Numpad4': Key.NumPad4, 'Numpad5': Key.NumPad5,
      'Numpad6': Key.NumPad6, 'Numpad7': Key.NumPad7, 'Numpad8': Key.NumPad8,
      'Numpad9': Key.NumPad9,
      
      // 功能键
      'Escape': Key.Escape,
      'F1': Key.F1, 'F2': Key.F2, 'F3': Key.F3, 'F4': Key.F4,
      'F5': Key.F5, 'F6': Key.F6, 'F7': Key.F7, 'F8': Key.F8,
      'F9': Key.F9, 'F10': Key.F10, 'F11': Key.F11, 'F12': Key.F12,
      
      // 控制键
      'Backspace': Key.Backspace,
      'Tab': Key.Tab,
      'Enter': Key.Enter,
      'Space': Key.Space,
      'LeftShift': Key.LeftShift,
      'RightShift': Key.RightShift,
      'LeftControl': Key.LeftControl,
      'RightControl': Key.RightControl,
      'LeftAlt': Key.LeftAlt,
      'RightAlt': Key.RightAlt,
      'LeftMeta': Key.LeftSuper,
      'RightMeta': Key.RightSuper,
      'CapsLock': Key.CapsLock,
      
      // 方向键
      'Up': Key.Up,
      'Down': Key.Down,
      'Left': Key.Left,
      'Right': Key.Right,
      
      // 导航键
      'Insert': Key.Insert,
      'Delete': Key.Delete,
      'Home': Key.Home,
      'End': Key.End,
      'PageUp': Key.PageUp,
      'PageDown': Key.PageDown,
      
      // 符号键
      'Minus': Key.Minus,
      'Equal': Key.Equal,
      'LeftBracket': Key.LeftBracket,
      'RightBracket': Key.RightBracket,
      'Backslash': Key.Backslash,
      'Semicolon': Key.Semicolon,
      'Quote': Key.Quote,
      'Backquote': Key.Grave,
      'Comma': Key.Comma,
      'Period': Key.Period,
      'Slash': Key.Slash,
      
      // 小键盘符号
      'NumpadMultiply': Key.NumPadMultiply,
      'NumpadSubtract': Key.NumPadSubtract,
      'NumpadAdd': Key.NumPadAdd,
      'NumpadDivide': Key.NumPadDivide,
      'NumpadEnter': Key.NumPadEnter,
      'NumpadDecimal': Key.NumPadDecimal
    };
  }

  // 开始回放
  async startPlayback(macroData, options = {}) {
    if (this.isPlaying) return false;
    
    this.events = macroData.events || [];
    this.recordingResolution = macroData.resolution;
    this.loopCount = options.loopCount || 1;
    this.currentLoop = 0;
    this.currentIndex = 0;
    this.isPlaying = true;
    this.isPaused = false;
    
    // 【修复】重置修饰键状态
    this.pressedModifiers = {
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      metaKey: false
    };
    
    // 获取当前屏幕分辨率
    try {
      const screenSize = await screen.width();
      const screenHeight = await screen.height();
      this.currentResolution = {
        width: screenSize,
        height: screenHeight
      };
    } catch (error) {
      console.log('无法获取屏幕分辨率，使用录制时的分辨率');
      this.currentResolution = this.recordingResolution;
    }
    
    try {
      await this.playLoop();
      return true;
    } catch (error) {
      this.handleError('回放启动失败', error);
      return false;
    }
  }

  // 循环播放
  async playLoop() {
    while (this.currentLoop < this.loopCount && this.isPlaying) {
      try {
        await this.playEvents();
        this.currentLoop++;
        this.currentIndex = 0;
        
        if (this.currentLoop < this.loopCount) {
          await this.sleep(500); // 循环间隔
        }
      } catch (error) {
        this.handleError('回放循环失败', error);
        break;
      }
    }
    
    this.complete();
  }

  // 播放事件序列
  async playEvents() {
    for (let i = this.currentIndex; i < this.events.length && this.isPlaying; i++) {
      // 暂停处理
      while (this.isPaused && this.isPlaying) {
        await this.sleep(100);
      }
      
      if (!this.isPlaying) break;
      
      const event = this.events[i];
      this.currentIndex = i;
      
      try {
        // 等待延迟
        if (event.delay > 0) {
          await this.sleep(event.delay);
        }
        
        // 执行事件
        await this.executeEvent(event);
        
        // 进度回调
        if (this.onProgress) {
          this.onProgress({
            current: i + 1,
            total: this.events.length,
            loop: this.currentLoop + 1,
            totalLoops: this.loopCount,
            event: event
          });
        }
      } catch (error) {
        this.handleError(`执行事件失败 (索引: ${i})`, error);
        
        // 根据配置决定是否继续
        if (!this.shouldContinueOnError()) {
          throw error;
        }
      }
    }
  }

  // 执行单个事件
  async executeEvent(event) {
    const { type, data } = event;
    
    try {
      switch (type) {
        case 'mousemove':
          await this.executeMouseMove(data);
          break;
        case 'mousedown':
          await this.executeMouseDown(data);
          break;
        case 'mouseup':
          await this.executeMouseUp(data);
          break;
        case 'doubleclick':
          await this.executeDoubleClick(data);
          break;
        case 'mousewheel':
          await this.executeMouseWheel(data);
          break;
        case 'keydown':
          await this.executeKeyDown(data);
          break;
        case 'keyup':
          await this.executeKeyUp(data);
          break;
        default:
          console.log('未知事件类型:', type);
      }
    } catch (error) {
      console.error(`事件执行失败: ${type}`, error);
      // 继续执行，不抛出错误
    }
  }

  // 执行鼠标移动
  async executeMouseMove(data) {
    try {
      const { x, y } = this.scaleCoordinates(data.x, data.y);
      await mouse.setPosition({ x, y });
    } catch (error) {
      console.error('鼠标移动失败:', error);
    }
  }

  // 执行鼠标按下
  async executeMouseDown(data) {
    try {
      const { x, y } = this.scaleCoordinates(data.x, data.y);
      await mouse.setPosition({ x, y });
      const button = this.getButton(data.button);
      await mouse.pressButton(button);
    } catch (error) {
      console.error('鼠标按下失败:', error);
    }
  }

  // 执行鼠标释放
  async executeMouseUp(data) {
    try {
      const button = this.getButton(data.button);
      await mouse.releaseButton(button);
    } catch (error) {
      console.error('鼠标释放失败:', error);
    }
  }

  // 执行双击
  async executeDoubleClick(data) {
    try {
      const { x, y } = this.scaleCoordinates(data.x, data.y);
      await mouse.setPosition({ x, y });
      const button = this.getButton(data.button);
      
      // 执行双击：快速点击两次
      await mouse.click(button);
      await this.sleep(50); // 两次点击之间的短暂延迟
      await mouse.click(button);
    } catch (error) {
      console.error('双击失败:', error);
    }
  }

  // 执行鼠标滚轮
  async executeMouseWheel(data) {
    try {
      const amount = data.rotation || data.direction;
      if (amount > 0) {
        await mouse.scrollDown(Math.abs(amount));
      } else {
        await mouse.scrollUp(Math.abs(amount));
      }
    } catch (error) {
      console.error('鼠标滚轮失败:', error);
    }
  }

  // 执行键盘按下 - 【修复】支持组合键（Ctrl+A等）
  async executeKeyDown(data) {
    try {
      // 【修复】处理修饰键：如果当前按键是修饰键，标记为已按下
      if (data.keyName === 'LeftControl' || data.keyName === 'RightControl') {
        this.pressedModifiers.ctrlKey = true;
      }
      if (data.keyName === 'LeftShift' || data.keyName === 'RightShift') {
        this.pressedModifiers.shiftKey = true;
      }
      if (data.keyName === 'LeftAlt' || data.keyName === 'RightAlt') {
        this.pressedModifiers.altKey = true;
      }
      if (data.keyName === 'LeftMeta' || data.keyName === 'RightMeta') {
        this.pressedModifiers.metaKey = true;
      }
      
      const key = this.getKey(data);
      if (key) {
        // 【修复】如果有修饰键被按下且当前不是修饰键本身，需要处理组合键
        const hasActiveModifiers = data.ctrlKey || data.shiftKey || data.altKey || data.metaKey;
        
        if (hasActiveModifiers && !this.isModifierKey(data.keyName)) {
          // 按住所有活跃的修饰键，然后按下主键
          const modifierKeys = [];
          if (data.ctrlKey) modifierKeys.push(Key.LeftControl);
          if (data.shiftKey) modifierKeys.push(Key.LeftShift);
          if (data.altKey) modifierKeys.push(Key.LeftAlt);
          if (data.metaKey) modifierKeys.push(Key.LeftSuper);
          
          // 使用 keyboard.hotkey() 或手动按下修饰键
          for (const modKey of modifierKeys) {
            await keyboard.pressKey(modKey);
          }
        }
        
        await keyboard.pressKey(key);
      } else {
        console.warn('无法识别的按键:', data.keyName || data.keycode);
      }
    } catch (error) {
      console.error('键盘按下失败:', error);
    }
  }

  // 执行键盘释放 - 【修复】支持组合键（Ctrl+A等）
  async executeKeyUp(data) {
    try {
      // 【修复】处理修饰键：如果当前按键是修饰键，标记为已释放
      if (data.keyName === 'LeftControl' || data.keyName === 'RightControl') {
        this.pressedModifiers.ctrlKey = false;
      }
      if (data.keyName === 'LeftShift' || data.keyName === 'RightShift') {
        this.pressedModifiers.shiftKey = false;
      }
      if (data.keyName === 'LeftAlt' || data.keyName === 'RightAlt') {
        this.pressedModifiers.altKey = false;
      }
      if (data.keyName === 'LeftMeta' || data.keyName === 'RightMeta') {
        this.pressedModifiers.metaKey = false;
      }
      
      const key = this.getKey(data);
      if (key) {
        await keyboard.releaseKey(key);
        
        // 【修复】如果当前是修饰键，释放其他按下的修饰键
        if (this.isModifierKey(data.keyName)) {
          if (this.pressedModifiers.ctrlKey) {
            try {
              await keyboard.releaseKey(Key.LeftControl);
            } catch (e) {}
          }
          if (this.pressedModifiers.shiftKey) {
            try {
              await keyboard.releaseKey(Key.LeftShift);
            } catch (e) {}
          }
          if (this.pressedModifiers.altKey) {
            try {
              await keyboard.releaseKey(Key.LeftAlt);
            } catch (e) {}
          }
          if (this.pressedModifiers.metaKey) {
            try {
              await keyboard.releaseKey(Key.LeftSuper);
            } catch (e) {}
          }
        }
      }
    } catch (error) {
      console.error('键盘释放失败:', error);
    }
  }

  // 坐标缩放（适配不同分辨率）
  scaleCoordinates(x, y) {
    if (!this.recordingResolution || !this.currentResolution) {
      return { x, y };
    }
    
    const scaleX = this.currentResolution.width / this.recordingResolution.width;
    const scaleY = this.currentResolution.height / this.recordingResolution.height;
    
    return {
      x: Math.round(x * scaleX),
      y: Math.round(y * scaleY)
    };
  }

  // 获取鼠标按钮
  getButton(buttonName) {
    const buttonMap = {
      'left': Button.LEFT,
      'right': Button.RIGHT,
      'middle': Button.MIDDLE
    };
    return buttonMap[buttonName] || Button.LEFT;
  }

  // 获取键盘按键 - 优先使用 keyName，兼容旧数据使用 keycode
  getKey(data) {
    // 优先使用 keyName（新版本录制的数据）
    if (data.keyName) {
      const key = this.keyNameToNutKey[data.keyName];
      if (key) return key;
    }
    
    // 兼容旧版本：使用 uiohook keycode 映射
    if (data.keycode) {
      const keyName = this.uiohookKeycodeToName(data.keycode);
      if (keyName) {
        return this.keyNameToNutKey[keyName];
      }
    }
    
    return null;
  }
  
  // uiohook keycode 到按键名称的映射（用于兼容旧数据）
  uiohookKeycodeToName(keycode) {
    const uiohookMap = {
      // 字母键 A-Z
      30: 'A', 48: 'B', 46: 'C', 32: 'D', 18: 'E',
      33: 'F', 34: 'G', 35: 'H', 23: 'I', 36: 'J',
      37: 'K', 38: 'L', 50: 'M', 49: 'N', 24: 'O',
      25: 'P', 16: 'Q', 19: 'R', 31: 'S', 20: 'T',
      22: 'U', 47: 'V', 17: 'W', 45: 'X', 21: 'Y', 44: 'Z',
      
      // 数字键 0-9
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
    return uiohookMap[keycode];
  }

  // 暂停回放
  pause() {
    this.isPaused = true;
  }

  // 恢复回放
  resume() {
    this.isPaused = false;
  }

  // 停止回放
  stop() {
    this.isPlaying = false;
    this.isPaused = false;
    if (this.playbackTimer) {
      clearTimeout(this.playbackTimer);
      this.playbackTimer = null;
    }
  }

  // 完成回调
  complete() {
    this.isPlaying = false;
    this.isPaused = false;
    if (this.onComplete) {
      this.onComplete();
    }
  }

  // 错误处理
  handleError(message, error) {
    console.error(message, error);
    if (this.onError) {
      this.onError({ message, error });
    }
  }

  // 是否在错误时继续
  shouldContinueOnError() {
    return true; // 可配置
  }

  // 工具函数：延迟
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // 【修复】检查是否是修饰键
  isModifierKey(keyName) {
    return keyName === 'LeftControl' || keyName === 'RightControl' ||
           keyName === 'LeftShift' || keyName === 'RightShift' ||
           keyName === 'LeftAlt' || keyName === 'RightAlt' ||
           keyName === 'LeftMeta' || keyName === 'RightMeta';
  }

  // 获取状态
  getStatus() {
    return {
      isPlaying: this.isPlaying,
      isPaused: this.isPaused,
      currentIndex: this.currentIndex,
      totalEvents: this.events.length,
      currentLoop: this.currentLoop,
      totalLoops: this.loopCount
    };
  }
}

module.exports = MacroPlayback;