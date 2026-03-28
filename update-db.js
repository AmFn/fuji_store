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
  
  // 检查 photos 表的列
  db.all('PRAGMA table_info(photos);', (err, rows) => {
    if (err) {
      console.error('Error getting table info:', err);
      return;
    }
    
    // 检查是否存在 is_hidden 列
    const hasIsHidden = rows.some(row => row.name === 'is_hidden');
    // 检查是否存在 stored_path 列
    const hasStoredPath = rows.some(row => row.name === 'stored_path');
    
    // 添加 is_hidden 列
    if (!hasIsHidden) {
      db.run('ALTER TABLE photos ADD COLUMN is_hidden BOOLEAN DEFAULT 0', (err) => {
        if (err) {
          console.error('Error adding is_hidden column:', err);
        } else {
          console.log('Added is_hidden column successfully.');
        }
      });
    } else {
      console.log('is_hidden column already exists.');
    }
    
    // 添加 stored_path 列
    if (!hasStoredPath) {
      db.run('ALTER TABLE photos ADD COLUMN stored_path TEXT', (err) => {
        if (err) {
          console.error('Error adding stored_path column:', err);
        } else {
          console.log('Added stored_path column successfully.');
        }
      });
    } else {
      console.log('stored_path column already exists.');
    }
    
    // 创建索引
    db.run('CREATE INDEX IF NOT EXISTS idx_photos_hidden ON photos(is_hidden)', (err) => {
      if (err) {
        console.error('Error creating index on is_hidden:', err);
      } else {
        console.log('Created index on is_hidden successfully.');
      }
    });
    
    // 检查 tags 表是否存在
    db.run(`
      CREATE TABLE IF NOT EXISTS tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        color TEXT DEFAULT '#4A90E2',
        photo_count INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `, (err) => {
      if (err) {
        console.error('Error creating tags table:', err);
      } else {
        console.log('Created tags table successfully.');
      }
    });
    
    // 检查 photo_tags 表是否存在
    db.run(`
      CREATE TABLE IF NOT EXISTS photo_tags (
        photo_id INTEGER NOT NULL,
        tag_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (photo_id, tag_id),
        FOREIGN KEY (photo_id) REFERENCES photos(id),
        FOREIGN KEY (tag_id) REFERENCES tags(id)
      )
    `, (err) => {
      if (err) {
        console.error('Error creating photo_tags table:', err);
      } else {
        console.log('Created photo_tags table successfully.');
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
