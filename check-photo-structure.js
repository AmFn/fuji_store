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
  
  // 查询 photos 表的结构
  db.all('PRAGMA table_info(photos)', (err, rows) => {
    if (err) {
      console.error('Error querying table info:', err);
    } else {
      console.log('Photos table structure:');
      rows.forEach(row => {
        console.log(`- ${row.name} (${row.type}, ${row.notnull ? 'NOT NULL' : ''})`);
      });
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
