/**
 * 分割 IFC 转换的 JSON 文件（单个根对象格式）
 * 用法: node split-ifc-json.cjs input.json [chunk-size-mb]
 */

const fs = require('fs');

const inputFile = process.argv[2];
const chunkSizeMB = parseInt(process.argv[3] || '100'); // 默认每个文件 100 MB

if (!inputFile) {
  console.log('用法: node split-ifc-json.cjs <input.json> [chunk-size-mb]');
  console.log('示例: node split-ifc-json.cjs output.json 100');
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
console.log('🔄 读取文件...');
console.log('⏳ 大文件需要几分钟，请耐心等待...');
console.log('');

const startTime = Date.now();

// 读取整个文件（流式读取对于需要解析的大 JSON 仍然需要全部加载）
let content = '';
const readStream = fs.createReadStream(inputFile, { encoding: 'utf8' });

readStream.on('data', (chunk) => {
  content += chunk;
  const currentMB = Buffer.byteLength(content, 'utf8') / 1024 / 1024;
  if (Math.floor(currentMB) % 100 === 0 && currentMB > 0) {
    process.stdout.write(`\r   已读取: ${currentMB.toFixed(2)} MB`);
  }
});

readStream.on('end', () => {
  console.log('');
  console.log('✅ 文件读取完成，开始解析 JSON...');
  
  try {
    const data = JSON.parse(content);
    content = null; // 释放内存
    
    console.log('✅ JSON 解析成功');
    console.log('📊 数据类型:', Array.isArray(data) ? '数组' : '对象');
    
    // 检查是否是 Speckle 格式的根对象
    if (!Array.isArray(data)) {
      console.log('🔍 检测到根对象格式，查找可分割的数据...');
      
      // 如果是单个对象，尝试提取可分割的部分
      // 通常 IFC 转换会有 renderMaterialProxies 等字段
      const allObjects = [];
      
      // 将根对象本身加入（去除大数组字段）
      const rootCopy = { ...data };
      
      // 查找可能包含大量对象的字段
      let foundElements = false;
      
      if (data.elements && Array.isArray(data.elements)) {
        console.log(`✅ 找到 elements 数组: ${data.elements.length} 个元素`);
        // 分批处理 elements
        splitElements(data.elements, baseName, chunkSizeMB);
        foundElements = true;
      }
      
      if (data['@elements'] && Array.isArray(data['@elements'])) {
        console.log(`✅ 找到 @elements 数组: ${data['@elements'].length} 个元素`);
        splitElements(data['@elements'], baseName, chunkSizeMB);
        foundElements = true;
      }
      
      if (!foundElements) {
        // 如果没有找到可分割的数组，将整个对象包装成数组
        console.log('⚠️  未找到可分割的数组字段');
        console.log('💡 将整个对象作为单个元素处理');
        
        const outputFile = `${baseName}_converted.json`;
        fs.writeFileSync(outputFile, JSON.stringify([data], null, 0));
        const size = (fs.statSync(outputFile).size / 1024 / 1024).toFixed(2);
        
        console.log('');
        console.log('✅ 转换完成！');
        console.log('📁 输出文件:', outputFile, `(${size} MB)`);
        console.log('');
        console.log('💡 建议：使用 GZIP 压缩后上传');
        console.log('   node compress-json.cjs', outputFile);
      }
      
    } else {
      // 如果已经是数组，直接分割
      console.log(`✅ 数组格式: ${data.length} 个对象`);
      splitElements(data, baseName, chunkSizeMB);
    }
    
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log('');
    console.log(`⏱️  总耗时: ${duration} 秒`);
    
  } catch (err) {
    console.error('');
    console.error('❌ JSON 解析失败:', err.message);
    console.error('');
    console.error('💡 可能的原因:');
    console.error('   1. 文件不是有效的 JSON 格式');
    console.error('   2. 文件过大导致内存不足');
    console.error('');
    console.error('💡 建议:');
    console.error('   1. 检查文件是否是完整的 JSON');
    console.error('   2. 增加 Node.js 内存限制: node --max-old-space-size=16384 split-ifc-json.cjs ...');
    process.exit(1);
  }
});

readStream.on('error', (err) => {
  console.error('❌ 读取文件失败:', err.message);
  process.exit(1);
});

function splitElements(elements, baseName, chunkSizeMB) {
  const maxChunkSize = chunkSizeMB * 1024 * 1024;
  let currentChunk = [];
  let currentChunkSize = 0;
  let chunkIndex = 0;
  
  console.log('');
  console.log('🔪 开始分割...');
  
  for (let i = 0; i < elements.length; i++) {
    const obj = elements[i];
    const objString = JSON.stringify(obj);
    const objSize = Buffer.byteLength(objString, 'utf8');
    
    // 检查是否需要保存当前分片
    if (currentChunkSize + objSize > maxChunkSize && currentChunk.length > 0) {
      saveChunk(currentChunk, baseName, ++chunkIndex, currentChunkSize);
      currentChunk = [];
      currentChunkSize = 0;
    }
    
    currentChunk.push(obj);
    currentChunkSize += objSize;
    
    // 显示进度
    if ((i + 1) % 1000 === 0) {
      process.stdout.write(`\r   已处理: ${i + 1} / ${elements.length} 对象 (${((i + 1) / elements.length * 100).toFixed(1)}%)`);
    }
  }
  
  // 保存最后一个分片
  if (currentChunk.length > 0) {
    saveChunk(currentChunk, baseName, ++chunkIndex, currentChunkSize);
  }
  
  console.log('');
  console.log('');
  console.log('✅ 分割完成！');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 统计信息:');
  console.log('   总对象数:', elements.length);
  console.log('   分片数量:', chunkIndex);
  console.log('   输出文件:');
  for (let i = 1; i <= chunkIndex; i++) {
    const filename = `${baseName}_part${i}.json`;
    const size = (fs.statSync(filename).size / 1024 / 1024).toFixed(2);
    console.log(`   - ${filename} (${size} MB)`);
  }
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
  console.log('🚀 下一步:');
  console.log('   compress-all-parts.bat');
}

function saveChunk(chunk, baseName, index, size) {
  const outputFile = `${baseName}_part${index}.json`;
  fs.writeFileSync(outputFile, JSON.stringify(chunk, null, 0));
  console.log('');
  console.log(`💾 保存分片 ${index}: ${outputFile} (${(size / 1024 / 1024).toFixed(2)} MB, ${chunk.length} 个对象)`);
}

