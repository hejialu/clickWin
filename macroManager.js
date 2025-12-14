// 宏数据管理器 - 支持多个录制记录
class MacroManager {
    constructor() {
      this.macros = []; // 所有录制的宏
      this.currentMacroId = null; // 当前选中的宏ID
    }
  
    // 添加新的宏录制
    addMacro(macroData) {
      const macro = {
        id: this.generateId(),
        name: `录制 ${this.formatDateTime(new Date())}`,
        createTime: new Date().toISOString(),
        data: macroData
      };
      
      this.macros.unshift(macro); // 添加到开头
      this.currentMacroId = macro.id;
      return macro;
    }
  
    // 更新宏名称
    updateMacroName(macroId, newName) {
      const macro = this.macros.find(m => m.id === macroId);
      if (macro) {
        macro.name = newName;
        return true;
      }
      return false;
    }
  
    // 删除宏
    deleteMacro(macroId) {
      const index = this.macros.findIndex(m => m.id === macroId);
      if (index !== -1) {
        this.macros.splice(index, 1);
        if (this.currentMacroId === macroId) {
          this.currentMacroId = this.macros.length > 0 ? this.macros[0].id : null;
        }
        return true;
      }
      return false;
    }
  
    // 选择宏
    selectMacro(macroId) {
      const macro = this.macros.find(m => m.id === macroId);
      if (macro) {
        this.currentMacroId = macroId;
        return macro;
      }
      return null;
    }
  
    // 获取当前选中的宏
    getCurrentMacro() {
      if (!this.currentMacroId) return null;
      return this.macros.find(m => m.id === this.currentMacroId);
    }
  
    // 获取所有宏列表
    getAllMacros() {
      return this.macros;
    }
  
    // 导入宏
    importMacro(macroData, name = null) {
      const macro = {
        id: this.generateId(),
        name: name || `导入 ${this.formatDateTime(new Date())}`,
        createTime: new Date().toISOString(),
        data: macroData,
        imported: true
      };
      
      this.macros.unshift(macro);
      this.currentMacroId = macro.id;
      return macro;
    }
  
    // 导出当前宏
    exportCurrentMacro() {
      const macro = this.getCurrentMacro();
      if (!macro) return null;
      
      return {
        name: macro.name,
        createTime: macro.createTime,
        data: macro.data
      };
    }
  
    // 清空所有宏
    clearAll() {
      this.macros = [];
      this.currentMacroId = null;
    }
  
    // 生成唯一ID
    generateId() {
      return `macro_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
  
    // 格式化日期时间（文件名安全格式，不含冒号）
    formatDateTime(date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      
      return `${year}-${month}-${day}_${hours}-${minutes}`;
    }
  
    // 获取宏的统计信息
    getMacroStats(macroId) {
      const macro = this.macros.find(m => m.id === macroId);
      if (!macro || !macro.data) return null;
      
      const events = macro.data.events || [];
      return {
        totalEvents: events.length,
        duration: ((macro.data.duration || 0) / 1000).toFixed(1),
        mouseClicks: events.filter(e => e.type === 'mousedown').length,
        keyPresses: events.filter(e => e.type === 'keydown').length,
        mouseMoves: events.filter(e => e.type === 'mousemove').length
      };
    }
  }
  
  module.exports = MacroManager;