const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs-extra');
const PhotoDatabase = require('./database');
const FujifilmParser = require('./fujifilmParser');

// 确保存储目录存在
function ensureStorageDirectory() {
  // 确保照片存储目录存在
  if (!fs.existsSync(settings.storagePath)) {
    fs.mkdirSync(settings.storagePath, { recursive: true });
  }
  
  // 确保缓存目录存在
  if (!fs.existsSync(settings.cachePath)) {
    fs.mkdirSync(settings.cachePath, { recursive: true });
  }
  
  // 确保数据目录存在
  if (!fs.existsSync(settings.databasePath)) {
    fs.mkdirSync(settings.databasePath, { recursive: true });
  }
}

let mainWindow;
let db;
let fujiParser;

// 默认设置
let settings = {
  scanSubdirectories: true,
  includeRafFiles: true,
  concurrencyLimit: 5,
  showMetadata: true,
  // 可配置的路径
  storagePath: path.join(app.getAppPath(), 'photos'), // 默认使用当前安装路径
  cachePath: path.join(app.getAppPath(), 'cache'), // 默认使用当前安装路径
  databasePath: path.join(app.getAppPath(), 'data') // 默认使用当前安装路径
};

// 加载设置
function loadSettings() {
  const settingsPath = path.join(app.getPath('userData'), 'settings.json');
  if (fs.existsSync(settingsPath)) {
    try {
      const savedSettings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      settings = { ...settings, ...savedSettings };
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  }
}

// 保存设置
function saveSettings(newSettings) {
  settings = { ...settings, ...newSettings };
  const settingsPath = path.join(app.getPath('userData'), 'settings.json');
  try {
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
    return true;
  } catch (error) {
    console.error('Error saving settings:', error);
    return false;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    frame: false, // 无边框窗口
    titleBarStyle: 'hidden', // 隐藏标题栏
    title: 'Fuji Store',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    },
    icon: path.join(__dirname, 'assets', 'icon.png')
  });

  mainWindow.loadFile('index.html');

  // 自动打开开发者工具
  mainWindow.webContents.openDevTools();

  // 窗口控制事件
  ipcMain.on('window-minimize', () => {
    mainWindow.minimize();
  });

  ipcMain.on('window-maximize', () => {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });

  ipcMain.on('window-close', () => {
    mainWindow.close();
  });

  mainWindow.on('closed', function () {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  ensureStorageDirectory();
  loadSettings();
  console.log('App user data path:', app.getPath('userData'));
  console.log('Storage path:', settings.storagePath);
  console.log('Cache path:', settings.cachePath);
  console.log('Database path:', settings.databasePath);
  db = new PhotoDatabase(settings.databasePath);
  fujiParser = new FujifilmParser();
  createWindow();
});

app.on('window-all-closed', function () {
  if (fujiParser) {
    fujiParser.close().catch(console.error);
  }
  if (db) {
    db.close().catch(console.error);
  }
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', function () {
  if (mainWindow === null) createWindow();
});

// IPC 事件处理

// 窗口控制
ipcMain.handle('window-control', async (event, action) => {
  switch (action) {
    case 'minimize':
      mainWindow.minimize();
      break;
    case 'maximize':
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
      } else {
        mainWindow.maximize();
      }
      break;
    case 'close':
      mainWindow.close();
      break;
  }
});

// 选择目录并添加到数据库
ipcMain.handle('select-directory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  
  if (result.filePaths[0]) {
    const dirPath = result.filePaths[0];
    const dirName = path.basename(dirPath);
    
    // 添加到数据库
    const dirRecord = await db.addDirectory(dirPath, dirName);
        return { path: dirPath, id: dirRecord.id, name: dirName };
  }
  return null;
});

// 获取所有目录
ipcMain.handle('get-directories', async () => {
  return await db.getDirectoryTree();
});

// 删除目录
ipcMain.handle('delete-directory', async (event, directoryId) => {
  try {
    await db.deleteDirectory(directoryId);
    return { success: true };
  } catch (error) {
    console.error('Error deleting directory:', error);
    return { success: false, error: error.message };
  }
});

