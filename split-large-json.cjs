/**
 * 分割大型 JSON 文件为多个小文件
 * 用法: node split-large-json.cjs input.json [chunk-size-mb]
 */

const fs = require('fs');
const StreamArray = require('stream-json/streamers/StreamArray');

const inputFile = process.argv[2];
const chunkSizeMB = parseInt(process.argv[3] || '100'); // 默认每个文件 100 MB

if (!inputFile) {
  console.log('用法: node split-large-json.cjs <input.json> [chunk-size-mb]');
  console.log('示例: node split-large-json.cjs output.json 100');
  console.log('');
  console.log('参数:');
  console.log('  input.json      - 输入的大型 JSON 文件');
  console.log('  chunk-size-mb   - 每个分片的大小（MB），默认 100');
  process.exit(1);
}

if (!fs.existsSync(inputFile)) {
  console.error('❌ 文件不存在:', inputFile);
  process.exit(1);
}

const baseName = inputFile.replace(/\.json$/, '');
const fileSize = fs.statSync(inputFile).size;
const fileSizeMB = (fileSize / 1024 / 1024).toFixed(2);

console.log('📄 输入文件:', inputFile);
console.log('📦 文件大小:', fileSizeMB, 'MB');
console.log('🔪 分片大小:', chunkSizeMB, 'MB');
console.log('');
console.log('🔄 开始分割...');
console.log('');

let currentChunk = [];
let currentChunkSize = 0;
let chunkIndex = 0;
let totalObjects = 0;
const maxChunkSize = chunkSizeMB * 1024 * 1024;

const pipeline = fs.createReadStream(inputFile).pipe(StreamArray.withParser());

pipeline.on('data', ({ value }) => {
  totalObjects++;
  const objString = JSON.stringify(value);
  const objSize = Buffer.byteLength(objString, 'utf8');
  
  // 检查是否需要保存当前分片
  if (currentChunkSize + objSize > maxChunkSize && currentChunk.length > 0) {
    saveChunk();
  }
  
  currentChunk.push(value);
  currentChunkSize += objSize;
  
  // 每1000个对象显示一次进度
  if (totalObjects % 1000 === 0) {
    const progress = `   已处理: ${totalObjects} 个对象，当前分片: ${(currentChunkSize / 1024 / 1024).toFixed(2)} MB`;
    process.stdout.write('\r' + progress);
  }
});

pipeline.on('end', () => {
  // 保存最后一个分片
  if (currentChunk.length > 0) {
    saveChunk();
  }
  
  console.log('');
  console.log('');
  console.log('✅ 分割完成！');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 统计信息:');
  console.log('   总对象数:', totalObjects);
  console.log('   分片数量:', chunkIndex);
  console.log('   输出文件:');
  for (let i = 0; i < chunkIndex; i++) {
    const filename = `${baseName}_part${i + 1}.json`;
    const size = (fs.statSync(filename).size / 1024 / 1024).toFixed(2);
    console.log(`   - ${filename} (${size} MB)`);
  }
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
  console.log('🚀 下一步:');
  console.log('   node compress-json.cjs ' + baseName + '_part1.json');
  console.log('   或运行: compress-all-parts.bat');
});

pipeline.on('error', (err) => {
  console.error('');
  console.error('❌ 处理失败:', err.message);
  process.exit(1);
});

function saveChunk() {
  chunkIndex++;
  const outputFile = `${baseName}_part${chunkIndex}.json`;
  
  console.log('');
  console.log(`💾 保存分片 ${chunkIndex}: ${outputFile} (${(currentChunkSize / 1024 / 1024).toFixed(2)} MB, ${currentChunk.length} 个对象)`);
  
  fs.writeFileSync(outputFile, JSON.stringify(currentChunk, null, 0));
  
  // 重置当前分片
  currentChunk = [];
  currentChunkSize = 0;
}

