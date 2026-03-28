const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { app } = require('electron');

class PhotoDatabase {
  constructor(databasePath = null) {
    const dbPath = databasePath ? path.join(databasePath, 'photos.db') : path.join(app.getPath('userData'), 'photos.db');
    console.log('Database path:', dbPath);
    this.db = new sqlite3.Database(dbPath);
    this.initDatabase();
  }

  initDatabase() {
    // 创建目录表
    this.db.run(`
      CREATE TABLE IF NOT EXISTS directories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        path TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        parent_id INTEGER,
        photo_count INTEGER DEFAULT 0,
        last_scan_time DATETIME,
        is_active BOOLEAN DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (parent_id) REFERENCES directories(id)
      )
    `);

    // 创建标签表
    this.db.run(`
      CREATE TABLE IF NOT EXISTS tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        color TEXT DEFAULT '#4A90E2',
        photo_count INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 创建照片表
    this.db.run(`
      CREATE TABLE IF NOT EXISTS photos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        directory_id INTEGER NOT NULL,
        file_path TEXT UNIQUE NOT NULL,
        stored_path TEXT,
        thumbnail_path TEXT,
        file_name TEXT NOT NULL,
        file_size INTEGER,
        file_type TEXT,
        
        -- 基本 EXIF 信息
        camera_model TEXT,
        lens_model TEXT,
        date_time DATETIME,
        exposure_time TEXT,
        f_number TEXT,
        iso INTEGER,
        focal_length TEXT,
        image_width INTEGER,
        image_height INTEGER,
        
        -- 富士特有参数
        film_mode TEXT,
        white_balance TEXT,
        dynamic_range TEXT,
        sharpness TEXT,
        saturation TEXT,
        contrast TEXT,
        clarity TEXT,
        flash_mode TEXT,
        picture_mode TEXT,
        shadow_tone TEXT,
        highlight_tone TEXT,
        noise_reduction TEXT,
        grain_effect TEXT,
        
        -- 元数据
        full_metadata TEXT,
        is_favorite BOOLEAN DEFAULT 0,
        is_hidden BOOLEAN DEFAULT 0,
        rating INTEGER DEFAULT 0,
        
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (directory_id) REFERENCES directories(id)
      )
    `);

    // 创建照片标签关联表
    this.db.run(`
      CREATE TABLE IF NOT EXISTS photo_tags (
        photo_id INTEGER NOT NULL,
        tag_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (photo_id, tag_id),
        FOREIGN KEY (photo_id) REFERENCES photos(id),
        FOREIGN KEY (tag_id) REFERENCES tags(id)
      )
    `);

    // 添加缺失的列
    this.addMissingColumns();

    // 创建索引
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_photos_directory ON photos(directory_id);`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_photos_date ON photos(date_time);`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_photos_camera ON photos(camera_model);`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_photos_film_mode ON photos(film_mode);`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_photos_favorite ON photos(is_favorite);`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_photos_hidden ON photos(is_hidden);`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_photo_tags_photo ON photo_tags(photo_id);`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_photo_tags_tag ON photo_tags(tag_id);`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_directories_parent ON directories(parent_id);`);

    // 创建配方表
    this.db.run(`
      CREATE TABLE IF NOT EXISTS recipes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        cover_photo_id INTEGER,
        
        -- 富士相机参数
        film_mode TEXT,
        white_balance TEXT,
        dynamic_range TEXT,
        sharpness TEXT,
        saturation TEXT,
        contrast TEXT,
        clarity TEXT,
        shadow_tone TEXT,
        highlight_tone TEXT,
        noise_reduction TEXT,
        grain_effect TEXT,
        color_chrome_effect TEXT,
        color_chrome_fx_blue TEXT,
        
        -- 其他参数
        iso_min INTEGER,
        iso_max INTEGER,
        exposure_compensation TEXT,
        
        -- 元数据
        photo_count INTEGER DEFAULT 0,
        is_favorite BOOLEAN DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (cover_photo_id) REFERENCES photos(id)
      )
    `);

    // 创建照片配方关联表
    this.db.run(`
      CREATE TABLE IF NOT EXISTS photo_recipes (
        photo_id INTEGER NOT NULL,
        recipe_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (photo_id, recipe_id),
        FOREIGN KEY (photo_id) REFERENCES photos(id) ON DELETE CASCADE,
        FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
      )
    `);

