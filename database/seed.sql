-- 示例数据 - 用于测试 Speckle Server Lite

-- 清理现有测试数据
DELETE FROM commits WHERE stream_id = 'test-stream';
DELETE FROM objects WHERE stream_id = 'test-stream';
DELETE FROM streams WHERE id = 'test-stream';

-- 创建测试流
INSERT INTO streams (id, name, description, is_public) VALUES
  ('test-stream', '测试 IFC 项目', '从 IFC 转换的测试项目', true);

-- 插入示例对象
-- 注意：这是一个简化的示例，实际从 IFC 转换会有更多对象

-- 根对象（Building）
INSERT INTO objects (id, stream_id, speckle_type, total_children_count, total_children_count_by_depth, data)
VALUES (
  'root123abc456def789012345678901',
  'test-stream',
  'Objects.BuiltElements.Revit.RevitInstance',
  3,
  '{"1": 2, "2": 1}',
  '{
    "id": "root123abc456def789012345678901",
    "speckle_type": "Objects.BuiltElements.Revit.RevitInstance",
    "name": "示例建筑",
    "category": "Building",
    "totalChildrenCount": 3,
    "__closure": {
      "mesh1abc456def789012345678901": 1,
      "mesh2abc456def789012345678901": 1,
      "data1abc456def789012345678901": 2
    },
    "elements": [
      {"referencedId": "mesh1abc456def789012345678901"},
      {"referencedId": "mesh2abc456def789012345678901"}
    ]
  }'::jsonb
);

-- 子对象1：Mesh
INSERT INTO objects (id, stream_id, speckle_type, total_children_count, total_children_count_by_depth, data)
VALUES (
  'mesh1abc456def789012345678901',
  'test-stream',
  'Objects.Geometry.Mesh',
  1,
  '{"1": 1}',
  '{
    "id": "mesh1abc456def789012345678901",
    "speckle_type": "Objects.Geometry.Mesh",
    "vertices": [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
    "faces": [3, 0, 1, 2, 3, 0, 2, 3],
    "colors": [],
    "totalChildrenCount": 1,
    "__closure": {
      "data1abc456def789012345678901": 1
    },
    "renderMaterial": {"referencedId": "data1abc456def789012345678901"}
  }'::jsonb
);

-- 子对象2：另一个Mesh
INSERT INTO objects (id, stream_id, speckle_type, total_children_count, total_children_count_by_depth, data)
VALUES (
  'mesh2abc456def789012345678901',
  'test-stream',
  'Objects.Geometry.Mesh',
  0,
  '{}',
  '{
    "id": "mesh2abc456def789012345678901",
    "speckle_type": "Objects.Geometry.Mesh",
    "vertices": [2, 0, 0, 3, 0, 0, 3, 1, 0, 2, 1, 0],
    "faces": [3, 0, 1, 2, 3, 0, 2, 3],
    "colors": [],
    "totalChildrenCount": 0,
    "__closure": null
  }'::jsonb
);

-- 子对象3：DataChunk（大数据块）
INSERT INTO objects (id, stream_id, speckle_type, total_children_count, total_children_count_by_depth, data)
VALUES (
  'data1abc456def789012345678901',
  'test-stream',
  'Speckle.Core.Models.DataChunk',
  0,
  '{}',
  '{
    "id": "data1abc456def789012345678901",
    "speckle_type": "Speckle.Core.Models.DataChunk",
    "data": [1.0, 2.0, 3.0, 4.0, 5.0],
    "totalChildrenCount": 0
  }'::jsonb
);

-- 创建提交记录
INSERT INTO commits (id, stream_id, referenced_object, author, message, source_application, total_children_count, branch_name)
VALUES (
  'commit1abc456def789012345678901',
  'test-stream',
  'root123abc456def789012345678901',
  'test-user',
  '初始导入 IFC 模型',
  'IFC Importer Lite',
  3,
  'main'
);

-- 验证数据
SELECT 
  s.name as stream_name,
  COUNT(o.id) as object_count,
  COUNT(c.id) as commit_count
FROM streams s
LEFT JOIN objects o ON s.id = o.stream_id
LEFT JOIN commits c ON s.id = c.stream_id
WHERE s.id = 'test-stream'
GROUP BY s.name;

-- 显示对象类型统计
SELECT 
  speckle_type,
  COUNT(*) as count,
  AVG(total_children_count) as avg_children
FROM objects
WHERE stream_id = 'test-stream'
GROUP BY speckle_type;