// 扫描目录中的照片
ipcMain.handle('scan-directory', async (event, directoryId) => {
  try {
    const directories = await db.getAllDirectories();
    const directory = directories.find(d => d.id === directoryId);
    
    if (!directory) {
      throw new Error('Directory not found');
    }

    // 扫描文件
    const files = await scanFiles(directory.path);
    const totalFiles = files.length;
    
    // 分批处理
    const concurrencyLimit = settings.concurrencyLimit || 5;
    let processedCount = 0;
    let newFilesCount = 0;
    
    for (let i = 0; i < totalFiles; i += concurrencyLimit) {
      const batch = files.slice(i, i + concurrencyLimit);
      
      await Promise.all(batch.map(async (filePath) => {
        try {
          // 检查文件是否已经存在于数据库中
          const existingPhoto = await db.getPhotoByFilePath(filePath);
          if (existingPhoto) {
            // 文件已经存在，跳过
            return;
          }
          
          const stats = await fs.stat(filePath);
          const ext = path.extname(filePath).toLowerCase();
          
          // 解析照片
          let photoData = {};
          try {
            photoData = await fujiParser.parsePhoto(filePath);
          } catch (parseError) {
            console.log('Parse error for', filePath, ':', parseError.message);
          }
          
          // 拷贝文件到存储目录
          const fileName = path.basename(filePath);
          const storedPath = path.join(settings.storagePath, fileName);
          await fs.copy(filePath, storedPath);
          
          // 生成缩略图
          let thumbnailPath = null;
          try {
            const isRaf = ext.toLowerCase() === '.raf';
            if (isRaf) {
              // RAF 文件使用占位符
              console.log(`[THUMBNAIL] Using placeholder for RAF file: ${fileName}`);
              thumbnailPath = 'RAF_PLACEHOLDER';
            } else {
              const sharp = require('sharp');
              thumbnailPath = path.join(settings.cachePath, `thumb_${fileName}`);
              await sharp(filePath)
                .rotate() // 保留 EXIF 方向信息
                .resize(400, 400, { fit: 'inside' })
                .jpeg({ quality: 70 })
                .toFile(thumbnailPath);
            }
          } catch (error) {
            console.error('Error generating thumbnail:', error);
            // 如果生成失败，检查是否是 RAF 文件
            if (ext.toLowerCase() === '.raf') {
              console.log(`[THUMBNAIL] Using placeholder for RAF file (error): ${fileName}`);
              thumbnailPath = 'RAF_PLACEHOLDER';
            }
          }
          
          // 准备数据库记录
          const dbRecord = {
            directory_id: directoryId,
            file_path: filePath, // 源文件路径
            stored_path: storedPath, // 存储的文件路径
            thumbnail_path: thumbnailPath, // 缩略图路径
            file_name: fileName,
            file_size: stats.size,
            file_type: ext,
            camera_model: photoData.cameraModel || null,
            lens_model: photoData.lensModel || null,
            date_time: photoData.dateTime || null,
            exposure_time: photoData.exposureTime || null,
            f_number: photoData.fNumber || null,
            iso: photoData.iso || null,
            focal_length: photoData.focalLength || null,
            image_width: photoData.imageWidth || null,
            image_height: photoData.imageHeight || null,
            film_mode: photoData.filmMode || null,
            white_balance: photoData.whiteBalance || null,
            dynamic_range: photoData.dynamicRange || null,
            sharpness: photoData.sharpness || null,
            saturation: photoData.saturation || null,
            contrast: photoData.contrast || null,
            clarity: photoData.clarity || null,
            flash_mode: photoData.flashMode || null,
            picture_mode: photoData.pictureMode || null,
            shadow_tone: photoData.shadowTone || null,
            highlight_tone: photoData.highlightTone || null,
            noise_reduction: photoData.noiseReduction || null,
            grain_effect: photoData.grainEffect || null,
            full_metadata: photoData
          };
          
          // 保存到数据库
          await db.addPhoto(dbRecord);
          
          newFilesCount++;
          
        } catch (error) {
          console.error('Error processing file:', filePath, error);
        }
      }));
      
      processedCount += batch.length;
      
      // 发送进度更新
      const progress = Math.round((processedCount / totalFiles) * 100);
      event.sender.send('scan-progress', {
        directoryId,
        progress,
        processed: processedCount,
        total: totalFiles,
        newFiles: newFilesCount
      });
    }
    
    // 更新目录的照片数量
    await db.updateDirectoryPhotoCount(directoryId);
    
    return { success: true, processed: processedCount, newFiles: newFilesCount };
    
  } catch (error) {
    console.error('Error scanning directory:', error);
    return { success: false, error: error.message };
  }
});

