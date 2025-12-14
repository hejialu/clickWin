const { ipcRenderer } = require('electron');

// 自定义标题栏按钮事件
document.getElementById('minimizeBtn').addEventListener('click', () => {
  ipcRenderer.send('window-minimize');
});

document.getElementById('closeBtn').addEventListener('click', () => {
  ipcRenderer.send('window-close');
});

// 页面切换
document.querySelectorAll('.menu-item').forEach(item => {
  item.addEventListener('click', function() {
    // 更新菜单激活状态
    document.querySelectorAll('.menu-item').forEach(m => m.classList.remove('active'));
    this.classList.add('active');
    
    // 切换页面内容
    const page = this.dataset.page;
    document.querySelectorAll('.page-content').forEach(p => p.classList.remove('active'));
    document.getElementById(page + 'Page').classList.add('active');
  });
});

layui.use(['form', 'layer'], function() {
  const form = layui.form;
  const layer = layui.layer;
  
  // ============= 连点器功能 =============
  let isRunning = false;
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  const statusBar = document.getElementById('statusBar');
  const hotkeyInput = document.getElementById('hotkeyInput');
  const customIntervalInput = document.getElementById('customIntervalInput');
  const clickerStats = document.getElementById('clickerStats');
  const clickCount = document.getElementById('clickCount');
  const clickDuration = document.getElementById('clickDuration');
  const clickSpeed = document.getElementById('clickSpeed');
  
  function getConfig() {
    const formData = form.val('configForm');
    let interval = 1000;
    
    if (formData.interval === 'custom') {
      // 自定义输入是秒，转换为毫秒
      const seconds = parseFloat(formData.customInterval) || 1;
      interval = Math.round(seconds * 1000);
    } else {
      // 下拉选择直接是毫秒
      interval = parseInt(formData.interval) || 1000;
    }
    
    return {
      clickType: formData.clickType || 'left',
      interval: interval
    };
  }
  
  function startClicking() {
    const config = getConfig();
    if (config.interval < 10) {
      layer.msg('间隔时间不能小于0.01秒', { icon: 2 });
      return;
    }
    ipcRenderer.send('start-clicking', config);
  }
  
  function stopClicking() {
    ipcRenderer.send('stop-clicking');
  }
  
  function updateUIStatus(running) {
    isRunning = running;
    startBtn.disabled = running;
    stopBtn.disabled = !running;
    
    if (running) {
      statusBar.className = 'status-bar status-running';
      statusBar.textContent = '状态：运行中...';
      clickerStats.style.display = 'grid';
    } else {
      statusBar.className = 'status-bar status-stopped';
      statusBar.textContent = '状态：已停止';
    }
  }
  
  startBtn.addEventListener('click', startClicking);
  stopBtn.addEventListener('click', stopClicking);
  
  form.on('select(intervalSelect)', function(data) {
    if (data.value === 'custom') {
      customIntervalInput.classList.add('show');
      customIntervalInput.focus();
    } else {
      customIntervalInput.classList.remove('show');
    }
  });
  
  hotkeyInput.addEventListener('click', function() {
    this.value = '';
    this.placeholder = '请按下按键...';
    layer.msg('请按下你想设置的热键', { time: 2000 });
  });
  
  hotkeyInput.addEventListener('keydown', function(e) {
    e.preventDefault();
    let key = '';
    
    if (e.key.startsWith('F') && e.key.length <= 3) {
      key = e.key;
    } else {
      const modifiers = [];
      if (e.ctrlKey) modifiers.push('Ctrl');
      if (e.altKey) modifiers.push('Alt');
      if (e.shiftKey) modifiers.push('Shift');
      
      if (e.key.length === 1) {
        modifiers.push(e.key.toUpperCase());
      } else if (['Space', 'Enter', 'Tab'].includes(e.key)) {
        modifiers.push(e.key);
      }
      
      key = modifiers.join('+');
    }
    
    if (key) {
      this.value = key;
      this.placeholder = '点击后按下按键';
      ipcRenderer.send('update-hotkey', key);
    }
  });
  
  ipcRenderer.on('clicking-status', (event, status) => {
    updateUIStatus(status);
  });
  
  ipcRenderer.on('clicking-stats', (event, stats) => {
    clickCount.textContent = stats.count;
    clickDuration.textContent = stats.duration + 's';
    clickSpeed.textContent = stats.speed;
  });
  
  ipcRenderer.on('clicker-hotkey-triggered', () => {
    if (isRunning) {
      stopClicking();
    } else {
      startClicking();
    }
  });
  
  ipcRenderer.on('hotkey-update-result', (event, result) => {
    if (result.success) {
      layer.msg('热键设置成功: ' + result.key, { icon: 1 });
      startBtn.innerHTML = `<i class="layui-icon layui-icon-play"></i> 启动 (${result.key})`;
      stopBtn.innerHTML = `<i class="layui-icon layui-icon-pause"></i> 停止 (${result.key})`;
    } else {
      layer.msg(result.error || '热键设置失败，请尝试其他按键', { icon: 2 });
      hotkeyInput.value = 'F8';
    }
  });
  
  // ============= 录制功能 =============
  let isRecording = false;
  let isPlaying = false;
  let selectedMacroId = null; // 勾选的宏
  let expandedMacroId = null; // 展开的宏
  let allMacros = [];
  
  const recordBtn = document.getElementById('recordBtn');
  const stopRecordBtn = document.getElementById('stopRecordBtn');
  const recorderStatusBar = document.getElementById('recorderStatusBar');
  const playbackControls = document.getElementById('playbackControls');
  const eventList = document.getElementById('eventList');
  const macroListContainer = document.getElementById('macroListContainer');
  const macroList = document.getElementById('macroList');
  
  const recordHotkeyInput = document.getElementById('recordHotkeyInput');
  const playbackHotkeyInput = document.getElementById('playbackHotkeyInput');
  const pauseHotkeyInput = document.getElementById('pauseHotkeyInput');
  const loopCountInput = document.getElementById('loopCountInput');
  
  const playBtn = document.getElementById('playBtn');
  const pausePlayBtn = document.getElementById('pausePlayBtn');
  const optimizeBtn = document.getElementById('optimizeBtn');
  const exportBtn = document.getElementById('exportBtn');
  const importBtn = document.getElementById('importBtn');
  
  const progressInfo = document.getElementById('progressInfo');
  const progressText = document.getElementById('progressText');
  const loopText = document.getElementById('loopText');
  
  // 每次显示的事件数量
  const EVENTS_PER_PAGE = 50;
  let displayedEventsCount = {}; // 记录每个宏已显示的事件数量
  
  // 事件类型中文映射
  const eventTypeMap = {
    'mousemove': '鼠标移动',
    'mousedown': '鼠标按下',
    'mouseup': '鼠标释放',
    'doubleclick': '双击',
    'mousewheel': '鼠标滚轮',
    'keydown': '键盘按下',
    'keyup': '键盘释放'
  };
  
  // 开始录制
  recordBtn.addEventListener('click', () => {
    layer.confirm('开始录制后，所有的鼠标和键盘操作都会被记录（本窗口除外）。<br>最大录制时长30分钟。<br><br>确定开始录制吗？', {
      icon: 3,
      title: '开始录制',
      btn: ['开始录制', '取消']
    }, function(index) {
      ipcRenderer.send('start-recording');
      layer.close(index);
    });
  });
  
  // 停止录制
  stopRecordBtn.addEventListener('click', () => {
    ipcRenderer.send('stop-recording');
  });
  
  // 回放
  playBtn.addEventListener('click', () => {
    const loopCount = parseInt(loopCountInput.value) || 1;
    if (loopCount < 1 || loopCount > 100) {
      layer.msg('循环次数必须在1-100之间', { icon: 2 });
      return;
    }
    
    if (!selectedMacroId) {
      layer.msg('请先勾选一个录制记录', { icon: 2 });
      return;
    }
    
    ipcRenderer.send('start-playback', { loopCount });
  });
  
  // 暂停回放
  pausePlayBtn.addEventListener('click', () => {
    if (pausePlayBtn.textContent.includes('暂停')) {
      ipcRenderer.send('pause-playback');
    } else {
      ipcRenderer.send('resume-playback');
    }
  });
  
  // 优化宏
  optimizeBtn.addEventListener('click', () => {
    layer.confirm('将移除冗余的鼠标移动事件，这可能会使宏更流畅。<br><br>确定要优化吗？', {
      icon: 3,
      title: '优化宏'
    }, function(index) {
      ipcRenderer.send('optimize-macro');
      layer.close(index);
      layer.msg('优化完成', { icon: 1 });
    });
  });
  
  // 导出
  exportBtn.addEventListener('click', () => {
    ipcRenderer.send('export-macro');
  });
  
  // 导入
  importBtn.addEventListener('click', () => {
    ipcRenderer.send('import-macro');
  });
  
  // 渲染宏列表
  function renderMacroList(macros) {
    console.log('渲染宏列表:', macros.length);
    
    if (!macros || macros.length === 0) {
      macroList.innerHTML = '<div class="empty-macro-list">暂无录制记录<br>点击"开始录制"或"导入"来创建</div>';
      macroListContainer.style.display = 'block';
      return;
    }
    
    macroListContainer.style.display = 'block';
    
    let html = '';
    macros.forEach((macro, index) => {
      const isSelected = macro.id === selectedMacroId;
      const selectedClass = isSelected ? 'selected' : '';
      const stats = getMacroStats(macro);
      const isExpanded = macro.id === expandedMacroId;
      
      html += `
        <div class="macro-list-item ${selectedClass}" data-id="${macro.id}">
          <input type="checkbox" class="macro-checkbox" data-id="${macro.id}" ${isSelected ? 'checked' : ''}>
          <div class="macro-info" data-id="${macro.id}">
            <div class="macro-name">
              <span class="macro-name-text">${macro.name}</span>
            </div>
            <div class="macro-time">${stats}</div>
          </div>
          <div class="macro-actions">
            <button class="layui-btn layui-btn-xs rename-macro" data-id="${macro.id}">
              <i class="layui-icon layui-icon-edit"></i>
            </button>
            <button class="layui-btn layui-btn-xs layui-btn-danger delete-macro" data-id="${macro.id}">
              <i class="layui-icon layui-icon-delete"></i>
            </button>
          </div>
        </div>
        <div class="macro-details ${isExpanded ? 'show' : ''}" data-id="${macro.id}">
          <div class="macro-stats-inline">
            事件总数: ${macro.data.events.length} | 
            时长: ${((macro.data.duration || 0) / 1000).toFixed(1)}秒 | 
            分辨率: ${macro.data.resolution ? `${macro.data.resolution.width}×${macro.data.resolution.height}` : '未知'}
          </div>
          <div class="event-list" id="eventList_${macro.id}"></div>
        </div>
      `;
    });
    
    macroList.innerHTML = html;
    bindMacroListEvents(macros);
    
    // 如果有展开的，渲染它的事件
    if (expandedMacroId) {
      const macro = macros.find(m => m.id === expandedMacroId);
      if (macro) {
        setTimeout(() => {
          renderEventListInline(macro.data.events, `eventList_${expandedMacroId}`);
        }, 50);
      }
    }
  }
  
  // 绑定宏列表事件
  function bindMacroListEvents(macros) {
    // 绑定复选框选择
    document.querySelectorAll('.macro-checkbox').forEach(checkbox => {
      checkbox.addEventListener('change', function(e) {
        e.stopPropagation();
        const macroId = this.dataset.id;
        
        console.log('复选框改变:', macroId, this.checked);
        
        // 取消其他选中
        document.querySelectorAll('.macro-checkbox').forEach(cb => {
          if (cb !== this) cb.checked = false;
        });
        
        if (this.checked) {
          selectedMacroId = macroId;
          console.log('选中宏:', selectedMacroId);
          
          // 更新选中样式
          document.querySelectorAll('.macro-list-item').forEach(item => {
            item.classList.toggle('selected', item.dataset.id === macroId);
          });
          
          // 通知主进程
          ipcRenderer.send('select-macro', macroId);
        } else {
          selectedMacroId = null;
          console.log('取消选中');
          
          // 移除选中样式
          document.querySelectorAll('.macro-list-item').forEach(item => {
            item.classList.remove('selected');
          });
        }
      });
    });
    
    // 绑定点击名称展开/折叠
    document.querySelectorAll('.macro-info').forEach(info => {
      info.addEventListener('click', function(e) {
        e.stopPropagation();
        const macroId = this.dataset.id;
        const details = document.querySelector(`.macro-details[data-id="${macroId}"]`);
        
        console.log('点击展开/折叠:', macroId);
        
        if (expandedMacroId === macroId) {
          // 折叠
          expandedMacroId = null;
          details.classList.remove('show');
        } else {
          // 展开
          // 先折叠其他
          document.querySelectorAll('.macro-details').forEach(d => d.classList.remove('show'));
          
          expandedMacroId = macroId;
          details.classList.add('show');
          
          // 渲染事件列表到对应的容器
          const macro = macros.find(m => m.id === macroId);
          if (macro) {
            renderEventListInline(macro.data.events, `eventList_${macroId}`);
          }
        }
      });
    });
    
    // 绑定重命名
    document.querySelectorAll('.rename-macro').forEach(btn => {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        const macroId = this.dataset.id;
        const item = this.closest('.macro-list-item');
        const nameText = item.querySelector('.macro-name-text');
        
        layer.prompt({
          title: '重命名',
          formType: 0,
          value: nameText.textContent
        }, function(value, index) {
          const newName = value.trim();
          if (newName) {
            ipcRenderer.send('update-macro-name', { macroId, name: newName });
          }
          layer.close(index);
        });
      });
    });
    
    // 绑定删除
    document.querySelectorAll('.delete-macro').forEach(btn => {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        const macroId = this.dataset.id;
        layer.confirm('确定删除这个录制记录吗？', { icon: 3 }, function(index) {
          ipcRenderer.send('delete-macro', macroId);
          layer.close(index);
        });
      });
    });
  }
  
  // 在列表内渲染事件
  function renderEventListInline(events, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    if (!events || events.length === 0) {
      container.innerHTML = '<div style="padding: 10px; text-align: center; color: #999; font-size: 12px;">暂无事件</div>';
      return;
    }
    
    // 获取宏ID
    const macroId = containerId.replace('eventList_', '');
    
    // 初始化或获取已显示数量
    if (!displayedEventsCount[macroId]) {
      displayedEventsCount[macroId] = EVENTS_PER_PAGE;
    }
    
    const displayLimit = displayedEventsCount[macroId];
    const displayEvents = events.slice(0, displayLimit);
    const hasMore = events.length > displayLimit;
    
    let html = '<div class="event-list-inner" style="max-height: 200px; overflow-y: auto; border: 1px solid #e0e0e0; border-radius: 3px;">';
    
    displayEvents.forEach((event, index) => {
      const typeClass = event.type.includes('mouse') ? 'type-mouse' : 'type-key';
      const typeText = eventTypeMap[event.type] || event.type;
      
      let dataText = '';
      if (event.type.includes('mouse') && event.data.x !== undefined) {
        dataText = `(${event.data.x}, ${event.data.y})`;
      } else if (event.type.includes('key')) {
        // 优先显示 keyName，兼容旧版本显示 keychar
        dataText = event.data.keyName || event.data.keychar || '按键';
      }
      
      html += `
        <div style="padding: 6px 10px; border-bottom: 1px solid #f5f5f5; font-size: 11px; display: flex; justify-content: space-between;">
          <span>
            <span class="event-type ${typeClass}">${typeText}</span>
            <span style="color: #666; margin-left: 8px;">${dataText}</span>
          </span>
          <span style="color: #999;">+${event.delay}ms</span>
        </div>
      `;
    });
    
    html += '</div>';
    
    // 添加"加载更多"按钮
    if (hasMore) {
      const remaining = events.length - displayLimit;
      html += `<div class="load-more-btn" data-macro-id="${macroId}">
        <i class="layui-icon layui-icon-down"></i> 加载更多 (还有 ${remaining} 个事件)
      </div>`;
    } else if (events.length > EVENTS_PER_PAGE) {
      html += `<div style="padding: 8px; text-align: center; color: #999; font-size: 11px; background: #f5f5f5;">
        已显示全部 ${events.length} 个事件
      </div>`;
    }
    
    container.innerHTML = html;
    
    // 绑定"加载更多"点击事件
    const loadMoreBtn = container.querySelector('.load-more-btn');
    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', function() {
        const mId = this.dataset.macroId;
        displayedEventsCount[mId] = (displayedEventsCount[mId] || EVENTS_PER_PAGE) + EVENTS_PER_PAGE;
        
        // 重新渲染
        const macro = allMacros.find(m => m.id === mId);
        if (macro) {
          renderEventListInline(macro.data.events, `eventList_${mId}`);
        }
      });
    }
  }
  
  // 获取宏统计信息
  function getMacroStats(macro) {
    if (!macro.data || !macro.data.events) return '无数据';
    const events = macro.data.events;
    const duration = ((macro.data.duration || 0) / 1000).toFixed(1);
    return `${events.length} 事件 · ${duration}秒`;
  }
  
  // 录制热键设置
  recordHotkeyInput.addEventListener('click', function() {
    this.value = '';
    this.placeholder = '请按下按键...';
  });
  
  recordHotkeyInput.addEventListener('keydown', function(e) {
    e.preventDefault();
    const key = getKeyString(e);
    if (key) {
      this.value = key;
      this.placeholder = '点击后按下按键';
      ipcRenderer.send('update-record-hotkey', key);
    }
  });
  
  // 回放热键设置
  playbackHotkeyInput.addEventListener('click', function() {
    this.value = '';
    this.placeholder = '请按下按键...';
  });
  
  playbackHotkeyInput.addEventListener('keydown', function(e) {
    e.preventDefault();
    const key = getKeyString(e);
    if (key) {
      this.value = key;
      this.placeholder = '点击后按下按键';
      ipcRenderer.send('update-playback-hotkey', key);
    }
  });
  
  // 暂停热键设置
  pauseHotkeyInput.addEventListener('click', function() {
    this.value = '';
    this.placeholder = '请按下按键...';
  });
  
  pauseHotkeyInput.addEventListener('keydown', function(e) {
    e.preventDefault();
    const key = getKeyString(e);
    if (key) {
      this.value = key;
      this.placeholder = '点击后按下按键';
      ipcRenderer.send('update-pause-hotkey', key);
    }
  });
  
  // 提取按键字符串的函数
  function getKeyString(e) {
    let key = '';
    if (e.key.startsWith('F') && e.key.length <= 3) {
      key = e.key;
    } else {
      const modifiers = [];
      if (e.ctrlKey) modifiers.push('Ctrl');
      if (e.altKey) modifiers.push('Alt');
      if (e.shiftKey) modifiers.push('Shift');
      
      if (e.key.length === 1) {
        modifiers.push(e.key.toUpperCase());
      } else if (['Space', 'Enter', 'Tab'].includes(e.key)) {
        modifiers.push(e.key);
      }
      
      key = modifiers.join('+');
    }
    return key;
  }
  
  // 更新录制状态
  function updateRecordingStatus(recording) {
    isRecording = recording;
    recordBtn.disabled = recording;
    stopRecordBtn.disabled = !recording;
    
    if (recording) {
      recorderStatusBar.className = 'status-bar status-recording';
      recorderStatusBar.innerHTML = '<i class="layui-icon layui-icon-circle-dot" style="animation: blink 1s infinite;"></i> 录制中...';
    } else {
      recorderStatusBar.className = 'status-bar status-stopped';
      recorderStatusBar.textContent = selectedMacroId ? '状态：已选择' : '状态：未选择录制';
    }
  }
  
  // 删除未使用的函数
  // updateRecordingStats 函数已删除
  
  // 渲染事件列表
  function renderEventList(events) {
    if (!events || events.length === 0) {
      eventList.innerHTML = '<div style="padding: 20px; text-align: center; color: #999;">暂无事件</div>';
      eventList.style.display = 'block';
      return;
    }
    
    eventList.style.display = 'block';
    let html = '';
    const displayLimit = 100;
    const displayEvents = events.slice(0, displayLimit);
    
    displayEvents.forEach((event, index) => {
      const typeClass = event.type.includes('mouse') ? 'type-mouse' : 'type-key';
      const typeText = eventTypeMap[event.type] || event.type;
      
      // 数据显示
      let dataHtml = '';
      if (event.type.includes('mouse') && event.data.x !== undefined) {
        dataHtml = `
          <span class="event-coords">
            X: <input type="number" class="coord-input" data-id="${event.id}" data-axis="x" value="${event.data.x}">
            Y: <input type="number" class="coord-input" data-id="${event.id}" data-axis="y" value="${event.data.y}">
          </span>
        `;
      } else if (event.type.includes('key')) {
        dataHtml = `<span class="event-data">${event.data.keychar || '按键'}</span>`;
      }
      
      html += `
        <div class="event-item" data-id="${event.id}">
          <div class="event-info">
            <span class="event-type ${typeClass}">${typeText}</span>
            ${dataHtml}
            <span class="event-delay">
              延迟: <input type="number" class="delay-input" data-id="${event.id}" value="${event.delay}" min="0" max="60000"> ms
            </span>
          </div>
          <div class="event-actions">
            <button class="layui-btn layui-btn-xs save-event" data-id="${event.id}" style="display:none;">
              <i class="layui-icon layui-icon-ok"></i>
            </button>
            <button class="layui-btn layui-btn-xs layui-btn-danger delete-event" data-id="${event.id}">
              <i class="layui-icon layui-icon-delete"></i>
            </button>
          </div>
        </div>
      `;
    });
    
    if (events.length > displayLimit) {
      html += `<div class="event-item" style="text-align: center; color: #999;">...还有 ${events.length - displayLimit} 个事件</div>`;
    }
    
    eventList.innerHTML = html;
    
    // 绑定输入事件 - 显示保存按钮
    document.querySelectorAll('.delay-input, .coord-input').forEach(input => {
      input.addEventListener('input', function() {
        const eventId = this.dataset.id;
        const saveBtn = document.querySelector(`.save-event[data-id="${eventId}"]`);
        if (saveBtn) saveBtn.style.display = 'inline-block';
      });
    });
    
    // 绑定保存事件
    document.querySelectorAll('.save-event').forEach(btn => {
      btn.addEventListener('click', function() {
        const eventId = this.dataset.id;
        
        // 获取延迟值
        const delayInput = document.querySelector(`.delay-input[data-id="${eventId}"]`);
        if (delayInput) {
          const newDelay = parseInt(delayInput.value) || 0;
          ipcRenderer.send('update-event-delay', { eventId, delay: newDelay });
        }
        
        // 获取坐标值
        const xInput = document.querySelector(`.coord-input[data-id="${eventId}"][data-axis="x"]`);
        const yInput = document.querySelector(`.coord-input[data-id="${eventId}"][data-axis="y"]`);
        if (xInput && yInput) {
          const x = parseInt(xInput.value) || 0;
          const y = parseInt(yInput.value) || 0;
          ipcRenderer.send('update-event-coords', { eventId, x, y });
        }
        
        this.style.display = 'none';
        layer.msg('修改已保存', { icon: 1, time: 1000 });
      });
    });
    
    // 绑定删除事件
    document.querySelectorAll('.delete-event').forEach(btn => {
      btn.addEventListener('click', function() {
        const eventId = this.dataset.id;
        layer.confirm('确定删除这个事件吗？', { icon: 3 }, function(index) {
          ipcRenderer.send('delete-event', eventId);
          layer.close(index);
        });
      });
    });
  }
  
  // 监听录制相关事件
  ipcRenderer.on('recording-status', (event, status) => {
    if (status.recording !== undefined) {
      updateRecordingStatus(status.recording);
    }
  });
  
  ipcRenderer.on('recording-complete', (event, result) => {
    console.log('录制完成:', result);
    updateRecordingStatus(false);
    
    allMacros = result.allMacros;
    selectedMacroId = result.macro.id;
    expandedMacroId = result.macro.id; // 自动展开新录制
    
    renderMacroList(allMacros);
    
    // 更新状态栏
    recorderStatusBar.className = 'status-bar status-stopped';
    recorderStatusBar.textContent = '状态：录制完成';
    
    layer.msg('录制完成！共 ' + result.macro.data.events.length + ' 个事件', { icon: 1 });
  });
  
  ipcRenderer.on('macro-selected', (event, result) => {
    if (result.success) {
      console.log('宏已选中:', result.macro.name);
      // 更新状态栏
      recorderStatusBar.className = 'status-bar status-stopped';
      recorderStatusBar.textContent = '状态：已选择 - ' + result.macro.name;
    }
  });
  
  ipcRenderer.on('macro-name-updated', (event, { macroId, name }) => {
    const item = document.querySelector(`.macro-list-item[data-id="${macroId}"]`);
    if (item) {
      item.querySelector('.macro-name-text').textContent = name;
    }
    
    // 更新 allMacros
    const macro = allMacros.find(m => m.id === macroId);
    if (macro) {
      macro.name = name;
    }
    
    layer.msg('名称已更新', { icon: 1, time: 1000 });
  });
  
  ipcRenderer.on('macro-deleted', (event, result) => {
    allMacros = result.allMacros;
    
    // 如果删除的是选中的，清除选中
    if (selectedMacroId === result.macroId) {
      selectedMacroId = null;
    }
    if (expandedMacroId === result.macroId) {
      expandedMacroId = null;
    }
    
    renderMacroList(allMacros);
    eventList.style.display = 'none';
    
    recorderStatusBar.className = 'status-bar status-stopped';
    recorderStatusBar.textContent = '状态：未选择录制';
    
    layer.msg('已删除', { icon: 1, time: 1000 });
  });
  
  ipcRenderer.on('playback-status', (event, status) => {
    isPlaying = status.playing;
    
    if (status.playing) {
      playBtn.disabled = true;
      pausePlayBtn.disabled = false;
      recorderStatusBar.className = 'status-bar status-playing';
      recorderStatusBar.textContent = '状态：回放中...';
      progressInfo.style.display = 'block';
    } else {
      playBtn.disabled = false;
      pausePlayBtn.disabled = true;
      if (!status.starting) {
        recorderStatusBar.className = 'status-bar status-stopped';
        recorderStatusBar.textContent = selectedMacroId ? '状态：就绪' : '状态：未选择录制';
        progressInfo.style.display = 'none';
      }
    }
  });
  
  ipcRenderer.on('playback-progress', (event, progress) => {
    progressText.textContent = `${progress.current}/${progress.total}`;
    loopText.textContent = `${progress.loop}/${progress.totalLoops}`;
    
    // 更新进度条
    const percentage = Math.round((progress.current / progress.total) * 100);
    const progressBar = document.getElementById('progressBar');
    if (progressBar) {
      progressBar.style.width = percentage + '%';
    }
  });
  
  let recentlyCompletedPlayback = false;
  
  ipcRenderer.on('playback-complete', () => {
    isPlaying = false;
    playBtn.disabled = false;
    pausePlayBtn.disabled = true;
    const currentHotkey = pauseHotkeyInput.value || 'F11';
    pausePlayBtn.innerHTML = `<i class="layui-icon layui-icon-pause"></i> 暂停 (${currentHotkey})`;
    recorderStatusBar.className = 'status-bar status-stopped';
    recorderStatusBar.textContent = selectedMacroId ? '状态：回放完成' : '状态：未选择录制';
    progressInfo.style.display = 'none';
    
    // 重置进度条
    const progressBar = document.getElementById('progressBar');
    if (progressBar) {
      progressBar.style.width = '0%';
    }
    
    layer.msg('回放完成', { icon: 1 });
    
    // 设置标志，防止立即误触录制
    recentlyCompletedPlayback = true;
    setTimeout(() => {
      recentlyCompletedPlayback = false;
    }, 2000); // 2秒后解除
  });
  
  ipcRenderer.on('playback-paused', () => {
    const currentHotkey = pauseHotkeyInput.value || 'F11';
    pausePlayBtn.innerHTML = `<i class="layui-icon layui-icon-play"></i> 继续 (${currentHotkey})`;
  });
  
  ipcRenderer.on('playback-resumed', () => {
    const currentHotkey = pauseHotkeyInput.value || 'F11';
    pausePlayBtn.innerHTML = `<i class="layui-icon layui-icon-pause"></i> 暂停 (${currentHotkey})`;
  });
  
  ipcRenderer.on('playback-error', (event, error) => {
    console.error('回放错误:', error);
    isPlaying = false;
    playBtn.disabled = false;
    pausePlayBtn.disabled = true;
    
    layer.msg('回放错误: ' + (error.message || '未知错误'), { icon: 2, time: 3000 });
    recorderStatusBar.className = 'status-bar status-stopped';
    recorderStatusBar.textContent = '状态：回放出错';
    progressInfo.style.display = 'none';
  });
  
  ipcRenderer.on('event-deleted', (event, result) => {
    if (result.success && result.macroData) {
      // 更新当前宏数据
      const macro = allMacros.find(m => m.id === selectedMacroId);
      if (macro) {
        macro.data = result.macroData;
        // 重新渲染展开的事件列表
        if (expandedMacroId === selectedMacroId) {
          renderEventListInline(result.macroData.events, `eventList_${selectedMacroId}`);
        }
      }
      layer.msg('事件已删除', { icon: 1 });
    }
  });
  
  ipcRenderer.on('event-updated', (event, result) => {
    if (result.success && result.macroData) {
      // 更新当前宏数据
      const macro = allMacros.find(m => m.id === selectedMacroId);
      if (macro) {
        macro.data = result.macroData;
      }
      layer.msg('事件已更新', { icon: 1, time: 1000 });
    }
  });
  
  ipcRenderer.on('macro-optimized', (event, macroData) => {
    // 更新当前宏数据
    const macro = allMacros.find(m => m.id === selectedMacroId);
    if (macro) {
      macro.data = macroData;
      // 重新渲染展开的事件列表
      if (expandedMacroId === selectedMacroId) {
        renderEventListInline(macroData.events, `eventList_${selectedMacroId}`);
      }
    }
  });
  
  ipcRenderer.on('export-complete', (event, result) => {
    if (result.success) {
      layer.msg('导出成功: ' + result.path, { icon: 1 });
    } else {
      layer.msg('导出失败', { icon: 2 });
    }
  });
  
  ipcRenderer.on('import-complete', (event, result) => {
    console.log('导入完成:', result);
    if (result.success) {
      allMacros = result.allMacros;
      
      // 默认选中第一个导入的
      if (allMacros.length > 0) {
        selectedMacroId = allMacros[0].id;
        expandedMacroId = allMacros[0].id;
      }
      
      renderMacroList(allMacros);
      
      // 延迟设置选中状态
      if (selectedMacroId) {
        setTimeout(() => {
          const checkbox = document.querySelector(`.macro-checkbox[data-id="${selectedMacroId}"]`);
          if (checkbox) {
            checkbox.checked = true;
            const item = document.querySelector(`.macro-list-item[data-id="${selectedMacroId}"]`);
            if (item) {
              item.classList.add('selected');
            }
          }
          ipcRenderer.send('select-macro', selectedMacroId);
        }, 100);
      }
      
      const count = result.count;
      layer.msg(`成功导入 ${count} 个录制记录`, { icon: 1 });
    } else {
      layer.msg('导入失败', { icon: 2 });
    }
  });
  
  // 页面加载时获取所有宏
  setTimeout(() => {
    ipcRenderer.send('get-all-macros');
  }, 200);
  
  ipcRenderer.on('all-macros', (event, macros) => {
    console.log('收到宏列表:', macros.length);
    allMacros = macros;
    renderMacroList(macros);
    
    // 如果有宏且没有选中的，默认选中第一个
    if (macros.length > 0 && !selectedMacroId) {
      selectedMacroId = macros[0].id;
      
      // 延迟设置，确保DOM已渲染
      setTimeout(() => {
        const checkbox = document.querySelector(`.macro-checkbox[data-id="${selectedMacroId}"]`);
        if (checkbox) {
          checkbox.checked = true;
          const item = document.querySelector(`.macro-list-item[data-id="${selectedMacroId}"]`);
          if (item) {
            item.classList.add('selected');
          }
        }
        ipcRenderer.send('select-macro', selectedMacroId);
      }, 100);
    }
  });
  
  // 监听热键触发
  ipcRenderer.on('record-hotkey-triggered', () => {
    // 防止回放刚完成后误触录制
    if (recentlyCompletedPlayback) {
      layer.msg('回放刚完成，请稍后再录制', { icon: 0, time: 1500 });
      return;
    }
    
    if (isRecording) {
      stopRecordBtn.click();
    } else if (!isPlaying) {
      recordBtn.click();
    }
  });
  
  ipcRenderer.on('playback-hotkey-triggered', () => {
    if (!selectedMacroId) {
      layer.msg('请先勾选一个录制记录', { icon: 2, time: 2000 });
      return;
    }
    
    if (isRecording) {
      layer.msg('录制中无法回放', { icon: 2 });
      return;
    }
    
    if (isPlaying) {
      // 停止回放
      ipcRenderer.send('stop-playback');
    } else {
      // 开始回放
      playBtn.click();
    }
  });
  
  // 暂停热键触发
  ipcRenderer.on('pause-hotkey-triggered', () => {
    if (!isPlaying) return;
    
    // 切换暂停/继续
    if (pausePlayBtn.textContent.includes('暂停')) {
      ipcRenderer.send('pause-playback');
    } else {
      ipcRenderer.send('resume-playback');
    }
  });
  
  ipcRenderer.on('record-hotkey-update-result', (event, result) => {
    if (result.success) {
      layer.msg('录制热键设置成功: ' + result.key, { icon: 1 });
      recordBtn.innerHTML = `<i class="layui-icon layui-icon-circle-dot"></i> 开始录制 (${result.key})`;
      stopRecordBtn.innerHTML = `<i class="layui-icon layui-icon-pause"></i> 停止录制 (${result.key})`;
    } else {
      layer.msg(result.error || '热键设置失败', { icon: 2 });
      recordHotkeyInput.value = 'F9';
    }
  });
  
  ipcRenderer.on('playback-hotkey-update-result', (event, result) => {
    if (result.success) {
      layer.msg('回放热键设置成功: ' + result.key, { icon: 1 });
      playBtn.innerHTML = `<i class="layui-icon layui-icon-play"></i> 回放 (${result.key})`;
    } else {
      layer.msg(result.error || '热键设置失败', { icon: 2 });
      playbackHotkeyInput.value = 'F10';
    }
  });
  
  ipcRenderer.on('pause-hotkey-update-result', (event, result) => {
    if (result.success) {
      layer.msg('暂停热键设置成功: ' + result.key, { icon: 1 });
      pausePlayBtn.innerHTML = `<i class="layui-icon layui-icon-pause"></i> 暂停 (${result.key})`;
    } else {
      layer.msg(result.error || '热键设置失败', { icon: 2 });
      pauseHotkeyInput.value = 'F11';
    }
  });
});

// 添加闪烁动画
const style = document.createElement('style');
style.textContent = `
  @keyframes blink {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
  }
`;
document.head.appendChild(style);