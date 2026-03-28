/**
 * 高性能数据缓存层
 * 参考：React Query、SWR、Apollo Client
 * 核心特性：内存缓存、IndexedDB持久化、智能刷新、请求去重
 */

const CACHE_VERSION = '1.0.0';
const DB_NAME = 'FujiStoreCache';
const DB_VERSION = 1;
const STORE_NAME = 'cache';

class DataCache {
  constructor(options = {}) {
    this.memoryCache = new Map();
    this.db = null;
    this.isReady = false;
    
    // 默认配置
    this.config = {
      staleTime: 5 * 60 * 1000, // 5分钟后数据过期
      cacheTime: 24 * 60 * 60 * 1000, // 24小时后清理缓存
      retryCount: 3,
      retryDelay: 1000,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      ...options
    };
    
    // 请求去重
    this.pendingRequests = new Map();
    
    // 订阅者
    this.subscribers = new Map();
    
    // 垃圾回收定时器
    this.gcTimer = null;
    
    this.init();
  }

  async init() {
    try {
      await this.initIndexedDB();
      this.startGC();
      this.setupEventListeners();
      this.isReady = true;
      console.log('[DataCache] Initialized successfully');
    } catch (error) {
      console.error('[DataCache] Failed to initialize:', error);
      this.isReady = false;
    }
  }