// 获取目录下的照片
ipcMain.handle('get-photos-by-directory', async (event, { directoryId, limit = 50, offset = 0 }) => {
  return await db.getPhotosByDirectory(directoryId, limit, offset);
});

// 获取所有照片
ipcMain.handle('get-all-photos', async (event, { limit = 1000, offset = 0, fileType = 'all' }) => {
  let photos, total;
  if (fileType === 'all') {
    photos = await db.getAllPhotos(limit, offset);
    total = await db.getTotalPhotos();
  } else {
    photos = await db.getPhotosByFileType(fileType, limit, offset);
    total = await db.getTotalPhotosByFileType(fileType);
  }
  return { photos, total };
});

// 获取时间线数据
ipcMain.handle('get-timeline', async () => {
  const photos = await db.getAllPhotos(10000, 0);
  const timeline = {};
  
  photos.forEach(photo => {
    if (photo.date_time) {
      try {
        const date = new Date(photo.date_time);
        // 检查日期是否有效
        if (!isNaN(date.getTime())) {
          const dateKey = date.toISOString().split('T')[0];
          
          if (!timeline[dateKey]) {
            timeline[dateKey] = {
              date: dateKey,
              photos: [],
              count: 0
            };
          }
          
          timeline[dateKey].photos.push(photo);
          timeline[dateKey].count++;
        }
      } catch (error) {
        console.error('Error processing date for photo:', photo.file_name, error);
      }
    }
  });
  
  // 转换为数组并按日期排序
  return Object.values(timeline).sort((a, b) => 
    new Date(b.date) - new Date(a.date)
  );
});

// 搜索照片
ipcMain.handle('search-photos', async (event, query) => {
  return await db.searchPhotos(query);
});

// 按胶片模拟筛选
ipcMain.handle('get-photos-by-film-mode', async (event, filmMode) => {
  return await db.getPhotosByFilmMode(filmMode);
});

// 获取统计信息
ipcMain.handle('get-statistics', async () => {
  return await db.getStatistics();
});

// 获取胶片模拟统计
ipcMain.handle('get-film-mode-stats', async () => {
  return await db.getFilmModeStats();
});

// 收藏照片
ipcMain.handle('toggle-favorite', async (event, photoId) => {
  return await db.toggleFavorite(photoId);
});

// 更新照片评分
ipcMain.handle('update-rating', async (event, { photoId, rating }) => {
  await db.updateRating(photoId, rating);
  return { success: true };
});

// 标签管理
ipcMain.handle('add-tag', async (event, { name, color }) => {
  return await db.addTag(name, color);
});

ipcMain.handle('get-tags', async () => {
  return await db.getTags();
});

ipcMain.handle('delete-tag', async (event, tagId) => {
  return await db.deleteTag(tagId);
});

// 照片标签关联
ipcMain.handle('add-photo-tag', async (event, { photoId, tagId }) => {
  return await db.addPhotoTag(photoId, tagId);
});

ipcMain.handle('remove-photo-tag', async (event, { photoId, tagId }) => {
  return await db.removePhotoTag(photoId, tagId);
});

