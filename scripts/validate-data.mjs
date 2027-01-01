// 校验 assets/js/data.js 的 251 城数据与本地图片资源是否完整一致。
// 用法：node scripts/validate-data.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = path.join(root, 'assets/js/data.js');
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(dataPath, 'utf8'), ctx);
const data = ctx.window.SUIYU_DATA;

const errors = [];
if (!data || !Array.isArray(data.cities)) {
  console.error('data.js 缺少 SUIYU_DATA.cities');
  process.exit(1);
}

const dims = data.dimensions || [];
const required = ['id', 'name', 'en', 'country', 'region', 'group', 'vibe', 'tagline', 'intro', 'bestTime', 'days', 'budget', 'language', 'currency', 'timezone', 'heroTitle', 'heroSub', 'heroKicker'];
const groups = new Set(['china', 'asia', 'world']);
const continents = new Set(['中国', '亚洲', '欧洲', '北美洲', '南美洲', '非洲', '大洋洲']);
const ids = new Set();
const exists = (rel) => fs.existsSync(path.join(root, rel));

for (const city of data.cities) {
  const tag = city.id || '(missing id)';
  if (!city.id) errors.push(`${tag}: 缺少 id`);
  if (ids.has(city.id)) errors.push(`${tag}: id 重复`);
  ids.add(city.id);
  for (const key of required) {
    if (typeof city[key] !== 'string' || !city[key].trim()) errors.push(`${tag}: 缺少 ${key}`);
  }
  if (!groups.has(city.group)) errors.push(`${tag}: group 非法 ${city.group}`);
  if (!continents.has(city.continent)) errors.push(`${tag}: continent 非法 ${city.continent}`);

  if (!city.scores || typeof city.scores !== 'object') {
    errors.push(`${tag}: 缺少 scores`);
  } else {
    for (const dim of dims) {
      const value = city.scores[dim.key];
      if (typeof value !== 'number' || value < 1 || value > 10) errors.push(`${tag}: scores.${dim.key} 非法`);
    }
  }

  if (!city.handbook || typeof city.handbook !== 'object') {
    errors.push(`${tag}: 缺少 handbook`);
  } else {
    for (const dim of dims) {
      if (!city.handbook[dim.key] || !city.handbook[dim.key].text) errors.push(`${tag}: handbook.${dim.key} 缺少 text`);
    }
  }

  if (!Array.isArray(city.stars) || city.stars.length === 0) {
    errors.push(`${tag}: stars 为空`);
  } else {
    for (const star of city.stars) {
      if (!star || !star.name || !star.time || !star.note) errors.push(`${tag}: stars 条目缺少字段`);
    }
  }
  if (!city.guide || !city.guide.start || !city.guide.depart || !city.guide.route || !city.guide.tip) {
    errors.push(`${tag}: guide 不完整`);
  }

  if (city.img && !/^https?:\/\//.test(city.img) && !exists(city.img)) errors.push(`${tag}: 主图不存在 ${city.img}`);
  const thumb = city.thumb || `assets/img/thumbs/${city.id}.jpg`;
  if (!/^https?:\/\//.test(thumb) && !exists(thumb)) errors.push(`${tag}: 缩略图不存在 ${thumb}`);
  for (const field of ['img2', 'mapImg', 'mapThumb']) {
    const rel = city[field];
    if (rel && !/^https?:\/\//.test(rel) && !exists(rel)) errors.push(`${tag}: ${field} 不存在 ${rel}`);
  }
}

for (const key of ['carousel', 'atlasFeatured']) {
  for (const id of data[key] || []) {
    if (!ids.has(id)) errors.push(`${key}: 引用了不存在的城市 ${id}`);
  }
}

const byGroup = {};
const byContinent = {};
for (const city of data.cities) {
  byGroup[city.group] = (byGroup[city.group] || 0) + 1;
  byContinent[city.continent] = (byContinent[city.continent] || 0) + 1;
}

if (errors.length) {
  console.error(`数据校验失败：${errors.length} 个问题`);
  for (const error of errors.slice(0, 80)) console.error(' - ' + error);
  if (errors.length > 80) console.error(` ... 其余 ${errors.length - 80} 个问题未显示`);
  process.exit(1);
}

console.log(`数据校验通过：${data.cities.length} 个目的地`);
console.log('分组：' + JSON.stringify(byGroup));
console.log('大洲：' + JSON.stringify(byContinent));
