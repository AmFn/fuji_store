const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// 数据库路径
const dbPath = path.join('data', 'photos.db');

// 连接数据库
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err);
    return;
  }
  console.log('Connected to database');
  
  // 查询照片文件类型统计
  db.all('SELECT file_type, COUNT(*) as count FROM photos GROUP BY file_type', (err, rows) => {
    if (err) {
      console.error('Error querying file types:', err);
    } else {
      console.log('File types in database:');
      rows.forEach(row => {
        console.log(`- ${row.file_type}: ${row.count} photos`);
      });
    }
    
    // 查询前 10 张照片的文件路径
    db.all('SELECT file_path, file_type FROM photos LIMIT 10', (err, rows) => {
      if (err) {
        console.error('Error querying file paths:', err);
      } else {
        console.log('\nFirst 10 photos:');
        rows.forEach(row => {
          console.log(`- ${row.file_path} (${row.file_type})`);
        });
      }
      
      // 关闭数据库
      db.close((err) => {
        if (err) {
          console.error('Error closing database:', err);
        } else {
          console.log('\nDatabase closed');
        }
      });
    });
  });
});
