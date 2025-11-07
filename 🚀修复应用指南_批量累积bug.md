# 🚀 快速应用指南 - 批量累积Bug修复

## ⚡ 3步修复超大批次问题

### 问题症状
```
❌ JSON 文件过大（1628.46MB），请使用更小的批次或压缩
❌ 批次累积：20 → 629 → 1628MB → 崩溃
```

---

## 步骤1：重启Python服务器（应用修复）

```bash
cd lite/speckleifc-main

# Ctrl+C 停止当前服务器

# 重启
python start_web_server.py
```

**修复内容：**
- ✅ 异常前自动清空bucket
- ✅ 防止对象无限累积
- ✅ 打印"放弃XX个对象"警告

---

## 步骤2：重启Node.js服务器（应用修复）

```bash
cd lite/server

# Ctrl+C 停止当前服务器

# 重启
npm run dev
```

**修复内容：**
- ✅ 限制从512MB提高到1536MB
- ✅ 超过500MB时发出警告
- ✅ 提供详细的诊断信息

---

## 步骤3：重新上传（验证修复）

### 方法A：前端上传
```
1. 访问 http://localhost:3003
2. 选择之前失败的IFC文件
3. 点击"上传并查看"
4. 观察日志
```

### 方法B：继续之前的任务
```
Python端会自动继续上传
观察批次大小是否正常（< 50MB）
```

---

## ✅ 验证修复成功

### 正常日志（Python）
```
📤 [批次 2054] 上传 20 个对象...
✅ [批次 2054] 成功上传 21 个对象 (大小: 0.21MB, 耗时: 0.08秒)
```

### 失败恢复日志（Python）
```
❌ [批次 2055] 上传失败: 500 - Internal Server Error
⚠️ [批次 2055] 放弃 20 个对象（重试失败）  ← 新增！
📤 [批次 2056] 上传 20 个对象...  ← bucket已清空，继续正常
```

### 警告日志（Node.js）
```
⚠️ 警告：接收到超大批次（628.46MB）  ← 新增！
   这可能是 Python 端批量控制失败导致的
   正常批次应该 < 50MB（batch_size=20）
```

---

## 🎯 预期效果

### 修复前
- ❌ 批次累积：20 → 629 → 1628MB
- ❌ Node.js崩溃
- ❌ 整个上传失败

### 修复后
- ✅ 批次始终保持在20个对象左右
- ✅ 偶尔失败但立即恢复
- ✅ 整体上传成功

---

## 💡 常见问题

### Q: 我的上传还是失败？
**A:** 检查批次大小：
```bash
# 查看Node.js日志
# 如果看到 "接收到超大批次（XXX MB）"
# 说明Python端还在累积

# 确保Python服务器已重启
# 检查修复是否正确应用
```

### Q: 会丢失对象吗？
**A:** 可能会：
- 失败的批次（~20个对象）会被放弃
- 但不会影响其他批次
- 可以重新上传（自动去重）

### Q: 如何调优？
**A:** 根据网络质量调整batch_size：

**文件：** `lite/speckleifc-main/src/speckleifc/lite_converter.py`
```python
# 行88-95
transport = LiteTransport(
    server_url=self.server_url,
    stream_id=self.stream_id,
    batch_size=10,  # 改小：5, 10, 15
    progress_callback=upload_progress
)
```

**建议：**
- 网络好：batch_size=20
- 网络一般：batch_size=10
- 网络差：batch_size=5

---

## 📊 监控指标

### 健康状态
```
批次大小：0.1-50MB     ✅ 健康
批次大小：50-100MB     ⚠️ 注意（可能有大Mesh）
批次大小：100-500MB    ⚠️ 警告（检查Python）
批次大小：> 500MB      ❌ 异常（累积bug）
```

### 成功率
```
成功率 > 95%：✅ 优秀
成功率 80-95%：⚠️ 一般（网络不稳）
成功率 < 80%：❌ 差（检查配置）
```

---

## 🔧 故障排除

### 问题1：还是出现超大批次

**检查：**
```bash
# 1. 确认Python服务器已重启
ps aux | grep python

# 2. 查看Python代码是否正确
grep -A 3 "放弃.*个对象" lite/speckleifc-main/src/speckleifc/lite_transport.py
```

**解决：**
```bash
# 重新应用修复
cd lite/speckleifc-main
git diff src/speckleifc/lite_transport.py  # 查看修改
python start_web_server.py  # 重启
```

### 问题2：Node.js还是拒绝

**检查：**
```bash
# 查看Node.js代码
grep "1536" lite/server/src/routes/objects.js
```

**解决：**
```bash
# 确保修复正确
cd lite/server
npm run dev  # 重启
```

### 问题3：上传很慢

**原因：**
- 批次太小（batch_size < 10）
- 网络延迟高

**解决：**
```python
# 增加batch_size
batch_size=20  # 或更大
```

---

## ✅ 完成清单

- [ ] Python服务器已重启
- [ ] Node.js服务器已重启
- [ ] 观察到正常批次大小（< 50MB）
- [ ] 没有出现1GB+的超大批次
- [ ] 上传成功完成

**全部完成？恭喜，修复成功！** 🎉

---

**文档版本：** v1.0  
**修复日期：** 2024-11-07  
**适用版本：** Speckle Lite Server + speckleifc-main

**有问题？查看详细文档：** `🔧Python批量累积bug修复.md`

