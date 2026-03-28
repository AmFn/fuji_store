#!/usr/bin/env node

/**
 * 为现有照片生成缩略图
 */

const fs = require('fs').promises;
const path = require('path');
const Database = require('./database');

async function generateThumbnails() {
  console.log('开始为现有照片生成缩略图...');
  
  try {
    // 初始化数据库
    const db = new Database();
    await db.init();
    
    // 获取所有没有缩略图的照片
    const photos = await db.getAllPhotos(10000, 0);
    console.log(`找到 ${photos.length} 张照片`);
    
    // 统计
    let processed = 0;
    let success = 0;
    let failed = 0;
    
    // 为每张照片生成缩略图
    for (const photo of photos) {
      if (!photo.thumbnail_path) {
        try {
          console.log(`处理: ${photo.file_name}`);
          
          // 生成缩略图
          const sharp = require('sharp');
          const fileName = path.basename(photo.file_path);
          const thumbnailPath = path.join(__dirname, 'cache', `thumb_${fileName}`);
          
          // 确保缓存目录存在
          const cacheDir = path.join(__dirname, 'cache');
          if (!fs.existsSync(cacheDir)) {
            fs.mkdirSync(cacheDir, { recursive: true });
          }
          
          // 生成缩略图
          await sharp(photo.file_path)
            .resize(400, 400, { fit: 'inside' })
            .jpeg({ quality: 70 })
            .toFile(thumbnailPath);
          
          // 更新数据库
          await db.updatePhoto(photo.id, { thumbnail_path: thumbnailPath });
          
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
    
  } catch (error) {
    console.error('错误:', error);
  }
}

generateThumbnails();
