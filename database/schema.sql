-- Speckle Server Lite 数据库表结构
-- 简化版本，只包含核心功能

-- 删除已存在的表
DROP TABLE IF EXISTS commits CASCADE;
DROP TABLE IF EXISTS objects CASCADE;
DROP TABLE IF EXISTS streams CASCADE;

-- =====================================================
-- 表1: streams (项目/流)
-- =====================================================
CREATE TABLE streams (
  id VARCHAR(255) PRIMARY KEY,
  name VARCHAR(500) NOT NULL,
  description TEXT,
  is_public BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 添加索引
CREATE INDEX idx_streams_created_at ON streams(created_at);

-- =====================================================
-- 表2: objects (对象数据)
-- =====================================================
CREATE TABLE objects (
  id VARCHAR(32) PRIMARY KEY,                    -- 对象ID（MD5哈希）
  stream_id VARCHAR(255) NOT NULL,               -- 所属流ID
  speckle_type VARCHAR(500),                     -- Speckle类型
  total_children_count INTEGER DEFAULT 0,        -- 子对象总数
  total_children_count_by_depth JSONB,          -- 按深度统计的子对象数
  data JSONB NOT NULL,                          -- 完整对象数据（JSONB格式）
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- 外键约束
  FOREIGN KEY (stream_id) REFERENCES streams(id) ON DELETE CASCADE,
  
  -- 唯一约束（同一个对象在同一个流中只能有一份）
  UNIQUE (id, stream_id)
);

-- 添加索引优化查询性能
CREATE INDEX idx_objects_stream_id ON objects(stream_id);
CREATE INDEX idx_objects_created_at ON objects(created_at);
CREATE INDEX idx_objects_speckle_type ON objects(speckle_type);

-- GIN 索引用于 JSONB 查询优化
CREATE INDEX idx_objects_data ON objects USING GIN(data);

-- 用于子对象查询的索引
CREATE INDEX idx_objects_closure ON objects USING GIN((data->'__closure'));

COMMENT ON TABLE objects IS '存储所有 Speckle 对象数据';
COMMENT ON COLUMN objects.id IS '对象唯一标识（32位MD5哈希）';
COMMENT ON COLUMN objects.stream_id IS '所属项目/流ID';
COMMENT ON COLUMN objects.speckle_type IS 'Speckle对象类型，如 Objects.Geometry.Mesh';
COMMENT ON COLUMN objects.data IS '完整对象数据，JSON格式，包含所有属性';
COMMENT ON COLUMN objects.total_children_count IS '从 __closure 计算的子对象总数';

-- =====================================================
-- 表3: commits (版本提交)
-- =====================================================
CREATE TABLE commits (
  id VARCHAR(32) PRIMARY KEY,                    -- Commit ID
  stream_id VARCHAR(255) NOT NULL,               -- 所属流ID
  referenced_object VARCHAR(32) NOT NULL,        -- 根对象ID
  author VARCHAR(255),                           -- 作者
  message TEXT,                                  -- 提交信息
  source_application VARCHAR(255),               -- 来源应用
  total_children_count INTEGER DEFAULT 0,        -- 总子对象数
  parents JSONB,                                 -- 父提交ID数组
  branch_name VARCHAR(255) DEFAULT 'main',       -- 分支名称
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- 外键约束
  FOREIGN KEY (stream_id) REFERENCES streams(id) ON DELETE CASCADE,
  FOREIGN KEY (referenced_object, stream_id) REFERENCES objects(id, stream_id)
);

-- 添加索引
CREATE INDEX idx_commits_stream_id ON commits(stream_id);
CREATE INDEX idx_commits_referenced_object ON commits(referenced_object);
CREATE INDEX idx_commits_branch_name ON commits(branch_name);
CREATE INDEX idx_commits_created_at ON commits(created_at);

COMMENT ON TABLE commits IS 'Commit版本记录';
COMMENT ON COLUMN commits.referenced_object IS '指向根对象的ID';
COMMENT ON COLUMN commits.parents IS '父提交ID数组，用于版本追踪';

-- =====================================================
-- 视图：方便查询
-- =====================================================

-- 对象统计视图
CREATE OR REPLACE VIEW v_stream_stats AS
SELECT 
  s.id,
  s.name,
  COUNT(DISTINCT o.id) as object_count,
  COUNT(DISTINCT c.id) as commit_count,
  MAX(c.created_at) as last_commit_at
FROM streams s
LEFT JOIN objects o ON s.id = o.stream_id
LEFT JOIN commits c ON s.id = c.stream_id
GROUP BY s.id, s.name;

-- =====================================================
-- 辅助函数
-- =====================================================

-- 函数：生成对象ID（如果需要在数据库层生成）
CREATE OR REPLACE FUNCTION generate_object_id(obj_data JSONB)
RETURNS VARCHAR(32) AS $$
BEGIN
  RETURN md5(obj_data::text);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 函数：计算对象的子对象数量
CREATE OR REPLACE FUNCTION calculate_children_count(obj_data JSONB)
RETURNS INTEGER AS $$
BEGIN
  RETURN jsonb_object_keys(obj_data->'__closure')::text[]::integer
    WHEN obj_data->'__closure' IS NOT NULL 
    ELSE 0;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- =====================================================
-- 默认数据
-- =====================================================

-- 插入默认流（用于测试）
INSERT INTO streams (id, name, description, is_public) VALUES
  ('default-stream', '默认项目', '用于测试的默认项目', true);

-- =====================================================
-- 权限设置
-- =====================================================

-- 如果使用特定用户，授予权限
-- GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO speckle_lite;
-- GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO speckle_lite;

COMMENT ON SCHEMA public IS 'Speckle Server Lite Schema - v1.0';

