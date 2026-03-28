const sqlite3 = require('sqlite3').verbose();

// 直接使用数据库路径
const dbPath = 'C:\\Users\\MLTZ\\AppData\\Roaming\\fuji-parse-electron\\photos.db';
console.log('Database path:', dbPath);

// 连接数据库
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err);
    return;
  }
  console.log('Connected to database successfully.');
  
  // 检查 photos 表结构
  db.all('PRAGMA table_info(photos);', (err, rows) => {
    if (err) {
      console.error('Error getting table info:', err);
    } else {
      console.log('Photos table columns:');
      rows.forEach(row => {
        console.log(`${row.name} (${row.type}, ${row.notnull ? 'NOT NULL' : 'NULL'}, ${row.defaultValue ? 'DEFAULT ' + row.defaultValue : ''})`);
      });
    }
    
    // 关闭数据库连接
    db.close((err) => {
      if (err) {
        console.error('Error closing database:', err);
      } else {
        console.log('Database connection closed.');
      }
    });
  });
});
