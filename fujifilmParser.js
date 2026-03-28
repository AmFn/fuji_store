const exifr = require('exifr');
const path = require('path');
const { ExifTool } = require('exiftool-vendored');

class FujifilmParser {
  constructor() {
    this.exiftool = new ExifTool();
  }

  /**
   * 解析富士相机照片
   * @param {string} filePath - 照片文件路径
   * @returns {Promise<Object>} 解析后的照片信息
   */
  async parsePhoto(filePath) {
    try {
      const isRaf = filePath.toLowerCase().endsWith('.raf');
      console.log('Parsing file:', filePath, '(RAF:', isRaf, ')');
      let metadata;
      
      if (isRaf) {
        // 使用 exiftool-vendored 解析 RAF 文件
        console.log('Using exiftool-vendored for RAF file');
        metadata = await this.exiftool.read(filePath);
        console.log('RAF metadata extracted:', metadata ? 'success' : 'failed');
      } else {
        // 使用 exifr 解析其他文件
        console.log('Using exifr for non-RAF file');
        metadata = await exifr.parse(filePath, {
          xmp: true,
          iptc: true,
          tiff: true,
          exif: true,
          icc: true,
          jfif: true,
          ihdr: true,
          xmp2: true
        });
        console.log('Non-RAF metadata extracted:', metadata ? 'success' : 'failed');
      }
      
      if (!metadata) {
        console.error('Exif parsing failed: No metadata found');
        throw new Error('No metadata found');
      }
      
      // 提取富士特有元数据
      const fujiData = this.extractFujifilmMetadata(metadata);
      
      // 提取基本 EXIF 数据
      const basicExif = this.extractBasicExif(metadata);
      
      return {
        ...basicExif,
        ...fujiData,
        fullMetadata: metadata
      };
    } catch (error) {
      console.error('Error parsing Fujifilm photo:', error);
      throw error;
    }
  }

  /**
   * 关闭 ExifTool 实例
   */
  async close() {
    await this.exiftool.end();
  }

  /**
   * 提取基本 EXIF 数据
   */
  extractBasicExif(metadata) {
    return {
      fileName: metadata.FileName || path.basename(metadata.SourceFile || ''),
      fileSize: metadata.FileSize || 0,
      imageWidth: metadata.ImageWidth || metadata.Width || 0,
      imageHeight: metadata.ImageHeight || metadata.Height || 0,
      cameraModel: metadata.Model || '',
      exposureTime: metadata.ExposureTime || '',
      fNumber: metadata.FNumber || '',
      iso: metadata.ISOSpeedRatings || metadata.ISO || '',
      focalLength: metadata.FocalLength || '',
      dateTime: metadata.DateTimeOriginal || metadata.CreateDate || metadata.DateTime || '',
      lensModel: metadata.LensModel || ''
    };
  }

