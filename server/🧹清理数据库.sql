-- 清理数据库中的测试数据
-- 在重新上传IFC文件前运行此脚本

-- 删除所有commits
DELETE FROM commits WHERE stream_id = '222';

-- 删除所有objects
DELETE FROM objects WHERE stream_id = '222';

-- 删除stream（可选）
-- DELETE FROM streams WHERE id = '222';

-- 显示剩余数据
SELECT 
  s.id as stream_id,
  s.name,
  COUNT(DISTINCT o.id) as object_count,
  COUNT(DISTINCT c.id) as commit_count
FROM streams s
LEFT JOIN objects o ON s.id = o.stream_id
LEFT JOIN commits c ON s.id = c.stream_id
WHERE s.id = '222'
GROUP BY s.id, s.name;

-- 如果想清理所有stream的数据：
-- TRUNCATE TABLE commits CASCADE;
-- TRUNCATE TABLE objects CASCADE;
-- TRUNCATE TABLE streams CASCADE;

