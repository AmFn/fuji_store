/**
 * 高性能照片管理器
 * 整合虚拟滚动、懒加载、数据缓存、分页加载
 * 参考：Google Photos、百度网盘、阿里云盘
 */

const { getDataCache } = require('./dataCache');

class PhotoManager {
  constructor(options = {}) {
    this.pageSize = options.pageSize || 50;
    this.preloadPages = options.preloadPages || 2; // 预加载页数
    this.cache = getDataCache({
      staleTime: 10 * 60 * 1000, // 10分钟过期
      cacheTime: 7 * 24 * 60 * 60 * 1000 // 7天清理
    });
    
    // 状态
    this.photos = [];
    this.totalCount = 0;
    this.loadedPages = new Set();
    this.isLoading = false;
    this.hasMore = true;
    
    // 过滤器
    this.filters = {
      directoryId: null,
      fileType: 'all',
      filmMode: '',
      camera: '',
      tagId: null,
      recipeId: null,
      searchQuery: ''
    };
    
    // 排序
    this.sortBy = 'date-desc';
    
    // 事件监听
    this.listeners = new Map();
  }

  /**
   * 初始化
   */
  async init() {
    await this.cache.init();
  }

  /**
   * 设置过滤器
   */
  setFilters(filters) {
    this.filters = { ...this.filters, ...filters };
    this.reset();
  }

  /**
   * 设置排序
   */
  setSort(sortBy) {
    this.sortBy = sortBy;
    this.reset();
  }

  /**
   * 重置状态
   */
  reset() {
    this.photos = [];
    this.loadedPages.clear();
    this.hasMore = true;
    this.emit('reset');
  }

  /**
   * 加载指定页
   */
  async loadPage(page, force = false) {
    if (this.isLoading) return;
    if (!force && this.loadedPages.has(page)) return;
    if (!this.hasMore && page > 1) return;
    
    this.isLoading = true;
    this.emit('loading', { page, isLoading: true });
    
    try {
      const offset = (page - 1) * this.pageSize;
      const cacheKey = this.getCacheKey(page);
      
      // 使用缓存
      const result = await this.cache.get(
        cacheKey,
        () => this.fetchPhotos(offset, this.pageSize),
        { staleTime: 5 * 60 * 1000 }
      );
      
      if (result.photos.length === 0) {
        this.hasMore = false;
      } else {
        // 合并数据
        const startIndex = offset;
        result.photos.forEach((photo, index) => {
          this.photos[startIndex + index] = photo;
        });
        
        this.loadedPages.add(page);
        this.totalCount = result.total;
        
        // 预加载相邻页
        this.preloadAdjacentPages(page);
      }
      
      this.emit('loaded', {
        page,
        photos: result.photos,
        total: result.total,
        hasMore: this.hasMore
      });
      
    } catch (error) {
      console.error('[PhotoManager] Failed to load page:', error);
      this.emit('error', { page, error });
    } finally {
      this.isLoading = false;
      this.emit('loading', { page, isLoading: false });
    }
  }

  /**
   * 获取缓存键
   */
  getCacheKey(page) {
    const filterKey = JSON.stringify(this.filters);
    return `photos_${filterKey}_${this.sortBy}_page_${page}`;
  }

  /**
   * 获取照片数据
   */
  async fetchPhotos(offset, limit) {
    const params = {
      offset,
      limit,
      sortBy: this.sortBy,
      ...this.filters
    };
    
    // 根据过滤器选择不同的 API
    if (this.filters.searchQuery) {
      return window.electronAPI.searchPhotos(this.filters.searchQuery);
    } else if (this.filters.directoryId) {
      return window.electronAPI.getPhotosByDirectory({
        directoryId: this.filters.directoryId,
        limit,
        offset
      });
    } else if (this.filters.tagId) {
      const photos = await window.electronAPI.getPhotosByTag(this.filters.tagId);
      return { photos: photos.slice(offset, offset + limit), total: photos.length };
    } else if (this.filters.recipeId) {
      const photos = await window.electronAPI.getPhotosByRecipe(this.filters.recipeId, limit, offset);
      const count = await window.electronAPI.getRecipePhotoCount(this.filters.recipeId);
      return { photos, total: count };
    } else {
      return window.electronAPI.getAllPhotos({
        limit,
        offset,
        fileType: this.filters.fileType
      });
    }
  }

  /**
   * 预加载相邻页
   */
  preloadAdjacentPages(currentPage) {
    for (let i = 1; i <= this.preloadPages; i++) {
      const nextPage = currentPage + i;
      const prevPage = currentPage - i;
      
      if (nextPage > 0 && !this.loadedPages.has(nextPage)) {
        this.loadPage(nextPage).catch(() => {});
      }
      
      if (prevPage > 0 && !this.loadedPages.has(prevPage)) {
        this.loadPage(prevPage).catch(() => {});
      }
    }
  }

  /**
   * 获取可见范围的照片
   */
  getVisiblePhotos(startIndex, endIndex) {
    const photos = [];
    
    for (let i = startIndex; i < endIndex && i < this.photos.length; i++) {
      if (this.photos[i]) {
        photos.push({ ...this.photos[i], index: i });
      } else {
        // 数据未加载，触发加载
        const page = Math.floor(i / this.pageSize) + 1;
        this.loadPage(page).catch(() => {});
      }
    }
    
    return photos;
  }

  /**
   * 刷新数据
   */
  async refresh() {
    // 清除相关缓存
    for (const page of this.loadedPages) {
      this.cache.invalidate(this.getCacheKey(page));
    }
    
    this.reset();
    await this.loadPage(1, true);
  }

  /**
   * 获取照片详情
   */
  async getPhotoDetail(photoId) {
    const cacheKey = `photo_detail_${photoId}`;
    
    return this.cache.get(
      cacheKey,
      async () => {
        // 从已加载的数据中查找
        const photo = this.photos.find(p => p.id === photoId);
        if (photo) return photo;
        
        // 否则从服务器获取
        // 这里需要添加 getPhotoById API
        return null;
      },
      { staleTime: 30 * 60 * 1000 } // 30分钟过期
    );
  }

  /**
   * 更新照片
   */
  updatePhoto(photoId, updates) {
    const index = this.photos.findIndex(p => p.id === photoId);
    if (index !== -1) {
      this.photos[index] = { ...this.photos[index], ...updates };
      this.emit('photoUpdated', { photoId, updates, index });
    }
  }

  /**
   * 删除照片
   */
  removePhoto(photoId) {
    const index = this.photos.findIndex(p => p.id === photoId);
    if (index !== -1) {
      this.photos.splice(index, 1);
      this.totalCount--;
      this.emit('photoRemoved', { photoId, index });
    }
  }

  /**
   * 获取统计
   */
  getStats() {
    return {
      totalCount: this.totalCount,
      loadedCount: this.photos.filter(p => p).length,
      loadedPages: this.loadedPages.size,
      isLoading: this.isLoading,
      hasMore: this.hasMore,
      cacheStats: this.cache.getStats()
    };
  }

  /**
   * 事件监听
   */
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
    
    // 返回取消订阅函数
    return () => {
      this.listeners.get(event)?.delete(callback);
    };
  }

  /**
   * 触发事件
   */
  emit(event, data) {
    this.listeners.get(event)?.forEach(callback => {
      try {
        callback(data);
      } catch (error) {
        console.error('[PhotoManager] Event handler error:', error);
      }
    });
  }

  /**
   * 销毁
   */
  destroy() {
    this.listeners.clear();
    this.photos = [];
    this.loadedPages.clear();
  }
}

module.exports = { PhotoManager };