  /**
   * 提取富士特有元数据
   */
  extractFujifilmMetadata(metadata) {
    const fujiData = {};

    // 富士特有标签解析（支持两种格式的键名）
    if (metadata.FujiFilm_Quality || metadata['FujiFilm:Quality']) {
      fujiData.quality = metadata.FujiFilm_Quality || metadata['FujiFilm:Quality'];
    }

    if (metadata.FujiFilm_Sharpness || metadata['FujiFilm:Sharpness']) {
      const value = metadata.FujiFilm_Sharpness || metadata['FujiFilm:Sharpness'];
      fujiData.sharpness = this.parseSharpness(value);
    }

    if (metadata.FujiFilm_WhiteBalance || metadata['FujiFilm:WhiteBalance']) {
      const value = metadata.FujiFilm_WhiteBalance || metadata['FujiFilm:WhiteBalance'];
      fujiData.whiteBalance = this.parseWhiteBalance(value);
    }

    if (metadata.FujiFilm_Saturation || metadata['FujiFilm:Saturation']) {
      const value = metadata.FujiFilm_Saturation || metadata['FujiFilm:Saturation'];
      fujiData.saturation = this.parseSaturation(value);
    }

    if (metadata.FujiFilm_Contrast || metadata['FujiFilm:Contrast']) {
      const value = metadata.FujiFilm_Contrast || metadata['FujiFilm:Contrast'];
      fujiData.contrast = this.parseContrast(value);
    }

    if (metadata.FujiFilm_ColorTemperature || metadata['FujiFilm:ColorTemperature']) {
      fujiData.colorTemperature = metadata.FujiFilm_ColorTemperature || metadata['FujiFilm:ColorTemperature'];
    }

    if (metadata.FujiFilm_Clarity || metadata['FujiFilm:Clarity']) {
      const value = metadata.FujiFilm_Clarity || metadata['FujiFilm:Clarity'];
      fujiData.clarity = this.parseClarity(value);
    }

    if (metadata.FujiFilm_FujiFlashMode || metadata['FujiFilm:FujiFlashMode']) {
      const value = metadata.FujiFilm_FujiFlashMode || metadata['FujiFilm:FujiFlashMode'];
      fujiData.flashMode = this.parseFlashMode(value);
    }

    if (metadata.FujiFilm_PictureMode || metadata['FujiFilm:PictureMode']) {
      const value = metadata.FujiFilm_PictureMode || metadata['FujiFilm:PictureMode'];
      fujiData.pictureMode = this.parsePictureMode(value);
    }

    if (metadata.FujiFilm_ShadowTone || metadata['FujiFilm:ShadowTone']) {
      const value = metadata.FujiFilm_ShadowTone || metadata['FujiFilm:ShadowTone'];
      fujiData.shadowTone = this.parseTone(value);
    }

    if (metadata.FujiFilm_HighlightTone || metadata['FujiFilm:HighlightTone']) {
      const value = metadata.FujiFilm_HighlightTone || metadata['FujiFilm:HighlightTone'];
      fujiData.highlightTone = this.parseTone(value);
    }

    if (metadata.FujiFilm_NoiseReduction || metadata['FujiFilm:NoiseReduction']) {
      const value = metadata.FujiFilm_NoiseReduction || metadata['FujiFilm:NoiseReduction'];
      fujiData.noiseReduction = this.parseNoiseReduction(value);
    }

    if (metadata.FujiFilm_GrainEffect || metadata['FujiFilm:GrainEffect']) {
      fujiData.grainEffect = metadata.FujiFilm_GrainEffect || metadata['FujiFilm:GrainEffect'];
    }

    if (metadata.FujiFilm_FilmMode || metadata['FujiFilm:FilmMode']) {
      fujiData.filmMode = metadata.FujiFilm_FilmMode || metadata['FujiFilm:FilmMode'];
    }

    if (metadata.FujiFilm_DynamicRange || metadata['FujiFilm:DynamicRange']) {
      fujiData.dynamicRange = metadata.FujiFilm_DynamicRange || metadata['FujiFilm:DynamicRange'];
    }

    return fujiData;
  }

  /**
   * 解析清晰度
   */
  parseSharpness(value) {
    const sharpnessMap = {
      0: '-4 (softest)',
      1: '-3 (very soft)',
      2: '-2 (soft)',
      3: '0 (normal)',
      4: '+2 (hard)',
      5: '+3 (very hard)',
      6: '+4 (hardest)',
      130: '-1 (medium soft)',
      132: '+1 (medium hard)',
      32768: 'Film Simulation',
      65535: 'n/a'
    };
    return sharpnessMap[value] || value;
  }

  /**
   * 解析白平衡
   */
  parseWhiteBalance(value) {
    const wbMap = {
      0: 'Auto',
      1: 'Auto (white priority)',
      2: 'Auto (ambiance priority)',
      256: 'Daylight',
      512: 'Cloudy',
      768: 'Daylight Fluorescent',
      769: 'Day White Fluorescent',
      770: 'White Fluorescent',
      771: 'Warm White Fluorescent',
      772: 'Living Room Warm White Fluorescent',
      1024: 'Incandescent',
      1280: 'Flash',
      1536: 'Underwater',
      3840: 'Custom',
      3841: 'Custom2',
      3842: 'Custom3',
      3843: 'Custom4',
      3844: 'Custom5',
      3824: 'Kelvin'
    };
    return wbMap[value] || value;
  }

  /**
   * 解析饱和度
   */
  parseSaturation(value) {
    const saturationMap = {
      0: '0 (normal)',
      128: '+1 (medium high)',
      192: '+3 (very high)',
      224: '+4 (highest)',
      256: '+2 (high)',
      384: '-1 (medium low)',
      512: 'Low',
      768: 'None (B&W)',
      769: 'B&W Red Filter',
      770: 'B&W Yellow Filter',
      771: 'B&W Green Filter',
      784: 'B&W Sepia',
      1024: '-2 (low)',
      1216: '-3 (very low)',
      1248: '-4 (lowest)',
      1280: 'Acros',
      1281: 'Acros Red Filter',
      1282: 'Acros Yellow Filter',
      1283: 'Acros Green Filter',
      32768: 'Film Simulation'
    };
    return saturationMap[value] || value;
  }

