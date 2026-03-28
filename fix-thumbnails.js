#!/usr/bin/env node

/**
 * 修复缩略图生成问题
 */

const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

// 数据库路径
const dbPath = path.join(__dirname, 'data', 'photos.db');
const cacheDir = path.join(__dirname, 'cache');

// 确保缓存目录存在
if (!fs.existsSync(cacheDir)) {
  fs.mkdirSync(cacheDir, { recursive: true });
  console.log('创建缓存目录:', cacheDir);
}

// 打开数据库
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('数据库连接失败:', err);
    process.exit(1);
  }
  console.log('数据库连接成功');
  processPhotos();
});

async function processPhotos() {
  console.log('开始处理照片...');
  
  // 获取所有照片
  db.all('SELECT id, file_name, file_path, thumbnail_path FROM photos WHERE is_hidden = 0', [], async (err, photos) => {
    if (err) {
      console.error('查询照片失败:', err);
      db.close();
      return;
    }
    
    console.log(`找到 ${photos.length} 张照片`);
    
    let processed = 0;
    let success = 0;
    let failed = 0;
    
    // 处理每张照片
    for (const photo of photos) {
      if (!photo.thumbnail_path) {
        try {
          console.log(`处理: ${photo.file_name}`);
          
          // 生成缩略图
          const sharp = require('sharp');
          const fileName = path.basename(photo.file_path);
          const thumbnailPath = path.join(cacheDir, `thumb_${fileName}`);
          
          // 生成缩略图
          await sharp(photo.file_path)
            .resize(400, 400, { fit: 'inside' })
            .jpeg({ quality: 70 })
            .toFile(thumbnailPath);
          
          // 更新数据库
          db.run('UPDATE photos SET thumbnail_path = ? WHERE id = ?', [thumbnailPath, photo.id], (err) => {
            if (err) {
              console.error(`更新数据库失败: ${photo.file_name}`, err);
            }
          });
          
          success++;
          console.log(`✓ 成功: ${photo.file_name}`);
        } catch (error) {
          console.error(`✗ 失败: ${photo.file_name} - ${error.message}`);
          failed++;
        } finally {
          processed++;
        }
      } else {
        console.log(`✓ 跳过: ${photo.file_name} (已有缩略图)`);
        success++;
        processed++;
      }
      
      // 每处理10张照片显示进度
      if (processed % 10 === 0) {
        console.log(`进度: ${processed}/${photos.length} (成功: ${success}, 失败: ${failed})`);
      }
    }
    
    console.log('\n=== 完成 ===');
    console.log(`总照片数: ${photos.length}`);
    console.log(`处理: ${processed}`);
    console.log(`成功: ${success}`);
    console.log(`失败: ${failed}`);
    
    db.close();
  });
}
