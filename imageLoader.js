/**
 * 高性能图片加载管理器
 * 参考：Google Photos、百度网盘
 * 核心特性：懒加载、预加载、优先级队列、渐进式加载
 */

class ImageLoader {
  constructor(options = {}) {
    this.concurrency = options.concurrency || 6; // 并发加载数
    this.preloadRange = options.preloadRange || 10; // 预加载范围
    this.placeholderColor = options.placeholderColor || '#f0f0f0';
    
    // 加载队列
    this.queue = [];
    this.loading = new Set();
    this.cache = new Map(); // 图片缓存
    this.loadCallbacks = new Map();
    
    // 优先级：0=当前可见, 1=即将可见, 2=预加载
    this.priorities = {
      VISIBLE: 0,
      NEARBY: 1,
      PRELOAD: 2
    };
    
    // Intersection Observer 用于懒加载
    this.observer = new IntersectionObserver(
      this.handleIntersection.bind(this),
      {
        root: null,
        rootMargin: '100px', // 提前100px开始加载
        threshold: 0
      }
    );
    
    // 监听网络状态
    this.connection = navigator.connection;
    
    this.init();
  }

  init() {
    // 监听网络变化
    if (this.connection) {
      this.connection.addEventListener('change', () => {
        this.adjustConcurrency();
      });
      this.adjustConcurrency();
    }
  }

  adjustConcurrency() {
    if (!this.connection) return;
    
    // 根据网络类型调整并发数
    switch (this.connection.effectiveType) {
      case '4g':
        this.concurrency = 8;
        break;
      case '3g':
        this.concurrency = 4;
        break;
      case '2g':
        this.concurrency = 2;
        break;
      default:
        this.concurrency = 6;
    }
  }

  /**
   * 观察元素，实现懒加载
   */
  observe(element, src, options = {}) {
    if (!element) return;
    
    element.dataset.src = src;
    element.dataset.priority = options.priority || this.priorities.VISIBLE;
    
    // 设置占位符
    if (!element.src && element.tagName === 'IMG') {
      element.style.backgroundColor = this.placeholderColor;
    }
    
    this.observer.observe(element);
    
    return {
      unobserve: () => this.observer.unobserve(element)
    };
  }

  /**
   * 处理 Intersection Observer 回调
   */
  handleIntersection(entries) {
    entries.forEach(entry => {
      const element = entry.target;
      const src = element.dataset.src;
      
      if (entry.isIntersecting && src) {
        const priority = parseInt(element.dataset.priority) || this.priorities.VISIBLE;
        this.load(src, element, { priority });
        this.observer.unobserve(element);
      }
    });
  }

  /**
   * 加载图片
   */
  load(src, element, options = {}) {
    return new Promise((resolve, reject) => {
      // 检查缓存
      if (this.cache.has(src)) {
        const cached = this.cache.get(src);
        this.applyImage(element, cached);
        resolve(cached);
        return;
      }
      
      // 检查是否已在加载中
      if (this.loadCallbacks.has(src)) {
        this.loadCallbacks.get(src).push({ element, resolve, reject });
        return;
      }
      
      // 添加到队列
      const priority = options.priority || this.priorities.VISIBLE;
      this.queue.push({ src, element, priority, resolve, reject });
      this.queue.sort((a, b) => a.priority - b.priority);
      
      this.loadCallbacks.set(src, [{ element, resolve, reject }]);
      
      this.processQueue();
    });
  }

  /**
   * 处理加载队列
   */
  processQueue() {
    while (this.loading.size < this.concurrency && this.queue.length > 0) {
      const item = this.queue.shift();
      this.loadImage(item);
    }
  }

