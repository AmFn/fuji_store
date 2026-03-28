/**
 * 高性能虚拟滚动组件
 * 参考：Google Photos、百度网盘、阿里云盘
 * 核心思想：只渲染可视区域内的元素，复用DOM节点
 */

class VirtualScroller {
  constructor(options) {
    this.container = options.container;
    this.itemHeight = options.itemHeight || 200;
    this.itemWidth = options.itemWidth || 200;
    this.gap = options.gap || 16;
    this.bufferSize = options.bufferSize || 5; // 上下缓冲区域数量
    this.renderFn = options.renderFn; // 渲染单个项目的函数
    this.onVisibleChange = options.onVisibleChange; // 可见性变化回调
    
    this.items = [];
    this.visibleItems = new Map(); // 当前可见的项目
    this.itemPool = []; // DOM节点池，用于复用
    this.scrollTop = 0;
    this.containerHeight = 0;
    this.containerWidth = 0;
    this.columns = 1; // 列数
    
    this.init();
  }

  init() {
    // 创建滚动容器
    this.scrollContainer = document.createElement('div');
    this.scrollContainer.style.position = 'relative';
    this.scrollContainer.style.width = '100%';
    this.scrollContainer.style.minHeight = '100%';
    
    // 创建内容容器
    this.contentContainer = document.createElement('div');
    this.contentContainer.style.position = 'relative';
    this.contentContainer.style.width = '100%';
    
    this.container.innerHTML = '';
    this.container.appendChild(this.scrollContainer);
    this.scrollContainer.appendChild(this.contentContainer);
    
    // 使用 RAF 节流滚动事件
    this.rafId = null;
    this.isScrolling = false;
    
    this.container.addEventListener('scroll', this.handleScroll.bind(this), { passive: true });
    window.addEventListener('resize', this.handleResize.bind(this), { passive: true });
    
    this.updateDimensions();
  }

  updateDimensions() {
    const rect = this.container.getBoundingClientRect();
    this.containerHeight = rect.height;
    this.containerWidth = rect.width;
    
    // 计算列数
    this.columns = Math.max(1, Math.floor((this.containerWidth + this.gap) / (this.itemWidth + this.gap)));
    
    this.updateLayout();
  }

  handleScroll() {
    if (this.isScrolling) return;
    this.isScrolling = true;
    
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
    }
    
    this.rafId = requestAnimationFrame(() => {
      this.scrollTop = this.container.scrollTop;
      this.updateVisibleItems();
      this.isScrolling = false;
    });
  }

  handleResize() {
    clearTimeout(this.resizeTimeout);
    this.resizeTimeout = setTimeout(() => {
      this.updateDimensions();
    }, 100);
  }

  setItems(items) {
    this.items = items;
    this.updateLayout();
  }

  updateLayout() {
    if (!this.items.length) {
      this.contentContainer.style.height = '0px';
      return;
    }
    
    // 计算总行数
    const rows = Math.ceil(this.items.length / this.columns);
    const totalHeight = rows * (this.itemHeight + this.gap) - this.gap;
    
    this.contentContainer.style.height = `${totalHeight}px`;
    this.updateVisibleItems();
  }

  updateVisibleItems() {
    if (!this.items.length) return;
    
    const startRow = Math.max(0, Math.floor(this.scrollTop / (this.itemHeight + this.gap)) - this.bufferSize);
    const visibleRows = Math.ceil(this.containerHeight / (this.itemHeight + this.gap));
    const endRow = Math.min(
      Math.ceil(this.items.length / this.columns),
      startRow + visibleRows + this.bufferSize * 2
    );
    
    const startIndex = startRow * this.columns;
    const endIndex = Math.min(this.items.length, endRow * this.columns);
    
    // 获取新的可见项集合
    const newVisibleItems = new Set();
    for (let i = startIndex; i < endIndex; i++) {
      newVisibleItems.add(i);
    }
    
    // 移除不再可见的项
    for (const [index, element] of this.visibleItems) {
      if (!newVisibleItems.has(index)) {
        this.recycleElement(element);
        this.visibleItems.delete(index);
      }
    }
    
    // 添加新可见的项
    for (let i = startIndex; i < endIndex; i++) {
      if (!this.visibleItems.has(i)) {
        const element = this.getElement();
        const item = this.items[i];
        const row = Math.floor(i / this.columns);
        const col = i % this.columns;
        
        element.style.position = 'absolute';
        element.style.top = `${row * (this.itemHeight + this.gap)}px`;
        element.style.left = `${col * (this.itemWidth + this.gap)}px`;
        element.style.width = `${this.itemWidth}px`;
        element.style.height = `${this.itemHeight}px`;
        element.style.willChange = 'transform';
        
        this.renderFn(element, item, i);
        this.contentContainer.appendChild(element);
        this.visibleItems.set(i, element);
      }
    }
    
    // 通知可见性变化
    if (this.onVisibleChange) {
      this.onVisibleChange(startIndex, endIndex);
    }
  }

  getElement() {
    if (this.itemPool.length > 0) {
      return this.itemPool.pop();
    }
    return document.createElement('div');
  }

  recycleElement(element) {
    element.innerHTML = '';
    element.style.willChange = 'auto';
    this.itemPool.push(element);
  }

  scrollToIndex(index) {
    const row = Math.floor(index / this.columns);
    this.container.scrollTop = row * (this.itemHeight + this.gap);
  }

  destroy() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
    }
    clearTimeout(this.resizeTimeout);
    this.container.removeEventListener('scroll', this.handleScroll);
    window.removeEventListener('resize', this.handleResize);
    this.visibleItems.clear();
    this.itemPool = [];
  }
}

module.exports = VirtualScroller;