ipcMain.handle('get-photo-tags', async (event, photoId) => {
  return await db.getPhotoTags(photoId);
});

ipcMain.handle('get-photos-by-tag', async (event, tagId) => {
  return await db.getPhotosByTag(tagId);
});

// 批量操作
ipcMain.handle('batch-add-tags', async (event, { photoIds, tagId }) => {
  return await db.batchAddTags(photoIds, tagId);
});

ipcMain.handle('batch-toggle-favorite', async (event, photoIds) => {
  return await db.batchToggleFavorite(photoIds);
});

ipcMain.handle('batch-toggle-hidden', async (event, photoIds) => {
  return await db.batchToggleHidden(photoIds);
});

// 照片管理
ipcMain.handle('update-stored-path', async (event, { photoId, storedPath }) => {
  return await db.updateStoredPath(photoId, storedPath);
});

ipcMain.handle('toggle-hidden', async (event, photoId) => {
  return await db.toggleHidden(photoId);
});

ipcMain.handle('get-hidden-photos', async () => {
  return await db.getHiddenPhotos();
});

ipcMain.handle('get-favorite-photos', async () => {
  return await db.getFavoritePhotos();
});

ipcMain.handle('restore-hidden-photo', async (event, photoId) => {
  return await db.restoreHiddenPhoto(photoId);
});

// 照片存储
ipcMain.handle('store-photo', async (event, { photoId, originalPath }) => {
  try {
    ensureStorageDirectory();
    
    const fileName = path.basename(originalPath);
    const storedPath = path.join(settings.storagePath, fileName);
    
    // 拷贝照片到存储目录
    await fs.copy(originalPath, storedPath);
    
    // 更新数据库中的存储路径
    await db.updateStoredPath(photoId, storedPath);
    
    return { success: true, storedPath };
  } catch (error) {
    console.error('Error storing photo:', error);
    return { success: false, error: error.message };
  }
});

// 删除存储的照片
ipcMain.handle('delete-stored-photo', async (event, { photoId, storedPath }) => {
  try {
    if (storedPath && fs.existsSync(storedPath)) {
      await fs.unlink(storedPath);
    }
    
    // 更新数据库中的存储路径
    await db.updateStoredPath(photoId, null);
    
    return { success: true };
  } catch (error) {
    console.error('Error deleting stored photo:', error);
    return { success: false, error: error.message };
  }
});

// 保存设置
ipcMain.handle('save-settings', async (event, newSettings) => {
  return saveSettings(newSettings);
});

// 获取设置
ipcMain.handle('get-settings', async () => {
  return settings;
});

// ==================== 配方管理 IPC 处理程序 ====================

// 创建配方
ipcMain.handle('create-recipe', async (event, recipeData) => {
  try {
    const result = await db.createRecipe(recipeData);
    return { success: true, recipeId: result.id };
  } catch (error) {
    console.error('Error creating recipe:', error);
    throw error;
  }
});

// 更新配方
ipcMain.handle('update-recipe', async (event, { recipeId, recipeData }) => {
  try {
    await db.updateRecipe(recipeId, recipeData);
    return { success: true };
  } catch (error) {
    console.error('Error updating recipe:', error);
    throw error;
  }
});

// 删除配方
ipcMain.handle('delete-recipe', async (event, recipeId) => {
  try {
    await db.deleteRecipe(recipeId);
    return { success: true };
  } catch (error) {
    console.error('Error deleting recipe:', error);
    throw error;
  }
});

// 获取所有配方
ipcMain.handle('get-all-recipes', async () => {
  try {
    return await db.getAllRecipes();
  } catch (error) {
    console.error('Error getting all recipes:', error);
    throw error;
  }
});

// 获取配方详情
ipcMain.handle('get-recipe-by-id', async (event, recipeId) => {
  try {
    return await db.getRecipeById(recipeId);
  } catch (error) {
    console.error('Error getting recipe by id:', error);
    throw error;
  }
});

