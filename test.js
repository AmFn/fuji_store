const FujifilmParser = require('./fujifilmParser');
const fs = require('fs-extra');
const path = require('path');

/**
 * 自动化测试：解析 D:\08-Fuji\100_FUJI 文件夹中的照片
 */
async function testFujifilmParser() {
  console.log('开始测试富士相机照片解析...');
  
  const testDirectory = 'D:\\08-Fuji\\100_FUJI';
  const parser = new FujifilmParser();
  
  try {
    // 检查测试目录是否存在
    if (!await fs.exists(testDirectory)) {
      console.error(`测试目录不存在: ${testDirectory}`);
      return;
    }
    
    // 获取目录中的照片文件
    const files = await fs.readdir(testDirectory);
    const photoFiles = files.filter(file => {
      const ext = path.extname(file).toLowerCase();
      return ['.jpg', '.jpeg', '.raf'].includes(ext);
    });
    
    if (photoFiles.length === 0) {
      console.error(`测试目录中没有找到照片文件: ${testDirectory}`);
      return;
    }
    
    console.log(`找到 ${photoFiles.length} 张照片，开始解析...`);
    
    // 测试解析每张照片
    let successCount = 0;
    let errorCount = 0;
    
    for (const fileName of photoFiles) {
      const filePath = path.join(testDirectory, fileName);
      
      try {
        console.log(`解析照片: ${fileName}`);
        
        const result = await parser.parsePhoto(filePath);
        
        if (result.cameraModel) {
          console.log(`  相机: ${result.cameraModel}`);
          console.log(`  曝光: F${result.fNumber} ${result.exposureTime}s ISO${result.iso}`);
          
          // 显示富士特有参数
          if (result.filmMode) {
            console.log(`  胶片模拟: ${result.filmMode}`);
          }
          if (result.whiteBalance) {
            console.log(`  白平衡: ${result.whiteBalance}`);
          }
          if (result.dynamicRange) {
            console.log(`  动态范围: ${result.dynamicRange}`);
          }
          
          successCount++;
        } else {
          console.log(`  解析失败: 无法获取相机信息`);
          errorCount++;
        }
        
      } catch (error) {
        console.error(`  解析错误: ${error.message}`);
        errorCount++;
      }
      
      console.log('');
    }
    
    // 输出测试结果
    console.log('=== 测试结果 ===');
    console.log(`总照片数: ${photoFiles.length}`);
    console.log(`成功解析: ${successCount}`);
    console.log(`解析失败: ${errorCount}`);
    console.log(`成功率: ${((successCount / photoFiles.length) * 100).toFixed(2)}%`);
    
  } catch (error) {
    console.error('测试过程中发生错误:', error);
  }
}

// 运行测试
testFujifilmParser();