  /**
   * 解析对比度
   */
  parseContrast(value) {
    const contrastMap = {
      0: 'Normal',
      128: 'Medium High',
      256: 'High',
      384: 'Medium Low',
      512: 'Low',
      32768: 'Film Simulation'
    };
    return contrastMap[value] || value;
  }

  /**
   * 解析清晰度值
   */
  parseClarity(value) {
    const clarityMap = {
      '-5000': '-5',
      '-4000': '-4',
      '-3000': '-3',
      '-2000': '-2',
      '-1000': '-1',
      '0': '0',
      '1000': '1',
      '2000': '2',
      '3000': '3',
      '4000': '4',
      '5000': '5'
    };
    return clarityMap[value] || value;
  }

  /**
   * 解析闪光模式
   */
  parseFlashMode(value) {
    const flashMap = {
      0: 'Auto',
      1: 'On',
      2: 'Off',
      3: 'Red-eye reduction',
      4: 'External',
      16: 'Commander',
      32768: 'Not Attached',
      33056: 'TTL',
      33568: 'TTL Auto - Did not fire',
      39936: 'Manual',
      39968: 'Flash Commander',
      40064: 'Multi-flash',
      43296: '1st Curtain (front)',
      43680: 'TTL Slow - 1st Curtain (front)',
      43808: 'TTL Auto - 1st Curtain (front)',
      44064: 'TTL - Red-eye Flash - 1st Curtain (front)',
      44320: 'TTL Slow - Red-eye Flash - 1st Curtain (front)',
      44448: 'TTL Auto - Red-eye Flash - 1st Curtain (front)',
      51488: '2nd Curtain (rear)',
      51872: 'TTL Slow - 2nd Curtain (rear)',
      52000: 'TTL Auto - 2nd Curtain (rear)',
      52256: 'TTL - Red-eye Flash - 2nd Curtain (rear)',
      52512: 'TTL Slow - Red-eye Flash - 2nd Curtain (rear)',
      52640: 'TTL Auto - Red-eye Flash - 2nd Curtain (rear)',
      59680: 'High Speed Sync (HSS)'
    };
    return flashMap[value] || value;
  }

  /**
   * 解析拍摄模式
   */
  parsePictureMode(value) {
    const modeMap = {
      0: 'Auto',
      1: 'Portrait',
      2: 'Landscape',
      3: 'Macro',
      4: 'Sports',
      5: 'Night Scene',
      6: 'Program AE',
      7: 'Natural Light',
      8: 'Anti-blur',
      9: 'Beach & Snow',
      10: 'Sunset',
      11: 'Museum',
      12: 'Party',
      13: 'Flower',
      14: 'Text',
      15: 'Natural Light & Flash',
      16: 'Beach',
      17: 'Snow',
      18: 'Fireworks',
      19: 'Underwater',
      20: 'Portrait with Skin Correction',
      22: 'Panorama',
      23: 'Night (tripod)',
      24: 'Pro Low-light',
      25: 'Pro Focus',
      26: 'Portrait 2',
      27: 'Dog Face Detection',
      28: 'Cat Face Detection',
      48: 'HDR',
      64: 'Advanced Filter',
      256: 'Aperture-priority AE',
      512: 'Shutter speed priority AE',
      768: 'Manual'
    };
    return modeMap[value] || value;
  }

  /**
   * 解析阴影/高光色调
   */
  parseTone(value) {
    const toneMap = {
      '-64': '+4 (hardest)',
      '-48': '+3 (very hard)',
      '-32': '+2 (hard)',
      '-16': '+1 (medium hard)',
      '0': '0 (normal)',
      '16': '-1 (medium soft)',
      '32': '-2 (soft)'
    };
    return toneMap[value] || value;
  }

  /**
   * 解析降噪
   */
  parseNoiseReduction(value) {
    const nrMap = {
      64: 'Low',
      128: 'Normal',
      256: 'n/a',
      0: '0 (normal)',
      256: '+2 (strong)',
      384: '+1 (medium strong)',
      448: '+3 (very strong)',
      480: '+4 (strongest)',
      512: '-2 (weak)',
      640: '-1 (medium weak)',
      704: '-3 (very weak)',
      736: '-4 (weakest)'
    };
    return nrMap[value] || value;
  }
}

module.exports = FujifilmParser;
