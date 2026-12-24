# 高校自定义规则 JSON 字段说明

页面可导入、导出本目录中的 JSON。文件只在浏览器本地读取，不会上传。

未写出的字段沿用当前标准版本的内置默认值。无法识别的字段会被忽略，并在页面提示。

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `name` | 字符串 | 规则名称，仅用于显示 |
| `standard` | `"2025"` 或 `"2015"` | 标准版本。影响默认姓氏大小写和默认标点方案 |
| `punctuationScheme` | 见下表 | 标点宽度方案 |
| `checkPublicationPlace` | 布尔 | 是否检查图书、学位论文、会议录、报告的出版地 / 保存地 |
| `checkJournalVolumeIssuePages` | 布尔 | 是否检查期刊年、卷期、页码 |
| `checkOnlineAccess` | 布尔 | 是否检查网络文献获取路径 |
| `checkCitationDateForEb` | 布尔 | 是否检查网站/网页、数据集、预印本的引用日期 |
| `authorTruncation` | 布尔 | 是否提示作者超过上限仍未截断 |
| `maxAuthorsListed` | 数字 | 截断前保留的作者人数，默认 3 |
| `westernSurnameStyle` | `"initial-cap"` 或 `"all-caps"` | 西文个人责任者姓的大小写口径 |
| `spaceAfterDot` | 布尔 | 是否检查分隔圆点后的空格 |
| `checkNumbering` | 布尔 | 是否提示顺序编码重复与跳号 |
| `requireTypeTag` | 布尔 | 缺少 `[J]`/`[M]` 等标识时，是记为问题还是仅提示人工确认 |
| `notes` | 字符串 | 备注，工具不使用 |

## `punctuationScheme` 取值

| 值 | 界面名称 | 说明 |
| --- | --- | --- |
| `mixed-circulated` | 流传示例所呈现的混合宽度 | 2025 默认。中文作者逗号、副题名冒号按全角；出版地后冒号、出版年前逗号按半角并保留后空格；英文作者之间按半角逗号 |
| `fullwidth-2025-common` | 常见 2025 解读（全角化结构标点） | 结构逗号、冒号、分号、圆括号按全角。这是二手解读，不是已核实的官方明文 |
| `halfwidth-2015` | 2015 半角方案 | 结构标点半角，半角逗号、冒号后保留空格 |
| `journal-zh-full-en-half` | 期刊自称方案（中文全角 / 英文半角） | 对应部分期刊自称依据 2025 版的体例，不是国家标准原文 |

标点宽度争议与核对日期见 [RULES.md](RULES.md)。无论导入哪套规则，修复都只生成建议，必须经过 Diff 和人工确认。
