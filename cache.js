// 简单的内存缓存实现
class Cache {
  constructor() {
    this.cache = new Map();
    this.timers = new Map();
  }

  // 设置缓存
  set(key, value, ttl = 300000) { // 默认5分钟过期
    // 清除旧的定时器
    if (this.timers.has(key)) {
      clearTimeout(this.timers.get(key));
    }

    this.cache.set(key, value);

    // 设置过期定时器
    const timer = setTimeout(() => {
      this.delete(key);
    }, ttl);
    this.timers.set(key, timer);

    return value;
  }

  // 获取缓存
  get(key) {
    return this.cache.get(key);
  }

  // 检查是否存在
  has(key) {
    return this.cache.has(key);
  }

  // 删除缓存
  delete(key) {
    if (this.timers.has(key)) {
      clearTimeout(this.timers.get(key));
      this.timers.delete(key);
    }
    return this.cache.delete(key);
  }

  // 清空缓存
  clear() {
    this.timers.forEach(timer => clearTimeout(timer));
    this.timers.clear();
    this.cache.clear();
  }

  // 获取或设置缓存
  getOrSet(key, factory, ttl = 300000) {
    if (this.has(key)) {
      return this.get(key);
    }
    const value = factory();
    this.set(key, value, ttl);
    return value;
  }
}

module.exports = new Cache();
