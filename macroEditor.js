const fs = require('fs').promises;
const path = require('path');

class MacroEditor {
  constructor() {
    this.macroData = null;
  }

  // 加载宏数据
  loadMacro(macroData) {
    this.macroData = JSON.parse(JSON.stringify(macroData));
    return this.macroData;
  }

  // 删除事件
  deleteEvent(eventId) {
    if (!this.macroData) return false;
    
    const index = this.macroData.events.findIndex(e => e.id === eventId);
    if (index === -1) return false;
    
    this.macroData.events.splice(index, 1);
    this.recalculateDelays();
    return true;
  }

  // 删除多个事件
  deleteEvents(eventIds) {
    if (!this.macroData) return false;
    
    this.macroData.events = this.macroData.events.filter(
      e => !eventIds.includes(e.id)
    );
    this.recalculateDelays();
    return true;
  }

  // 更新事件延迟
  updateDelay(eventId, newDelay) {
    if (!this.macroData) return false;
    
    const event = this.macroData.events.find(e => e.id === eventId);
    if (!event) return false;
    
    event.delay = Math.max(0, newDelay);
    return true;
  }

  // 更新坐标
  updateCoordinates(eventId, x, y) {
    if (!this.macroData) return false;
    
    const event = this.macroData.events.find(e => e.id === eventId);
    if (!event || !event.data) return false;
    
    if (event.data.x !== undefined) event.data.x = x;
    if (event.data.y !== undefined) event.data.y = y;
    return true;
  }

  // 插入延迟
  insertDelay(afterEventId, delayMs) {
    if (!this.macroData) return false;
    
    const index = this.macroData.events.findIndex(e => e.id === afterEventId);
    if (index === -1) return false;
    
    this.macroData.events.splice(index + 1, 0, {
      id: this.generateId(),
      type: 'delay',
      data: { duration: delayMs },
      timestamp: this.macroData.events[index].timestamp + delayMs,
      delay: delayMs
    });
    
    return true;
  }

  // 批量修改延迟（加速/减速）
  scaleDelays(factor) {
    if (!this.macroData) return false;
    
    this.macroData.events.forEach(event => {
      event.delay = Math.round(event.delay * factor);
    });
    
    return true;
  }

  // 重新计算延迟
  recalculateDelays() {
    if (!this.macroData || this.macroData.events.length === 0) return;
    
    this.macroData.events[0].delay = 0;
    
    for (let i = 1; i < this.macroData.events.length; i++) {
      const current = this.macroData.events[i];
      const previous = this.macroData.events[i - 1];
      current.delay = current.timestamp - previous.timestamp;
    }
  }

  // 优化：移除连续的相同鼠标移动
  optimizeMouseMoves(threshold = 10) {
    if (!this.macroData) return false;
    
    const optimized = [];
    let lastMove = null;
    
    for (const event of this.macroData.events) {
      if (event.type === 'mousemove') {
        if (!lastMove) {
          optimized.push(event);
          lastMove = event;
        } else {
          const dx = Math.abs(event.data.x - lastMove.data.x);
          const dy = Math.abs(event.data.y - lastMove.data.y);
          
          if (dx > threshold || dy > threshold) {
            optimized.push(event);
            lastMove = event;
          }
        }
      } else {
        optimized.push(event);
        lastMove = null;
      }
    }
    
    this.macroData.events = optimized;
    this.recalculateDelays();
    return true;
  }

  // 导出宏
  async exportMacro(filePath) {
    if (!this.macroData) return false;
    
    try {
      const data = JSON.stringify(this.macroData, null, 2);
      await fs.writeFile(filePath, data, 'utf8');
      return true;
    } catch (error) {
      console.error('导出失败:', error);
      return false;
    }
  }

  // 导入宏
  async importMacro(filePath) {
    try {
      const data = await fs.readFile(filePath, 'utf8');
      this.macroData = JSON.parse(data);
      return this.macroData;
    } catch (error) {
      console.error('导入失败:', error);
      return null;
    }
  }

  // 获取统计信息
  getStatistics() {
    if (!this.macroData) return null;
    
    const stats = {
      totalEvents: this.macroData.events.length,
      duration: this.macroData.duration,
      eventTypes: {},
      mouseClicks: 0,
      keyPresses: 0,
      mouseMoves: 0
    };
    
    this.macroData.events.forEach(event => {
      stats.eventTypes[event.type] = (stats.eventTypes[event.type] || 0) + 1;
      
      if (event.type.includes('mouse') && event.type.includes('down')) {
        stats.mouseClicks++;
      }
      if (event.type.includes('key') && event.type.includes('down')) {
        stats.keyPresses++;
      }
      if (event.type === 'mousemove') {
        stats.mouseMoves++;
      }
    });
    
    return stats;
  }

  // 生成唯一ID
  generateId() {
    return `event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // 获取当前宏数据
  getMacroData() {
    return this.macroData;
  }

  // 验证宏数据
  validateMacro() {
    if (!this.macroData) return { valid: false, errors: ['无宏数据'] };
    
    const errors = [];
    
    if (!Array.isArray(this.macroData.events)) {
      errors.push('事件列表无效');
    }
    
    if (this.macroData.events.length === 0) {
      errors.push('事件列表为空');
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }
}

module.exports = MacroEditor;