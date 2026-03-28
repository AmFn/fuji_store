const fs = require('fs-extra');
const path = require('path');

async function testSearch() {
  const directory = 'D:\\08-Fuji\\100_FUJI';
  console.log('Testing directory search:', directory);
  
  try {
    // 检查目录是否存在
    if (!await fs.exists(directory)) {
      console.error('Directory does not exist:', directory);
      return;
    }
    
    console.log('Directory exists, starting search...');
    
    // 递归搜索文件
    async function searchFiles(dir) {
      const files = [];
      const items = await fs.readdir(dir, { withFileTypes: true });
      
      for (const item of items) {
        const fullPath = path.join(dir, item.name);
        if (item.isDirectory()) {
          console.log('Found directory:', fullPath);
          const subFiles = await searchFiles(fullPath);
          files.push(...subFiles);
        } else if (item.isFile()) {
          const ext = path.extname(item.name).toLowerCase();
          if (['.jpg', '.jpeg', '.raf'].includes(ext)) {
            files.push(fullPath);
            console.log('Found photo:', fullPath);
          }
        }
      }
      return files;
    }
    
    const files = await searchFiles(directory);
    console.log('\n=== Search Results ===');
    console.log('Total files found:', files.length);
    console.log('Sample files:', files.slice(0, 10));
    
  } catch (error) {
    console.error('Error during search:', error);
  }
}

testSearch();