  /**
   * 实际加载图片
   */
  loadImage({ src, element, resolve, reject }) {
    this.loading.add(src);
    
    const img = new Image();
    
    img.onload = () => {
      this.loading.delete(src);
      this.cache.set(src, src);
      
      // 应用图片到所有等待的元素
      const callbacks = this.loadCallbacks.get(src) || [];
      callbacks.forEach(({ element, resolve }) => {
        this.applyImage(element, src);
        resolve(src);
      });
      this.loadCallbacks.delete(src);
      
      this.processQueue();
    };
    
    img.onerror = () => {
      this.loading.delete(src);
      
      const callbacks = this.loadCallbacks.get(src) || [];
      callbacks.forEach(({ reject }) => {
        reject(new Error(`Failed to load: ${src}`));
      });
      this.loadCallbacks.delete(src);
      
      this.processQueue();
    };
    
    img.src = src;
  }

  /**
   * 应用图片到元素
   */
  applyImage(element, src) {
    if (element.tagName === 'IMG') {
      element.src = src;
      element.style.backgroundColor = '';
      element.classList.add('loaded');
    } else {
      element.style.backgroundImage = `url(${src})`;
      element.classList.add('loaded');
    }
  }

  /**
   * 预加载图片列表
   */
  preload(urls, options = {}) {
    urls.forEach((url, index) => {
      setTimeout(() => {
        if (!this.cache.has(url) && !this.loading.has(url)) {
          this.load(url, null, { 
            priority: options.priority || this.priorities.PRELOAD 
          }).catch(() => {});
        }
      }, index * 50); // 间隔50ms，避免阻塞
    });
  }

  /**
   * 预加载可见区域附近的图片
   */
  preloadNearby(visibleIndices, allUrls) {
    const preloadUrls = [];
    
    visibleIndices.forEach(index => {
      // 预加载前后各 preloadRange 张
      for (let i = 1; i <= this.preloadRange; i++) {
        const prevIndex = index - i;
        const nextIndex = index + i;
        
        if (prevIndex >= 0 && allUrls[prevIndex]) {
          preloadUrls.push(allUrls[prevIndex]);
        }
        if (nextIndex < allUrls.length && allUrls[nextIndex]) {
          preloadUrls.push(allUrls[nextIndex]);
        }
      }
    });
    
    // 去重并预加载
    const uniqueUrls = [...new Set(preloadUrls)];
    this.preload(uniqueUrls, { priority: this.priorities.NEARBY });
  }

  /**
   * 取消加载
   */
  cancel(src) {
    // 从队列中移除
    this.queue = this.queue.filter(item => item.src !== src);
    this.loadCallbacks.delete(src);
  }

  /**
   * 清空缓存
   */
  clearCache() {
    this.cache.clear();
  }

  /**
   * 获取缓存大小
   */
  getCacheSize() {
    return this.cache.size;
  }

  /**
   * 销毁
   */
  destroy() {
    this.observer.disconnect();
    this.queue = [];
    this.loading.clear();
    this.cache.clear();
    this.loadCallbacks.clear();
  }
}

/**
 * 渐进式图片加载
 * 先加载低质量缩略图，再加载高清图
 */
class ProgressiveImageLoader extends ImageLoader {
  constructor(options = {}) {
    super(options);
    this.thumbnailCache = new Map();
  }

  /**
   * 渐进式加载：先显示缩略图，再加载高清图
   */
  loadProgressive(element, thumbnailSrc, fullSrc, options = {}) {
    // 先加载缩略图
    if (thumbnailSrc) {
      this.load(thumbnailSrc, element, { 
        priority: this.priorities.VISIBLE 
      }).then(() => {
        // 缩略图加载完成后，加载高清图
        if (fullSrc && fullSrc !== thumbnailSrc) {
          this.load(fullSrc, element, { 
            priority: this.priorities.NEARBY 
          }).catch(() => {});
        }
      }).catch(() => {
        // 缩略图失败，直接加载高清图
        this.load(fullSrc, element, options);
      });
    } else {
      // 没有缩略图，直接加载高清图
      this.load(fullSrc, element, options);
    }
  }
}

module.exports = { ImageLoader, ProgressiveImageLoader };
