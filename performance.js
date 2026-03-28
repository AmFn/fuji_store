/**
 * 高性能渲染优化
 * 解决界面卡顿问题
 */

// 性能监控工具
class PerformanceMonitor {
  constructor() {
    this.metrics = new Map();
    this.startTimes = new Map();
  }

  start(name) {
    this.startTimes.set(name, performance.now());
  }

  end(name) {
    const startTime = this.startTimes.get(name);
    if (startTime) {
      const duration = performance.now() - startTime;
      const existing = this.metrics.get(name) || { count: 0, total: 0, min: Infinity, max: 0 };
      existing.count++;
      existing.total += duration;
      existing.min = Math.min(existing.min, duration);
      existing.max = Math.max(existing.max, duration);
      this.metrics.set(name, existing);
      this.startTimes.delete(name);
      console.log(`[PERF] ${name}: ${duration.toFixed(2)}ms`);
    }
  }

  log(name) {
    const metric = this.metrics.get(name);
    if (metric) {
      const avg = metric.total / metric.count;
      console.log(`[PERF_STATS] ${name}: avg=${avg.toFixed(2)}ms, min=${metric.min.toFixed(2)}ms, max=${metric.max.toFixed(2)}ms, count=${metric.count}`);
    }
  }

  logAll() {
    console.log('=== Performance Metrics ===');
    this.metrics.forEach((metric, name) => {
      const avg = metric.total / metric.count;
      console.log(`${name}: avg=${avg.toFixed(2)}ms, min=${metric.min.toFixed(2)}ms, max=${metric.max.toFixed(2)}ms, count=${metric.count}`);
    });
    console.log('=========================');
  }

  clear() {
    this.metrics.clear();
    this.startTimes.clear();
  }
}

// 全局性能监控实例
const perfMonitor = new PerformanceMonitor();

class PerformanceOptimizer {
  constructor() {
    this.visibleItems = new Map();
    this.itemPool = [];
    this.isScrolling = false;
    this.rafId = null;
    this.observer = null;
    this.photoCache = new Set(); // 修复：使用 Set 而不是 Map
    this.loadingPhotos = new Set();
    this.renderQueue = [];
  }

  init() {
    this.setupImageLoader();
    this.setupVirtualScroll();
    this.setupEventDelegation();
  }

  setupImageLoader() {
    this.observer = new IntersectionObserver(
      (entries) => this.handleImageIntersection(entries),
      {
        root: null,
        rootMargin: '200px',
        threshold: 0
      }
    );
  }

