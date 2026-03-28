const sqlite3 = require('sqlite3').verbose();

// 数据库路径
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
  console.log('\n=== Photos table structure ===');
  db.all('PRAGMA table_info(photos);', (err, rows) => {
    if (err) {
      console.error('Error getting photos table info:', err);
    } else {
      rows.forEach(row => {
        console.log(`${row.name} (${row.type}, ${row.notnull ? 'NOT NULL' : 'NULL'}, ${row.defaultValue ? 'DEFAULT ' + row.defaultValue : ''})`);
      });
    }
    
    // 检查 tags 表结构
    console.log('\n=== Tags table structure ===');
    db.all('PRAGMA table_info(tags);', (err, rows) => {
      if (err) {
        console.error('Error getting tags table info:', err);
      } else {
        rows.forEach(row => {
          console.log(`${row.name} (${row.type}, ${row.notnull ? 'NOT NULL' : 'NULL'}, ${row.defaultValue ? 'DEFAULT ' + row.defaultValue : ''})`);
        });
      }
      
      // 检查 photo_tags 表结构
      console.log('\n=== Photo_tags table structure ===');
      db.all('PRAGMA table_info(photo_tags);', (err, rows) => {
        if (err) {
          console.error('Error getting photo_tags table info:', err);
        } else {
          rows.forEach(row => {
            console.log(`${row.name} (${row.type}, ${row.notnull ? 'NOT NULL' : 'NULL'}, ${row.defaultValue ? 'DEFAULT ' + row.defaultValue : ''})`);
          });
        }
        
        // 关闭数据库连接
        db.close((err) => {
          if (err) {
            console.error('Error closing database:', err);
          } else {
            console.log('\nDatabase connection closed.');
          }
        });
      });
    });
  });
});
