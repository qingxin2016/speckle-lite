-- 诊断 Viewer 加载问题
-- 检查 stream_id = '222' 的数据

-- 1. 检查 Commits 表
SELECT 
    'Commits' as table_name,
    id,
    stream_id,
    referenced_object,
    message,
    created_at
FROM commits 
WHERE stream_id = '222'
ORDER BY created_at DESC
LIMIT 5;

-- 2. 检查根对象
SELECT 
    'Root Object' as type,
    id,
    speckle_type,
    total_children_count,
    jsonb_typeof(data->'id') as id_type,  -- 检查id字段类型
    data->'id' as id_value,
    data->'speckle_type' as speckle_type_value
FROM objects 
WHERE stream_id = '222' 
    AND total_children_count > 0
ORDER BY total_children_count DESC
LIMIT 1;

-- 3. 检查一些子对象的id类型
SELECT 
    'Sample Objects' as type,
    id,
    speckle_type,
    jsonb_typeof(data->'id') as id_type_in_data,
    CASE 
        WHEN jsonb_typeof(data->'id') = 'string' THEN '✅ 正确'
        WHEN jsonb_typeof(data->'id') = 'number' THEN '❌ 错误:数字'
        WHEN jsonb_typeof(data->'id') IS NULL THEN '❌ 错误:缺失'
        ELSE '❌ 错误:' || jsonb_typeof(data->'id')
    END as status
FROM objects 
WHERE stream_id = '222'
LIMIT 10;

-- 4. 统计id字段类型
SELECT 
    '字段类型统计' as type,
    jsonb_typeof(data->'id') as id_type,
    COUNT(*) as count,
    ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) as percentage
FROM objects 
WHERE stream_id = '222'
GROUP BY jsonb_typeof(data->'id')
ORDER BY count DESC;

