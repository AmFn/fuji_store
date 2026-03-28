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
  
  // 添加 is_hidden 列
  console.log('Adding is_hidden column...');
  db.run('ALTER TABLE photos ADD COLUMN is_hidden BOOLEAN DEFAULT 0', (err) => {
    if (err) {
      console.error('Error adding is_hidden column:', err);
    } else {
      console.log('Added is_hidden column successfully.');
    }
    
    // 添加 stored_path 列
    console.log('Adding stored_path column...');
    db.run('ALTER TABLE photos ADD COLUMN stored_path TEXT', (err) => {
      if (err) {
        console.error('Error adding stored_path column:', err);
      } else {
        console.log('Added stored_path column successfully.');
      }
      
      // 创建索引
      console.log('Creating index on is_hidden...');
      db.run('CREATE INDEX IF NOT EXISTS idx_photos_hidden ON photos(is_hidden)', (err) => {
        if (err) {
          console.error('Error creating index on is_hidden:', err);
        } else {
          console.log('Created index on is_hidden successfully.');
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
  });
});