    // 创建配方索引
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_recipes_film_mode ON recipes(film_mode);`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_photo_recipes_photo ON photo_recipes(photo_id);`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_photo_recipes_recipe ON photo_recipes(recipe_id);`);
  }

  // 添加缺失的列
  addMissingColumns() {
    // 检查并添加 stored_path 列
    this.db.all('PRAGMA table_info(photos);', (err, rows) => {
      if (err) {
        console.error('Error getting table info:', err);
        return;
      }
      
      // 检查是否存在 stored_path 列
      if (rows && rows.length > 0) {
        const hasStoredPath = rows.some(row => row.name === 'stored_path');
        if (!hasStoredPath) {
          this.db.run('ALTER TABLE photos ADD COLUMN stored_path TEXT', (err) => {
            if (err) {
              console.error('Error adding stored_path column:', err);
            } else {
              console.log('Added stored_path column successfully.');
            }
          });
        }
        
        // 检查是否存在 is_hidden 列
        const hasIsHidden = rows.some(row => row.name === 'is_hidden');
        if (!hasIsHidden) {
          this.db.run('ALTER TABLE photos ADD COLUMN is_hidden BOOLEAN DEFAULT 0', (err) => {
            if (err) {
              console.error('Error adding is_hidden column:', err);
            } else {
              console.log('Added is_hidden column successfully.');
            }
          });
        }
        
        // 检查是否存在 thumbnail_path 列
        const hasThumbnailPath = rows.some(row => row.name === 'thumbnail_path');
        if (!hasThumbnailPath) {
          this.db.run('ALTER TABLE photos ADD COLUMN thumbnail_path TEXT', (err) => {
            if (err) {
              console.error('Error adding thumbnail_path column:', err);
            } else {
              console.log('Added thumbnail_path column successfully.');
            }
          });
        }
      }
    });
  }

  // 添加或更新目录
  addDirectory(dirPath, name, parentId = null) {
    return new Promise((resolve, reject) => {
      const stmt = this.db.prepare(`
        INSERT INTO directories (path, name, parent_id)
        VALUES (?, ?, ?)
        ON CONFLICT(path) DO UPDATE SET
          name = excluded.name,
          parent_id = excluded.parent_id,
          last_scan_time = CURRENT_TIMESTAMP
        RETURNING id
      `);
      stmt.get([dirPath, name, parentId], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
      stmt.finalize();
    });
  }

  // 获取所有目录
  getAllDirectories() {
    return new Promise((resolve, reject) => {
      this.db.all('SELECT * FROM directories WHERE is_active = 1 ORDER BY path', (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 获取目录树
  async getDirectoryTree() {
    const directories = await this.getAllDirectories();
    const tree = [];
    const map = {};

    directories.forEach(dir => {
      map[dir.id] = { ...dir, children: [] };
    });

    directories.forEach(dir => {
      if (dir.parent_id && map[dir.parent_id]) {
        map[dir.parent_id].children.push(map[dir.id]);
      } else {
        tree.push(map[dir.id]);
      }
    });

    return tree;
  }

  // 添加或更新照片
  addPhoto(photoData) {
    return new Promise((resolve, reject) => {
      const stmt = this.db.prepare(`
        INSERT INTO photos (
          directory_id, file_path, stored_path, file_name, file_size, file_type,
          camera_model, lens_model, date_time, exposure_time, f_number, iso, focal_length,
          image_width, image_height, film_mode, white_balance, dynamic_range,
          sharpness, saturation, contrast, clarity, flash_mode, picture_mode,
          shadow_tone, highlight_tone, noise_reduction, grain_effect,
          full_metadata
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(file_path) DO UPDATE SET
          directory_id = excluded.directory_id,
          stored_path = excluded.stored_path,
          file_name = excluded.file_name,
          file_size = excluded.file_size,
          camera_model = excluded.camera_model,
          lens_model = excluded.lens_model,
          date_time = excluded.date_time,
          exposure_time = excluded.exposure_time,
          f_number = excluded.f_number,
          iso = excluded.iso,
          focal_length = excluded.focal_length,
          image_width = excluded.image_width,
          image_height = excluded.image_height,
          film_mode = excluded.film_mode,
          white_balance = excluded.white_balance,
          dynamic_range = excluded.dynamic_range,
          sharpness = excluded.sharpness,
          saturation = excluded.saturation,
          contrast = excluded.contrast,
          clarity = excluded.clarity,
          flash_mode = excluded.flash_mode,
          picture_mode = excluded.picture_mode,
          shadow_tone = excluded.shadow_tone,
          highlight_tone = excluded.highlight_tone,
          noise_reduction = excluded.noise_reduction,
          grain_effect = excluded.grain_effect,
          full_metadata = excluded.full_metadata,
          updated_at = CURRENT_TIMESTAMP
        RETURNING id
      `);
      
      const values = [
        photoData.directory_id,
        photoData.file_path,
        photoData.stored_path || null,
        photoData.file_name,
        photoData.file_size,
        photoData.file_type,
        photoData.camera_model,
        photoData.lens_model,
        photoData.date_time,
        photoData.exposure_time,
        photoData.f_number,
        photoData.iso,
        photoData.focal_length,
        photoData.image_width,
        photoData.image_height,
        photoData.film_mode,
        photoData.white_balance,
        photoData.dynamic_range,
        photoData.sharpness,
        photoData.saturation,
        photoData.contrast,
        photoData.clarity,
        photoData.flash_mode,
        photoData.picture_mode,
        photoData.shadow_tone,
        photoData.highlight_tone,
        photoData.noise_reduction,
        photoData.grain_effect,
        JSON.stringify(photoData.full_metadata)
      ];

      stmt.get(values, (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
      stmt.finalize();
    });
  }

  // 获取目录下的照片
  getPhotosByDirectory(directoryId, limit = 1000, offset = 0) {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT p.*, d.name as directory_name, d.path as directory_path
        FROM photos p
        LEFT JOIN directories d ON p.directory_id = d.id
        WHERE p.directory_id = ? AND p.is_hidden = 0
        ORDER BY p.date_time DESC, p.file_name
        LIMIT ? OFFSET ?
      `, [directoryId, limit, offset], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 获取所有照片
  getAllPhotos(limit = 1000, offset = 0) {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT p.*, d.name as directory_name, d.path as directory_path
        FROM photos p
        LEFT JOIN directories d ON p.directory_id = d.id
        WHERE p.is_hidden = 0
        ORDER BY p.date_time DESC
        LIMIT ? OFFSET ?
      `, [limit, offset], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 获取照片总数
  getTotalPhotos() {
    return new Promise((resolve, reject) => {
      this.db.get(`
        SELECT COUNT(*) as count
        FROM photos
        WHERE is_hidden = 0
      `, (err, result) => {
        if (err) {
          reject(err);
        } else {
          resolve(result.count || 0);
        }
      });
    });
  }

  // 根据文件类型获取照片
  getPhotosByFileType(fileType, limit = 1000, offset = 0) {
    return new Promise((resolve, reject) => {
      let query = `
        SELECT p.*, d.name as directory_name, d.path as directory_path
        FROM photos p
        LEFT JOIN directories d ON p.directory_id = d.id
        WHERE p.is_hidden = 0
      `;
      
      const params = [];
      
      if (fileType === 'jpg') {
        query += ` AND (p.file_type LIKE '%.jpg' OR p.file_type LIKE '%.jpeg' OR p.file_path LIKE '%.jpg' OR p.file_path LIKE '%.jpeg')`;
      } else if (fileType === 'raf') {
        query += ` AND (p.file_type LIKE '%.raf' OR p.file_path LIKE '%.raf')`;
      }
      
      query += ` ORDER BY p.date_time DESC LIMIT ? OFFSET ?`;
      params.push(limit, offset);
      
      this.db.all(query, params, (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 根据文件类型获取照片总数
  getTotalPhotosByFileType(fileType) {
    return new Promise((resolve, reject) => {
      let query = `
        SELECT COUNT(*) as count
        FROM photos
        WHERE is_hidden = 0
      `;
      
      const params = [];
      
      if (fileType === 'jpg') {
        query += ` AND (file_type LIKE '%.jpg' OR file_type LIKE '%.jpeg' OR file_path LIKE '%.jpg' OR file_path LIKE '%.jpeg')`;
      } else if (fileType === 'raf') {
        query += ` AND (file_type LIKE '%.raf' OR file_path LIKE '%.raf')`;
      }
      
      this.db.get(query, params, (err, result) => {
        if (err) {
          reject(err);
        } else {
          resolve(result.count || 0);
        }
      });
    });
  }

  // 按日期获取照片（用于时间线）
  getPhotosByDate(date) {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT p.*, d.name as directory_name
        FROM photos p
        JOIN directories d ON p.directory_id = d.id
        WHERE date(p.date_time) = date(?)
        ORDER BY p.date_time
      `, [date], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 更新目录的照片数量
  updateDirectoryPhotoCount(directoryId) {
    return new Promise((resolve, reject) => {
      // 计算目录中的照片数量
      this.db.get(`
        SELECT COUNT(*) as count
        FROM photos
        WHERE directory_id = ? AND is_hidden = 0
      `, [directoryId], (err, result) => {
        if (err) {
          reject(err);
          return;
        }
        
        const photoCount = result.count || 0;
        
        // 更新目录的照片数量
        this.db.run(`
          UPDATE directories
          SET photo_count = ?
          WHERE id = ?
        `, [photoCount, directoryId], (err) => {
          if (err) {
            reject(err);
          } else {
            resolve(photoCount);
          }
        });
      });
    });
  }

  // 搜索照片
  searchPhotos(query) {
    return new Promise((resolve, reject) => {
      const searchTerm = `%${query}%`;
      this.db.all(`
        SELECT p.*, d.name as directory_name
        FROM photos p
        JOIN directories d ON p.directory_id = d.id
        WHERE p.file_name LIKE ? 
          OR p.camera_model LIKE ?
          OR p.film_mode LIKE ?
          OR p.lens_model LIKE ?
        ORDER BY p.date_time DESC
      `, [searchTerm, searchTerm, searchTerm, searchTerm], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 按胶片模拟筛选
  getPhotosByFilmMode(filmMode) {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT p.*, d.name as directory_name
        FROM photos p
        JOIN directories d ON p.directory_id = d.id
        WHERE p.film_mode = ?
        ORDER BY p.date_time DESC
      `, [filmMode], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 根据文件路径获取照片
  getPhotoByFilePath(filePath) {
    return new Promise((resolve, reject) => {
      this.db.get(`
        SELECT * FROM photos 
        WHERE file_path = ?
      `, [filePath], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  // 获取统计信息
  getStatistics() {
    return new Promise((resolve, reject) => {
      this.db.get(`
        SELECT 
          COUNT(*) as total_photos,
          COUNT(DISTINCT camera_model) as camera_models,
          COUNT(DISTINCT film_mode) as film_modes,
          MIN(date_time) as earliest_photo,
          MAX(date_time) as latest_photo
        FROM photos
      `, (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row || { total_photos: 0, camera_models: 0, film_modes: 0, earliest_photo: null, latest_photo: null });
        }
      });
    });
  }

  // 获取胶片模拟统计
  getFilmModeStats() {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT film_mode, COUNT(*) as count
        FROM photos
        WHERE film_mode IS NOT NULL
        GROUP BY film_mode
        ORDER BY count DESC
      `, (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 删除目录及其照片
  deleteDirectory(directoryId) {
    return new Promise((resolve, reject) => {
      // 开启事务
      this.db.run('BEGIN TRANSACTION', (err) => {
        if (err) {
          reject(err);
          return;
        }

        // 先删除照片
        this.db.run('DELETE FROM photos WHERE directory_id = ?', [directoryId], (err) => {
          if (err) {
            this.db.run('ROLLBACK');
            reject(err);
            return;
          }

          // 再删除目录
          this.db.run('DELETE FROM directories WHERE id = ?', [directoryId], (err) => {
            if (err) {
              this.db.run('ROLLBACK');
              reject(err);
              return;
            }

            this.db.run('COMMIT', (err) => {
              if (err) {
                reject(err);
              } else {
                resolve();
              }
            });
          });
        });
      });
    });
  }

  // 更新照片收藏状态
  toggleFavorite(photoId) {
    return new Promise((resolve, reject) => {
      this.db.get(`
        UPDATE photos 
        SET is_favorite = NOT is_favorite,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        RETURNING is_favorite
      `, [photoId], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  // 更新照片评分
  updateRating(photoId, rating) {
    return new Promise((resolve, reject) => {
      this.db.run(`
        UPDATE photos 
        SET rating = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [rating, photoId], (err) => {
        if (err) {
          reject(err);
        } else {
          resolve({ success: true });
        }
      });
    });
  }

  // 标签管理
  addTag(name, color = '#4A90E2') {
    return new Promise((resolve, reject) => {
      const stmt = this.db.prepare(`
        INSERT INTO tags (name, color)
        VALUES (?, ?)
        ON CONFLICT(name) DO UPDATE SET
          color = excluded.color,
          updated_at = CURRENT_TIMESTAMP
        RETURNING id, name, color
      `);
      stmt.get([name, color], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
      stmt.finalize();
    });
  }

  getTags() {
    return new Promise((resolve, reject) => {
      this.db.all('SELECT * FROM tags ORDER BY name', (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  deleteTag(tagId) {
    return new Promise((resolve, reject) => {
      this.db.run('BEGIN TRANSACTION', (err) => {
        if (err) {
          reject(err);
          return;
        }

        // 删除照片标签关联
        this.db.run('DELETE FROM photo_tags WHERE tag_id = ?', [tagId], (err) => {
          if (err) {
            this.db.run('ROLLBACK');
            reject(err);
            return;
          }

          // 删除标签
          this.db.run('DELETE FROM tags WHERE id = ?', [tagId], (err) => {
            if (err) {
              this.db.run('ROLLBACK');
              reject(err);
              return;
            }

            this.db.run('COMMIT', (err) => {
              if (err) {
                reject(err);
              } else {
                resolve({ success: true });
              }
            });
          });
        });
      });
    });
  }

  // 照片标签关联
  addPhotoTag(photoId, tagId) {
    return new Promise((resolve, reject) => {
      const stmt = this.db.prepare(`
        INSERT INTO photo_tags (photo_id, tag_id)
        VALUES (?, ?)
        ON CONFLICT DO NOTHING
      `);
      stmt.run([photoId, tagId], (err) => {
        if (err) {
          reject(err);
        } else {
          // 更新标签的照片计数
          this.db.run('UPDATE tags SET photo_count = photo_count + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [tagId]);
          resolve({ success: true });
        }
      });
      stmt.finalize();
    });
  }

  removePhotoTag(photoId, tagId) {
    return new Promise((resolve, reject) => {
      const stmt = this.db.prepare('DELETE FROM photo_tags WHERE photo_id = ? AND tag_id = ?');
      stmt.run([photoId, tagId], (err) => {
        if (err) {
          reject(err);
        } else {
          // 更新标签的照片计数
          this.db.run('UPDATE tags SET photo_count = photo_count - 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [tagId]);
          resolve({ success: true });
        }
      });
      stmt.finalize();
    });
  }

  getPhotoTags(photoId) {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT t.* FROM tags t
        JOIN photo_tags pt ON t.id = pt.tag_id
        WHERE pt.photo_id = ?
        ORDER BY t.name
      `, [photoId], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  getPhotosByTag(tagId) {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT p.*, d.name as directory_name
        FROM photos p
        JOIN directories d ON p.directory_id = d.id
        JOIN photo_tags pt ON p.id = pt.photo_id
        WHERE pt.tag_id = ? AND p.is_hidden = 0
        ORDER BY p.date_time DESC
      `, [tagId], (err, rows) => {
        if (err) {
          // 如果是列不存在的错误，尝试添加列
          if (err.message.includes('no such column')) {
            this.addMissingColumns();
            // 重新尝试查询，但不包含 is_hidden 条件
            this.db.all(`
              SELECT p.*, d.name as directory_name
              FROM photos p
              JOIN directories d ON p.directory_id = d.id
              JOIN photo_tags pt ON p.id = pt.photo_id
              WHERE pt.tag_id = ?
              ORDER BY p.date_time DESC
            `, [tagId], (err, rows) => {
              if (err) {
                reject(err);
              } else {
                resolve(rows);
              }
            });
          } else {
            reject(err);
          }
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 批量操作
  batchAddTags(photoIds, tagId) {
    return new Promise((resolve, reject) => {
      this.db.run('BEGIN TRANSACTION', (err) => {
        if (err) {
          reject(err);
          return;
        }

        const stmt = this.db.prepare(`
          INSERT INTO photo_tags (photo_id, tag_id)
          VALUES (?, ?)
          ON CONFLICT DO NOTHING
        `);

        let count = 0;
        photoIds.forEach(photoId => {
          stmt.run([photoId, tagId], (err) => {
            if (err) {
              this.db.run('ROLLBACK');
              reject(err);
              return;
            }
            count++;
            if (count === photoIds.length) {
              // 更新标签的照片计数
              this.db.run('UPDATE tags SET photo_count = photo_count + ? WHERE id = ?', [count, tagId]);
              this.db.run('COMMIT', (err) => {
                if (err) {
                  reject(err);
                } else {
                  resolve({ success: true, count });
                }
              });
            }
          });
        });

        stmt.finalize();
      });
    });
  }

  // 照片管理
  updateStoredPath(photoId, storedPath) {
    return new Promise((resolve, reject) => {
      this.db.run(`
        UPDATE photos 
        SET stored_path = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [storedPath, photoId], (err) => {
        if (err) {
          reject(err);
        } else {
          resolve({ success: true });
        }
      });
    });
  }

  toggleHidden(photoId) {
    return new Promise((resolve, reject) => {
      this.db.get(`
        UPDATE photos 
        SET is_hidden = NOT is_hidden,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        RETURNING is_hidden
      `, [photoId], (err, row) => {
        if (err) {
          // 如果是列不存在的错误，尝试添加列
          if (err.message.includes('no such column')) {
            this.addMissingColumns();
            // 重新尝试更新，但设置初始值为 1
            this.db.get(`
              UPDATE photos 
              SET is_hidden = 1,
                  updated_at = CURRENT_TIMESTAMP
              WHERE id = ?
              RETURNING is_hidden
            `, [photoId], (err, row) => {
              if (err) {
                reject(err);
              } else {
                resolve(row);
              }
            });
          } else {
            reject(err);
          }
        } else {
          resolve(row);
        }
      });
    });
  }

  getHiddenPhotos() {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT p.*, d.name as directory_name
        FROM photos p
        JOIN directories d ON p.directory_id = d.id
        WHERE p.is_hidden = 1
        ORDER BY p.date_time DESC
      `, (err, rows) => {
        if (err) {
          // 如果是列不存在的错误，尝试添加列
          if (err.message.includes('no such column')) {
            this.addMissingColumns();
            // 重新尝试查询，返回空结果
            resolve([]);
          } else {
            reject(err);
          }
        } else {
          resolve(rows);
        }
      });
    });
  }

  restoreHiddenPhoto(photoId) {
    return new Promise((resolve, reject) => {
      this.db.run(`
        UPDATE photos 
        SET is_hidden = 0, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [photoId], (err) => {
        if (err) {
          // 如果是列不存在的错误，尝试添加列
          if (err.message.includes('no such column')) {
            this.addMissingColumns();
            // 重新尝试更新
            this.db.run(`
              UPDATE photos 
              SET is_hidden = 0, updated_at = CURRENT_TIMESTAMP
              WHERE id = ?
            `, [photoId], (err) => {
              if (err) {
                reject(err);
              } else {
                resolve({ success: true });
              }
            });
          } else {
            reject(err);
          }
        } else {
          resolve({ success: true });
        }
      });
    });
  }

  // 批量操作
  batchToggleFavorite(photoIds) {
    return new Promise((resolve, reject) => {
      this.db.run('BEGIN TRANSACTION', (err) => {
        if (err) {
          reject(err);
          return;
        }

        const stmt = this.db.prepare(`
          UPDATE photos 
          SET is_favorite = NOT is_favorite,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `);

        let count = 0;
        photoIds.forEach(photoId => {
          stmt.run([photoId], (err) => {
            if (err) {
              this.db.run('ROLLBACK');
              reject(err);
              return;
            }
            count++;
            if (count === photoIds.length) {
              this.db.run('COMMIT', (err) => {
                if (err) {
                  reject(err);
                } else {
                  resolve({ success: true, count });
                }
              });
            }
          });
        });

        stmt.finalize();
      });
    });
  }

  batchToggleHidden(photoIds) {
    return new Promise((resolve, reject) => {
      this.db.run('BEGIN TRANSACTION', (err) => {
        if (err) {
          reject(err);
          return;
        }

        const stmt = this.db.prepare(`
          UPDATE photos 
          SET is_hidden = NOT is_hidden,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `);

        let count = 0;
        photoIds.forEach(photoId => {
          stmt.run([photoId], (err) => {
            if (err) {
              this.db.run('ROLLBACK');
              // 如果是列不存在的错误，尝试添加列
              if (err.message.includes('no such column')) {
                this.addMissingColumns();
                // 重新开始事务
                this.db.run('BEGIN TRANSACTION', (err) => {
                  if (err) {
                    reject(err);
                    return;
                  }
                  
                  // 使用新的语句，设置初始值为 1
                  const newStmt = this.db.prepare(`
                    UPDATE photos 
                    SET is_hidden = 1,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                  `);
                  
                  let newCount = 0;
                  photoIds.forEach(photoId => {
                    newStmt.run([photoId], (err) => {
                      if (err) {
                        this.db.run('ROLLBACK');
                        reject(err);
                        return;
                      }
                      newCount++;
                      if (newCount === photoIds.length) {
                        this.db.run('COMMIT', (err) => {
                          if (err) {
                            reject(err);
                          } else {
                            resolve({ success: true, count: newCount });
                          }
                        });
                      }
                    });
                  });
                  
                  newStmt.finalize();
                });
              } else {
                reject(err);
              }
              return;
            }
            count++;
            if (count === photoIds.length) {
              this.db.run('COMMIT', (err) => {
                if (err) {
                  reject(err);
                } else {
                  resolve({ success: true, count });
                }
              });
            }
          });
        });

        stmt.finalize();
      });
    });
  }

  // ==================== 配方管理 ====================
  
  // 创建配方
  createRecipe(recipeData) {
    return new Promise((resolve, reject) => {
      const stmt = this.db.prepare(`
        INSERT INTO recipes (
          name, description, cover_photo_id,
          film_mode, white_balance, dynamic_range,
          sharpness, saturation, contrast, clarity,
          shadow_tone, highlight_tone, noise_reduction, grain_effect,
          color_chrome_effect, color_chrome_fx_blue,
          iso_min, iso_max, exposure_compensation
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING id
      `);
      
      const values = [
        recipeData.name,
        recipeData.description || null,
        recipeData.cover_photo_id || null,
        recipeData.film_mode || null,
        recipeData.white_balance || null,
        recipeData.dynamic_range || null,
        recipeData.sharpness || null,
        recipeData.saturation || null,
        recipeData.contrast || null,
        recipeData.clarity || null,
        recipeData.shadow_tone || null,
        recipeData.highlight_tone || null,
        recipeData.noise_reduction || null,
        recipeData.grain_effect || null,
        recipeData.color_chrome_effect || null,
        recipeData.color_chrome_fx_blue || null,
        recipeData.iso_min || null,
        recipeData.iso_max || null,
        recipeData.exposure_compensation || null
      ];
      
      stmt.get(values, (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
      stmt.finalize();
    });
  }

  // 更新配方
  updateRecipe(recipeId, recipeData) {
    return new Promise((resolve, reject) => {
      const fields = [];
      const values = [];
      
      const fieldMap = [
        'name', 'description', 'cover_photo_id',
        'film_mode', 'white_balance', 'dynamic_range',
        'sharpness', 'saturation', 'contrast', 'clarity',
        'shadow_tone', 'highlight_tone', 'noise_reduction', 'grain_effect',
        'color_chrome_effect', 'color_chrome_fx_blue',
        'iso_min', 'iso_max', 'exposure_compensation', 'is_favorite'
      ];
      
      for (const key in recipeData) {
        if (fieldMap.includes(key)) {
          fields.push(`${key} = ?`);
          values.push(recipeData[key]);
        }
      }
      
      if (fields.length === 0) {
        resolve({ success: true });
        return;
      }
      
      values.push(recipeId);
      
      const stmt = this.db.prepare(`
        UPDATE recipes 
        SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);
      
      stmt.run(values, (err) => {
        if (err) {
          reject(err);
        } else {
          resolve({ success: true });
        }
      });
      stmt.finalize();
    });
  }

  // 删除配方
  deleteRecipe(recipeId) {
    return new Promise((resolve, reject) => {
      this.db.run('BEGIN TRANSACTION', (err) => {
        if (err) {
          reject(err);
          return;
        }

        // 删除照片配方关联
        this.db.run('DELETE FROM photo_recipes WHERE recipe_id = ?', [recipeId], (err) => {
          if (err) {
            this.db.run('ROLLBACK');
            reject(err);
            return;
          }

          // 删除配方
          this.db.run('DELETE FROM recipes WHERE id = ?', [recipeId], (err) => {
            if (err) {
              this.db.run('ROLLBACK');
              reject(err);
              return;
            }

            this.db.run('COMMIT', (err) => {
              if (err) {
                reject(err);
              } else {
                resolve({ success: true });
              }
            });
          });
        });
      });
    });
  }

  // 获取所有配方
  getAllRecipes() {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT r.*, p.file_path as cover_photo_path, p.thumbnail_path as cover_thumbnail_path
        FROM recipes r
        LEFT JOIN photos p ON r.cover_photo_id = p.id
        ORDER BY r.updated_at DESC
      `, (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 获取配方详情
  getRecipeById(recipeId) {
    return new Promise((resolve, reject) => {
      this.db.get(`
        SELECT r.*, p.file_path as cover_photo_path, p.thumbnail_path as cover_thumbnail_path
        FROM recipes r
        LEFT JOIN photos p ON r.cover_photo_id = p.id
        WHERE r.id = ?
      `, [recipeId], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  // 从照片识别配方
  recognizeRecipeFromPhoto(photoId) {
    return new Promise((resolve, reject) => {
      this.db.get(`
        SELECT film_mode, white_balance, dynamic_range,
               sharpness, saturation, contrast, clarity,
               shadow_tone, highlight_tone, noise_reduction, grain_effect
        FROM photos
        WHERE id = ?
      `, [photoId], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  // 添加照片到配方
  addPhotoToRecipe(photoId, recipeId) {
    return new Promise((resolve, reject) => {
      const stmt = this.db.prepare(`
        INSERT INTO photo_recipes (photo_id, recipe_id)
        VALUES (?, ?)
        ON CONFLICT DO NOTHING
      `);
      
      stmt.run([photoId, recipeId], (err) => {
        if (err) {
          reject(err);
        } else {
          // 更新配方的照片计数
          this.db.run(`
            UPDATE recipes 
            SET photo_count = (SELECT COUNT(*) FROM photo_recipes WHERE recipe_id = ?),
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `, [recipeId, recipeId]);
          resolve({ success: true });
        }
      });
      stmt.finalize();
    });
  }

  // 从配方移除照片
  removePhotoFromRecipe(photoId, recipeId) {
    return new Promise((resolve, reject) => {
      const stmt = this.db.prepare('DELETE FROM photo_recipes WHERE photo_id = ? AND recipe_id = ?');
      
      stmt.run([photoId, recipeId], (err) => {
        if (err) {
          reject(err);
        } else {
          // 更新配方的照片计数
          this.db.run(`
            UPDATE recipes 
            SET photo_count = (SELECT COUNT(*) FROM photo_recipes WHERE recipe_id = ?),
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `, [recipeId, recipeId]);
          resolve({ success: true });
        }
      });
      stmt.finalize();
    });
  }

  // 获取配方的所有照片
  getPhotosByRecipe(recipeId, limit = 1000, offset = 0) {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT p.*, d.name as directory_name
        FROM photos p
        JOIN photo_recipes pr ON p.id = pr.photo_id
        JOIN directories d ON p.directory_id = d.id
        WHERE pr.recipe_id = ? AND p.is_hidden = 0
        ORDER BY p.date_time DESC
        LIMIT ? OFFSET ?
      `, [recipeId, limit, offset], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 获取配方的照片数量
  getRecipePhotoCount(recipeId) {
    return new Promise((resolve, reject) => {
      this.db.get(`
        SELECT COUNT(*) as count
        FROM photo_recipes
        WHERE recipe_id = ?
      `, [recipeId], (err, result) => {
        if (err) {
          reject(err);
        } else {
          resolve(result.count || 0);
        }
      });
    });
  }

  // 获取照片所属的所有配方
  getPhotoRecipes(photoId) {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT r.* FROM recipes r
        JOIN photo_recipes pr ON r.id = pr.recipe_id
        WHERE pr.photo_id = ?
        ORDER BY r.name
      `, [photoId], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 切换配方收藏状态
  toggleRecipeFavorite(recipeId) {
    return new Promise((resolve, reject) => {
      this.db.get(`
        UPDATE recipes 
        SET is_favorite = NOT is_favorite,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        RETURNING is_favorite
      `, [recipeId], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  // 搜索配方
  searchRecipes(query) {
    return new Promise((resolve, reject) => {
      const searchTerm = `%${query}%`;
      this.db.all(`
        SELECT r.*, p.file_path as cover_photo_path, p.thumbnail_path as cover_thumbnail_path
        FROM recipes r
        LEFT JOIN photos p ON r.cover_photo_id = p.id
        WHERE r.name LIKE ? OR r.description LIKE ? OR r.film_mode LIKE ?
        ORDER BY r.updated_at DESC
      `, [searchTerm, searchTerm, searchTerm], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // 更新照片缩略图路径
  updatePhotoThumbnailPath(photoId, thumbnailPath) {
    return new Promise((resolve, reject) => {
      this.db.run(
        'UPDATE photos SET thumbnail_path = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [thumbnailPath, photoId],
        (err) => {
          if (err) {
            reject(err);
          } else {
            resolve({ success: true });
          }
        }
      );
    });
  }

  // 获取目录下所有照片
  getAllPhotosByDirectory(directoryId) {
    return new Promise((resolve, reject) => {
      this.db.all(
        'SELECT * FROM photos WHERE directory_id = ? AND is_hidden = 0 ORDER BY date_time DESC',
        [directoryId],
        (err, rows) => {
          if (err) {
            reject(err);
          } else {
            resolve(rows);
          }
        }
      );
    });
  }

  // 获取收藏照片
  getFavoritePhotos() {
    return new Promise((resolve, reject) => {
      this.db.all(
        'SELECT * FROM photos WHERE is_favorite = 1 AND is_hidden = 0 ORDER BY date_time DESC',
        [],
        (err, rows) => {
          if (err) {
            reject(err);
          } else {
            resolve(rows);
          }
        }
      );
    });
  }

  // 关闭数据库
  close() {
    return new Promise((resolve, reject) => {
      this.db.close((err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });
  }
}

module.exports = PhotoDatabase;