  /**
   * 初始化 IndexedDB
   */
  initIndexedDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('timestamp', 'timestamp', { unique: false });
          store.createIndex('version', 'version', { unique: false });
        }
      };
    });
  }

  /**
   * 设置事件监听
   */
  setupEventListeners() {
    // 页面重新获得焦点时刷新数据
    if (this.config.refetchOnWindowFocus) {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          this.refetchStaleQueries();
        }
      });
    }
    
    // 网络恢复时刷新数据
    if (this.config.refetchOnReconnect) {
      window.addEventListener('online', () => {
        this.refetchStaleQueries();
      });
    }
  }

  /**
   * 获取缓存键
   */
  getCacheKey(queryKey) {
    if (typeof queryKey === 'string') return queryKey;
    if (Array.isArray(queryKey)) return queryKey.join('_');
    return JSON.stringify(queryKey);
  }

  /**
   * 获取数据（带缓存）
   */
  async get(queryKey, fetcher, options = {}) {
    const key = this.getCacheKey(queryKey);
    const config = { ...this.config, ...options };
    
    // 检查内存缓存
    const cached = this.memoryCache.get(key);
    const now = Date.now();
    
    if (cached) {
      // 检查是否过期
      const isStale = now - cached.timestamp > config.staleTime;
      
      if (!isStale) {
        // 数据新鲜，直接返回
        return cached.data;
      }
      
      // 数据过期，后台刷新
      this.backgroundFetch(key, fetcher, config);
      return cached.data;
    }
    
    // 检查 IndexedDB
    const persisted = await this.getFromIndexedDB(key);
    if (persisted) {
      this.memoryCache.set(key, persisted);
      
      const isStale = now - persisted.timestamp > config.staleTime;
      if (!isStale) {
        return persisted.data;
      }
      
      // 数据过期，后台刷新
      this.backgroundFetch(key, fetcher, config);
      return persisted.data;
    }
    
    // 没有缓存，执行请求
    return this.fetchWithDedup(key, fetcher, config);
  }

  /**
   * 请求去重
   */
  async fetchWithDedup(key, fetcher, config) {
    // 检查是否有进行中的相同请求
    if (this.pendingRequests.has(key)) {
      return this.pendingRequests.get(key);
    }
    
    // 创建新请求
    const promise = this.executeFetch(key, fetcher, config);
    this.pendingRequests.set(key, promise);
    
    try {
      const result = await promise;
      return result;
    } finally {
      this.pendingRequests.delete(key);
    }
  }

  /**
   * 执行请求
   */
  async executeFetch(key, fetcher, config) {
    let lastError;
    
    for (let attempt = 0; attempt <= config.retryCount; attempt++) {
      try {
        const data = await fetcher();
        
        // 缓存数据
        const cacheEntry = {
          key,
          data,
          timestamp: Date.now(),
          version: CACHE_VERSION
        };
        
        this.memoryCache.set(key, cacheEntry);
        await this.setToIndexedDB(cacheEntry);
        
        // 通知订阅者
        this.notifySubscribers(key, data);
        
        return data;
      } catch (error) {
        lastError = error;
        
        if (attempt < config.retryCount) {
          // 等待后重试
          await this.delay(config.retryDelay * Math.pow(2, attempt));
        }
      }
    }
    
    throw lastError;
  }

  /**
   * 后台刷新
   */
  async backgroundFetch(key, fetcher, config) {
    try {
      await this.fetchWithDedup(key, fetcher, config);
    } catch (error) {
      console.error('[DataCache] Background fetch failed:', error);
    }
  }

  /**
   * 强制刷新
   */
  async refetch(queryKey, fetcher, options = {}) {
    const key = this.getCacheKey(queryKey);
    this.invalidate(key);
    return this.get(queryKey, fetcher, options);
  }

  /**
   * 使缓存失效
   */
  invalidate(queryKey) {
    const key = this.getCacheKey(queryKey);
    this.memoryCache.delete(key);
    this.deleteFromIndexedDB(key);
  }

  /**
   * 使所有缓存失效
   */
  invalidateAll() {
    this.memoryCache.clear();
    this.clearIndexedDB();
  }

  /**
   * 设置数据（乐观更新）
   */
  set(queryKey, data) {
    const key = this.getCacheKey(queryKey);
    const cacheEntry = {
      key,
      data,
      timestamp: Date.now(),
      version: CACHE_VERSION
    };
    
    this.memoryCache.set(key, cacheEntry);
    this.setToIndexedDB(cacheEntry);
    this.notifySubscribers(key, data);
  }

  /**
   * 订阅数据变化
   */
  subscribe(queryKey, callback) {
    const key = this.getCacheKey(queryKey);
    
    if (!this.subscribers.has(key)) {
      this.subscribers.set(key, new Set());
    }
    
    this.subscribers.get(key).add(callback);
    
    // 返回取消订阅函数
    return () => {
      const subs = this.subscribers.get(key);
      if (subs) {
        subs.delete(callback);
        if (subs.size === 0) {
          this.subscribers.delete(key);
        }
      }
    };
  }

  /**
   * 通知订阅者
   */
  notifySubscribers(key, data) {
    const subs = this.subscribers.get(key);
    if (subs) {
      subs.forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error('[DataCache] Subscriber error:', error);
        }
      });
    }
  }

  /**
   * 刷新过期查询
   */
  refetchStaleQueries() {
    const now = Date.now();
    
    for (const [key, entry] of this.memoryCache) {
      if (now - entry.timestamp > this.config.staleTime) {
        // 触发刷新事件，由调用方处理
        this.notifySubscribers(key + '_stale', entry.data);
      }
    }
  }

  /**
   * IndexedDB 操作
   */
  getFromIndexedDB(key) {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        resolve(null);
        return;
      }
      
      const transaction = this.db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);
      
      request.onsuccess = () => {
        const result = request.result;
        if (result && result.version === CACHE_VERSION) {
          resolve(result);
        } else {
          resolve(null);
        }
      };
      
      request.onerror = () => reject(request.error);
    });
  }

  setToIndexedDB(entry) {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        resolve();
        return;
      }
      
      const transaction = this.db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put(entry);
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  deleteFromIndexedDB(key) {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        resolve();
        return;
      }
      
      const transaction = this.db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(key);
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  clearIndexedDB() {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        resolve();
        return;
      }
      
      const transaction = this.db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.clear();
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * 垃圾回收
   */
  startGC() {
    this.gcTimer = setInterval(() => {
      this.gc();
    }, 60 * 1000); // 每分钟执行一次
  }

  gc() {
    const now = Date.now();
    const keysToDelete = [];
    
    // 清理内存缓存
    for (const [key, entry] of this.memoryCache) {
      if (now - entry.timestamp > this.config.cacheTime) {
        keysToDelete.push(key);
      }
    }
    
    keysToDelete.forEach(key => this.memoryCache.delete(key));
    
    // 清理 IndexedDB（异步）
    if (this.db) {
      const transaction = this.db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const index = store.index('timestamp');
      
      const cutoff = now - this.config.cacheTime;
      const range = IDBKeyRange.upperBound(cutoff);
      
      const request = index.openCursor(range);
      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
    }
  }

  /**
   * 延迟函数
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 获取缓存统计
   */
  getStats() {
    return {
      memoryCacheSize: this.memoryCache.size,
      pendingRequests: this.pendingRequests.size,
      subscribers: this.subscribers.size,
      isReady: this.isReady
    };
  }

  /**
   * 销毁
   */
  destroy() {
    if (this.gcTimer) {
      clearInterval(this.gcTimer);
    }
    
    this.memoryCache.clear();
    this.pendingRequests.clear();
    this.subscribers.clear();
    
    if (this.db) {
      this.db.close();
    }
  }
}

// 单例模式
let instance = null;

function getDataCache(options) {
  if (!instance) {
    instance = new DataCache(options);
  }
  return instance;
}

module.exports = { DataCache, getDataCache };
