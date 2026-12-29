# TuTu Code Block · 体验笔记

在实时预览中点击语言、标题或行号，再切换到阅读视图和源码模式对照。所有示例都无需执行。

## Java

```java title:"Greeting.java" hl:3
class Greeting {
    public static void main(String[] args) {
        System.out.println("你好，世界");
    }
}
```

## Shell

```bash title:"health-check.sh"
#!/usr/bin/env bash
service='report-service'
printf '%s\n' \
    "服务 = $service" \
    "This intentionally long line illustrates how wrapping changes the display of a long command without adding any newline characters to the Markdown source or the clipboard."
```

## SQL

```sql title:"慢请求统计" hl:4
SELECT service, COUNT(*) AS slow_count
FROM request_log
WHERE duration_ms >= 500
GROUP BY service
ORDER BY service;
```

## 试试选语言

点击下方代码块的语言标签，搜索 JSON。

```
{"service": "demo", "ready": true}
```

## 试试插入

选中下一行，打开命令面板，搜索 TuTu，选择 SQL。

SELECT 42 AS answer;