  handleImageIntersection(entries) {
    perfMonitor.start('handleImageIntersection');
    
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const img = entry.target;
        
        if (img.tagName === 'IMG') {
          const src = img.dataset.src;
          
          if (src) {
            this.loadImage(img, src);
            this.observer.unobserve(img);
          }
        }
      }
    });
    
    perfMonitor.end('handleImageIntersection');
  }

  loadImage(img, src) {
    perfMonitor.start('loadImage');
    
    if (this.photoCache.has(src)) {
      img.src = src;
      img.classList.add('loaded');
      perfMonitor.end('loadImage');
      return;
    }

    if (this.loadingPhotos.has(src)) {
      perfMonitor.end('loadImage');
      return;
    }

    this.loadingPhotos.add(src);
    const image = new Image();

    image.onload = () => {
      this.photoCache.add(src);
      img.src = src;
      img.classList.add('loaded');
      this.loadingPhotos.delete(src);
      perfMonitor.end('loadImage');
    };

    image.onerror = () => {
      this.tryGenerateThumbnail(img, src);
      this.loadingPhotos.delete(src);
      perfMonitor.end('loadImage');
    };

    image.src = src;
  }

  async tryGenerateThumbnail(img, src) {
    try {
      const originalPath = src.replace('file://', '');
      
      const result = await window.electronAPI.generateThumbnail(originalPath);
      if (result.success && result.thumbnailPath) {
        const thumbnailUrl = 'file://' + result.thumbnailPath;
        img.src = thumbnailUrl;
        img.classList.add('loaded');
        this.photoCache.add(thumbnailUrl);
      } else {
        img.src = 'https://via.placeholder.com/400x400?text=No+Preview';
        img.classList.add('loaded');
      }
    } catch (error) {
      img.src = 'https://via.placeholder.com/400x400?text=Error';
      img.classList.add('loaded');
    }
  }

  setupVirtualScroll() {
    const container = document.getElementById('photos-grid')?.parentElement;
    if (container) {
      container.addEventListener('scroll', this.handleScroll.bind(this), { passive: true });
      window.addEventListener('resize', this.handleResize.bind(this), { passive: true });
    }
  }

  handleScroll() {
    if (this.isScrolling) return;
    this.isScrolling = true;

    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
    }

    this.rafId = requestAnimationFrame(() => {
      this.updateVisibleItems();
      this.isScrolling = false;
    });
  }

  handleResize() {
    clearTimeout(this.resizeTimeout);
    this.resizeTimeout = setTimeout(() => {
      this.updateVisibleItems();
    }, 100);
  }

  updateVisibleItems() {
    // 虚拟滚动逻辑
  }

  setupEventDelegation() {
    const container = document.getElementById('photos-grid')?.parentElement;
    if (container) {
      container.addEventListener('click', this.handleContainerClick.bind(this), { passive: true });
      container.addEventListener('contextmenu', this.handleContainerContextMenu.bind(this), { passive: false });
    }
  }

  handleContainerClick(event) {
    const photoCard = event.target.closest('.photo-card');
    if (photoCard) {
      const photoId = parseInt(photoCard.dataset.photoId);
      if (!isNaN(photoId)) {
        // 触发自定义事件，让 index.html 处理
        const customEvent = new CustomEvent('openPhotoModal', { detail: { photoId } });
        document.dispatchEvent(customEvent);
      }
    }
  }

  handleContainerContextMenu(event) {
    const photoCard = event.target.closest('.photo-card');
    if (photoCard) {
      const photoId = parseInt(photoCard.dataset.photoId);
      if (!isNaN(photoId)) {
        event.preventDefault();
        showPhotoContextMenu(event, photoId);
      }
    }
  }

  batchRenderPhotos(photos) {
    perfMonitor.start('batchRenderPhotos');
    this.renderQueue = photos;
    this.processRenderQueue();
    perfMonitor.end('batchRenderPhotos');
  }

  processRenderQueue() {
    if (this.renderQueue.length === 0) return;

    requestAnimationFrame(() => {
      perfMonitor.start('processRenderQueue');
      const batch = this.renderQueue.splice(0, 50);
      this.renderBatch(batch);
      if (this.renderQueue.length > 0) {
        this.processRenderQueue();
      }
      perfMonitor.end('processRenderQueue');
    });
  }

  renderBatch(photos) {
    const container = document.getElementById('photos-grid');
    if (!container) return;

    const fragment = document.createDocumentFragment();
    
    photos.forEach(photo => {
      const element = this.createElement(photo);
      if (element) {
        fragment.appendChild(element);
      }
    });

    container.appendChild(fragment);
  }

  createElement(photo) {
    perfMonitor.start('createElement');
    
    let element = this.itemPool.pop();
    if (!element) {
      element = document.createElement('div');
    }

    element.className = 'photo-card bg-white rounded-lg overflow-hidden shadow-sm cursor-pointer group';
    element.dataset.photoId = photo.id;
    
    const thumbnailPath = photo.thumbnail_path === 'RAF_PLACEHOLDER' || !photo.thumbnail_path ? 
                         (photo.file_path.toLowerCase().endsWith('.raf') ? 
                          'https://via.placeholder.com/400x400?text=RAF+Preview' : 
                          'file://' + photo.file_path) : 
                         'file://' + photo.thumbnail_path;

    element.innerHTML = `
      <div class="aspect-square bg-gray-100 relative overflow-hidden">
        <img data-src="${thumbnailPath}" 
             alt="${photo.file_name}"
             class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
             loading="lazy">
        ${selectedPhotos.has(photo.id) ? '<div class="absolute top-2 left-2 text-white bg-primary rounded-full w-6 h-6 flex items-center justify-center"><i class="fa fa-check text-xs"></i></div>' : ''}
        ${photo.is_favorite ? '<div class="absolute top-2 right-2 text-red-500"><i class="fa fa-heart"></i></div>' : ''}
        ${photo.rating > 0 ? `<div class="absolute top-2 left-2 ${selectedPhotos.has(photo.id) ? 'left-10' : ''} text-yellow-500 text-xs">${'★'.repeat(photo.rating)}</div>` : ''}
      </div>
      <div class="p-3">
        <p class="text-sm font-medium truncate">${photo.file_name}</p>
        <div class="flex items-center justify-between mt-1 text-xs text-gray-500">
          <span>${photo.camera_model || 'Unknown'}</span>
          <span>${photo.film_mode || ''}</span>
        </div>
        <p class="text-xs text-gray-400 mt-1">${formatDate(photo.date_time)}</p>
      </div>
    `;

    const img = element.querySelector('img');
    if (img) {
      this.observer.observe(img);
    }

    perfMonitor.end('createElement');
    return element;
  }

  recycleElement(element) {
    if (element) {
      const img = element.querySelector('img');
      if (img) {
        this.observer.unobserve(img);
      }
      element.innerHTML = '';
      this.itemPool.push(element);
    }
  }

  cleanup() {
    if (this.observer) {
      this.observer.disconnect();
    }
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
    }
    clearTimeout(this.resizeTimeout);
    this.visibleItems.clear();
    this.itemPool = [];
    this.photoCache.clear();
    this.loadingPhotos.clear();
  }
}

