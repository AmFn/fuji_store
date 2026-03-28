const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // 窗口控制
  windowControl: (action) => ipcRenderer.invoke('window-control', action),
  
  // 目录管理
  selectDirectory: () => ipcRenderer.invoke('select-directory'),
  getDirectories: () => ipcRenderer.invoke('get-directories'),
  deleteDirectory: (directoryId) => ipcRenderer.invoke('delete-directory', directoryId),
  scanDirectory: (directoryId) => ipcRenderer.invoke('scan-directory', directoryId),
  
  // 照片管理
  getPhotosByDirectory: (params) => ipcRenderer.invoke('get-photos-by-directory', params),
  getAllPhotos: (params) => ipcRenderer.invoke('get-all-photos', params),
  getTimeline: () => ipcRenderer.invoke('get-timeline'),
  searchPhotos: (query) => ipcRenderer.invoke('search-photos', query),
  getPhotosByFilmMode: (filmMode) => ipcRenderer.invoke('get-photos-by-film-mode', filmMode),
  getPhotosByTag: (tagId) => ipcRenderer.invoke('get-photos-by-tag', tagId),
  getHiddenPhotos: () => ipcRenderer.invoke('get-hidden-photos'),
  getFavoritePhotos: () => ipcRenderer.invoke('get-favorite-photos'),
  
  // 照片操作
  toggleFavorite: (photoId) => ipcRenderer.invoke('toggle-favorite', photoId),
  updateRating: (photoId, rating) => ipcRenderer.invoke('update-rating', { photoId, rating }),
  toggleHidden: (photoId) => ipcRenderer.invoke('toggle-hidden', photoId),
  restoreHiddenPhoto: (photoId) => ipcRenderer.invoke('restore-hidden-photo', photoId),
  updateStoredPath: (photoId, storedPath) => ipcRenderer.invoke('update-stored-path', { photoId, storedPath }),
  storePhoto: (photoId, originalPath) => ipcRenderer.invoke('store-photo', { photoId, originalPath }),
  deleteStoredPhoto: (photoId, storedPath) => ipcRenderer.invoke('delete-stored-photo', { photoId, storedPath }),
  
  // 标签管理
  addTag: (name, color) => ipcRenderer.invoke('add-tag', { name, color }),
  getTags: () => ipcRenderer.invoke('get-tags'),
  deleteTag: (tagId) => ipcRenderer.invoke('delete-tag', tagId),
  addPhotoTag: (photoId, tagId) => ipcRenderer.invoke('add-photo-tag', { photoId, tagId }),
  removePhotoTag: (photoId, tagId) => ipcRenderer.invoke('remove-photo-tag', { photoId, tagId }),
  getPhotoTags: (photoId) => ipcRenderer.invoke('get-photo-tags', photoId),
  
  // 批量操作
  batchAddTags: (photoIds, tagId) => ipcRenderer.invoke('batch-add-tags', { photoIds, tagId }),
  batchToggleFavorite: (photoIds) => ipcRenderer.invoke('batch-toggle-favorite', photoIds),
  batchToggleHidden: (photoIds) => ipcRenderer.invoke('batch-toggle-hidden', photoIds),
  
  // 统计
  getStatistics: () => ipcRenderer.invoke('get-statistics'),
  getFilmModeStats: () => ipcRenderer.invoke('get-film-mode-stats'),
  
  // 设置
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  selectStoragePath: () => ipcRenderer.invoke('select-storage-path'),
  clearThumbnailCache: () => ipcRenderer.invoke('clear-thumbnail-cache'),
  generateThumbnail: (filePath) => ipcRenderer.invoke('generate-thumbnail', filePath),
  regenerateThumbnails: (directoryId) => ipcRenderer.invoke('regenerate-thumbnails', directoryId),
  
  // 配方管理
  createRecipe: (recipeData) => ipcRenderer.invoke('create-recipe', recipeData),
  updateRecipe: (recipeId, recipeData) => ipcRenderer.invoke('update-recipe', { recipeId, recipeData }),
  deleteRecipe: (recipeId) => ipcRenderer.invoke('delete-recipe', recipeId),
  getAllRecipes: () => ipcRenderer.invoke('get-all-recipes'),
  getRecipeById: (recipeId) => ipcRenderer.invoke('get-recipe-by-id', recipeId),
  recognizeRecipeFromPhoto: (photoId) => ipcRenderer.invoke('recognize-recipe-from-photo', photoId),
  addPhotoToRecipe: (photoId, recipeId) => ipcRenderer.invoke('add-photo-to-recipe', { photoId, recipeId }),
  removePhotoFromRecipe: (photoId, recipeId) => ipcRenderer.invoke('remove-photo-from-recipe', { photoId, recipeId }),
  getPhotosByRecipe: (recipeId, limit, offset) => ipcRenderer.invoke('get-photos-by-recipe', { recipeId, limit, offset }),
  getPhotoRecipes: (photoId) => ipcRenderer.invoke('get-photo-recipes', photoId),
  toggleRecipeFavorite: (recipeId) => ipcRenderer.invoke('toggle-recipe-favorite', recipeId),
  searchRecipes: (query) => ipcRenderer.invoke('search-recipes', query),
  
  // 事件监听
  onScanProgress: (callback) => ipcRenderer.on('scan-progress', (event, data) => callback(data)),
  onRegenerateProgress: (callback) => ipcRenderer.on('regenerate-progress', (event, data) => callback(data))
});
