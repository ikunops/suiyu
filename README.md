# 随遇 SUIYU · 把下一站交给偶然

251 个全球城市与区域的旅行图鉴：首页轮播 → 随机出发老虎机 → 城市旅行手册（重点区域地图 / 简要攻略 / 旅行档案）→ 城市图鉴。

**在线访问**：<https://ikunops.github.io/suiyu/> · 设计图预览：<https://ikunops.github.io/suiyu/design-preview.html>

纯静态站点：HTML + CSS + 原生 JS，数据在 `assets/js/data.js`，无后端、无数据库、无构建步骤。直接打开 `index.html` 即可运行。

- `index.html` — 可点击交互原型
- `design-preview.html` — PC / 手机端设计图预览
- `assets/` — 样式、脚本、251 城图片（Wikimedia Commons 等公开图源，部分城市仅有单张主图与缩略图）、OpenStreetMap 底图、字体
- `previews/` — 设计图截图
- `scripts/validate-data.mjs` — 校验 251 城数据字段、七维评分、城市手册与本地图片完整性（`node scripts/validate-data.mjs`）

城市评分与文案为概念设计示意数据；图片与地图仅作设计预览用途。
