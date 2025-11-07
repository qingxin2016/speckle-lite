/**
 * 压缩大型 JSON 文件
 * 用法: node compress-json.js input.json
 */

const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const inputFile = process.argv[2];

if (!inputFile) {
  console.log('用法: node compress-json.js <input.json>');
  console.log('示例: node compress-json.js output.json');
  process.exit(1);
}

if (!fs.existsSync(inputFile)) {
  console.error('❌ 文件不存在:', inputFile);
  process.exit(1);
}

const outputFile = inputFile + '.gz';
const fileSize = fs.statSync(inputFile).size;
const fileSizeMB = (fileSize / 1024 / 1024).toFixed(2);

console.log('📄 输入文件:', inputFile);
console.log('📦 文件大小:', fileSizeMB, 'MB');
console.log('');
console.log('🗜️  开始压缩（最高压缩级别）...');
console.log('⏳ 请等待，大文件可能需要几分钟...');
console.log('');

const startTime = Date.now();
let processedBytes = 0;
let lastProgress = 0;

const input = fs.createReadStream(inputFile);
const output = fs.createWriteStream(outputFile);
const gzip = zlib.createGzip({ level: 9 }); // 最高压缩级别

// 显示进度
input.on('data', (chunk) => {
  processedBytes += chunk.length;
  const progress = Math.floor((processedBytes / fileSize) * 100);
  if (progress > lastProgress && progress % 10 === 0) {
    console.log(`   进度: ${progress}% (${(processedBytes / 1024 / 1024).toFixed(2)} MB / ${fileSizeMB} MB)`);
    lastProgress = progress;
  }
});

input.pipe(gzip).pipe(output);

output.on('finish', () => {
  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  const compressedSize = fs.statSync(outputFile).size;
  const compressedSizeMB = (compressedSize / 1024 / 1024).toFixed(2);
  const ratio = ((1 - compressedSize / fileSize) * 100).toFixed(2);
  
  console.log('');
  console.log('✅ 压缩完成！');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📁 输出文件:', outputFile);
  console.log('📊 压缩统计:');
  console.log('   原始大小:', fileSizeMB, 'MB');
  console.log('   压缩后:', compressedSizeMB, 'MB');
  console.log('   压缩率:', ratio, '%');
  console.log('   耗时:', duration, '秒');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
  console.log('🚀 现在可以上传这个文件了:');
  console.log('   ', outputFile);
});

output.on('error', (err) => {
  console.error('❌ 压缩失败:', err.message);
  process.exit(1);
});