// 从照片识别配方
ipcMain.handle('recognize-recipe-from-photo', async (event, photoId) => {
  try {
    return await db.recognizeRecipeFromPhoto(photoId);
  } catch (error) {
    console.error('Error recognizing recipe from photo:', error);
    throw error;
  }
});

// 添加照片到配方
ipcMain.handle('add-photo-to-recipe', async (event, { photoId, recipeId }) => {
  try {
    await db.addPhotoToRecipe(photoId, recipeId);
    return { success: true };
  } catch (error) {
    console.error('Error adding photo to recipe:', error);
    throw error;
  }
});

// 从配方移除照片
ipcMain.handle('remove-photo-from-recipe', async (event, { photoId, recipeId }) => {
  try {
    await db.removePhotoFromRecipe(photoId, recipeId);
    return { success: true };
  } catch (error) {
    console.error('Error removing photo from recipe:', error);
    throw error;
  }
});

// 获取配方的照片
ipcMain.handle('get-photos-by-recipe', async (event, { recipeId, limit = 1000, offset = 0 }) => {
  try {
    return await db.getPhotosByRecipe(recipeId, limit, offset);
  } catch (error) {
    console.error('Error getting photos by recipe:', error);
    throw error;
  }
});

// 获取照片的配方
ipcMain.handle('get-photo-recipes', async (event, photoId) => {
  try {
    return await db.getPhotoRecipes(photoId);
  } catch (error) {
    console.error('Error getting photo recipes:', error);
    throw error;
  }
});

// 切换配方收藏状态
ipcMain.handle('toggle-recipe-favorite', async (event, recipeId) => {
  try {
    return await db.toggleRecipeFavorite(recipeId);
  } catch (error) {
    console.error('Error toggling recipe favorite:', error);
    throw error;
  }
});

// 搜索配方
ipcMain.handle('search-recipes', async (event, query) => {
  try {
    return await db.searchRecipes(query);
  } catch (error) {
    console.error('Error searching recipes:', error);
    throw error;
  }
});

// 选择存储路径
ipcMain.handle('select-storage-path', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: '选择存储路径'
    });
    
    if (!result.canceled && result.filePaths.length > 0) {
      const newPath = result.filePaths[0];
      settings.storagePath = newPath;
      settings.cachePath = path.join(newPath, 'cache');
      settings.databasePath = path.join(newPath, 'data');
      saveSettings(settings);
      ensureStorageDirectory();
      return { success: true, path: newPath };
    }
    return { success: false };
  } catch (error) {
    console.error('Error selecting storage path:', error);
    throw error;
  }
});

// 清除缩略图缓存
ipcMain.handle('clear-thumbnail-cache', async () => {
  try {
    if (fs.existsSync(settings.cachePath)) {
      const files = await fs.readdir(settings.cachePath);
      for (const file of files) {
        await fs.remove(path.join(settings.cachePath, file));
      }
    }
    return { success: true };
  } catch (error) {
    console.error('Error clearing thumbnail cache:', error);
    throw error;
  }
});

// 生成缩略图
ipcMain.handle('generate-thumbnail', async (event, filePath) => {
  try {
    console.log(`[THUMBNAIL] Generating for: ${filePath}`);
    const fileName = path.basename(filePath);
    const ext = path.extname(filePath).toLowerCase();
    
    // 检查是否是 RAF 文件
    if (ext === '.raf') {
      console.log(`[THUMBNAIL] Using placeholder for RAF file: ${fileName}`);
      return { success: true, thumbnailPath: 'RAF_PLACEHOLDER' };
    }
    
    const sharp = require('sharp');
    const thumbnailPath = path.join(settings.cachePath, `thumb_${fileName}`);
    
    // 确保缓存目录存在
    ensureStorageDirectory();
    
    await sharp(filePath)
      .rotate() // 保留 EXIF 方向信息
      .resize(400, 400, { fit: 'inside' })
      .jpeg({ quality: 70 })
      .toFile(thumbnailPath);
    
    console.log(`[THUMBNAIL] Generated at: ${thumbnailPath}`);
    return { success: true, thumbnailPath };
  } catch (error) {
    console.error('Error generating thumbnail:', error);
    // 检查是否是 RAF 文件
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.raf') {
      console.log(`[THUMBNAIL] Using placeholder for RAF file (error): ${path.basename(filePath)}`);
      return { success: true, thumbnailPath: 'RAF_PLACEHOLDER' };
    }
    return { success: false, error: error.message };
  }
});