let optimizerInstance = null;

function getPerformanceOptimizer() {
  if (!optimizerInstance) {
    optimizerInstance = new PerformanceOptimizer();
    optimizerInstance.init();
  }
  return optimizerInstance;
}

function optimizedRenderPhotos() {
  const optimizer = getPerformanceOptimizer();
  const gridContainer = document.getElementById('photos-grid');
  const listContainer = document.getElementById('photos-list');
  
  if (photos.length === 0) {
    document.getElementById('empty-state').classList.remove('hidden');
    gridContainer.classList.add('hidden');
    listContainer.classList.add('hidden');
    return;
  }
  
  document.getElementById('empty-state').classList.add('hidden');
  
  if (viewMode === 'grid') {
    gridContainer.classList.remove('hidden');
    listContainer.classList.add('hidden');
    
    gridContainer.innerHTML = '';
    
    optimizer.batchRenderPhotos(photos);
  } else {
    gridContainer.classList.add('hidden');
    listContainer.classList.remove('hidden');
    
    listContainer.innerHTML = photos.map(photo => `
      <div class="flex items-center space-x-4 p-3 bg-white rounded-lg shadow-sm hover:shadow-md transition-shadow cursor-pointer" 
           data-photo-id="${photo.id}">
        <div class="w-16 h-16 bg-gray-100 rounded overflow-hidden flex-shrink-0">
          <img data-src="${photo.thumbnail_path === 'RAF_PLACEHOLDER' || !photo.thumbnail_path ? (photo.file_path.toLowerCase().endsWith('.raf') ? 'https://via.placeholder.com/100x100?text=RAF+Preview' : 'file://' + photo.file_path) : 'file://' + photo.thumbnail_path}" 
               alt="" 
               class="w-full h-full object-cover" 
               loading="lazy">
        </div>
        <div class="flex-1 min-w-0">
          <p class="font-medium truncate">${photo.file_name}</p>
          <p class="text-sm text-gray-500">${photo.camera_model || 'Unknown'} · ${photo.film_mode || 'No Film Sim'}</p>
        </div>
        <div class="text-right text-sm text-gray-500">
          <p>${formatDate(photo.date_time)}</p>
          <p>${formatFileSize(photo.file_size)}</p>
        </div>
      </div>
    `).join('');
  }
  
  document.getElementById('status-text').textContent = `共 ${totalPhotos} 张照片，当前显示 ${photos.length} 张`;
}

function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

function throttle(func, limit) {
  let inThrottle;
  return function(...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}
