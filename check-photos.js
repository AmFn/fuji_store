const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { app } = require('electron');

// 数据库路径
const dbPath = path.join('data', 'photos.db');

// 连接数据库
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err);
    return;
  }
  console.log('Connected to database');
  
  // 查询照片数量
  db.get('SELECT COUNT(*) as count FROM photos', (err, row) => {
    if (err) {
      console.error('Error querying photos:', err);
    } else {
      console.log(`Total photos in database: ${row.count}`);
    }
    
    // 关闭数据库
    db.close((err) => {
      if (err) {
        console.error('Error closing database:', err);
      } else {
        console.log('Database closed');
      }
    });
  });
});