// 重新生成目录缩略图
ipcMain.handle('regenerate-thumbnails', async (event, directoryId) => {
  try {
    console.log(`[REGENERATE] Starting thumbnail regeneration for directory: ${directoryId}`);
    
    // 获取目录下所有照片
    const photos = await db.getAllPhotosByDirectory(directoryId);
    console.log(`[REGENERATE] Found ${photos.length} photos`);
    
    const sharp = require('sharp');
    const results = {
      success: 0,
      failed: 0,
      total: photos.length
    };
    
    // 分批处理，每批5个
    const batchSize = 5;
    for (let i = 0; i < photos.length; i += batchSize) {
      const batch = photos.slice(i, i + batchSize);
      
      await Promise.all(batch.map(async (photo) => {
        try {
          // 检查文件是否存在
          if (!fs.existsSync(photo.file_path)) {
            console.log(`[REGENERATE] File not found: ${photo.file_path}`);
            results.failed++;
            return;
          }
          
          // 生成缩略图路径
          const fileName = path.basename(photo.file_path);
          const ext = path.extname(photo.file_path).toLowerCase();
          let thumbnailPath = null;
          
          if (ext === '.raf') {
            // RAF 文件使用占位符
            console.log(`[REGENERATE] Using placeholder for RAF file: ${fileName}`);
            thumbnailPath = 'RAF_PLACEHOLDER';
          } else {
            // 非 RAF 文件生成缩略图
            thumbnailPath = path.join(settings.cachePath, `thumb_${fileName}`);
            
            // 如果缩略图已存在，先删除
            if (fs.existsSync(thumbnailPath)) {
              await fs.remove(thumbnailPath);
            }
            
            // 生成新缩略图
            await sharp(photo.file_path)
              .rotate() // 保留 EXIF 方向信息
              .resize(400, 400, { fit: 'inside' })
              .jpeg({ quality: 70 })
              .toFile(thumbnailPath);
          }
          
          // 更新数据库中的缩略图路径
          await db.updatePhotoThumbnailPath(photo.id, thumbnailPath);
          
          results.success++;
          console.log(`[REGENERATE] Success: ${fileName}`);
        } catch (error) {
          console.error(`[REGENERATE] Failed for photo ${photo.id}:`, error);
          results.failed++;
        }
      }));
      
      // 发送进度更新
      const progress = Math.round(((i + batch.length) / photos.length) * 100);
      event.sender.send('regenerate-progress', {
        directoryId,
        progress,
        processed: i + batch.length,
        total: photos.length,
        success: results.success,
        failed: results.failed
      });
    }
    
    console.log(`[REGENERATE] Completed. Success: ${results.success}, Failed: ${results.failed}`);
    return { success: true, results };
  } catch (error) {
    console.error('[REGENERATE] Error:', error);
    return { success: false, error: error.message };
  }
});

// 扫描文件的辅助函数
async function scanFiles(dir) {
  const files = [];
  const items = await fs.readdir(dir, { withFileTypes: true });
  
  for (const item of items) {
    const fullPath = path.join(dir, item.name);
    if (item.isDirectory() && settings.scanSubdirectories) {
      const subFiles = await scanFiles(fullPath);
      files.push(...subFiles);
    } else if (item.isFile()) {
      const ext = path.extname(item.name).toLowerCase();
      if (['.jpg', '.jpeg'].includes(ext) || (settings.includeRafFiles && ext === '.raf')) {
        files.push(fullPath);
      }
    }
  }
  return files;
}
