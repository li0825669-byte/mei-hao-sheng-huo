
// 美好生活一体店 - 数据层
// 有 DATABASE_URL 时用 PostgreSQL（Render 上就是这样）；
// 没有时用 data/local-db.json（只供本地测试，Render 上不会用到）。
// 店面和后台读的是同一张 products 表，所以后台一改，店面刷新即同步。
const fs = require('fs');
const path = require('path');
const seed = require('./data/seed.json');

const usePg = Boolean(process.env.DATABASE_URL);
let pool = null;
if (usePg) {
  const { Pool } = require('pg');
  pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
}

const LOCAL_FILE = path.join(__dirname, 'data', 'local-db.json');
let local = null;
function loadLocal() {
  if (local) return local;
  try { local = JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf8')); }
  catch { local = { products: [], orders: [], settings: null, imports: [], seq: { product: 1, order: 1, import: 1 } }; }
  return local;
}
function saveLocal() { fs.writeFileSync(LOCAL_FILE, JSON.stringify(loadLocal(), null, 2)); }

function seedProducts() {
  return seed.products.map((p, i) => ({ ...p, id: i + 1, updatedAt: new Date().toISOString() }));
}
function seedSettings() { return { ...seed.settings }; }

async function init() {
  if (usePg) {
    await pool.query(`CREATE TABLE IF NOT EXISTS products(
      id SERIAL PRIMARY KEY, external_id TEXT UNIQUE, name_zh TEXT NOT NULL, name_en TEXT,
      category TEXT, category_label TEXT, description TEXT, description_en TEXT, brand TEXT, retailer TEXT,
      merchant_url TEXT, badge TEXT, price NUMERIC, original_price NUMERIC, stock INT,
      status TEXT DEFAULT 'on_sale', sort_order INT DEFAULT 0, is_test BOOLEAN DEFAULT false, image_url TEXT,
      updated_at TIMESTAMPTZ DEFAULT now())`);
    await pool.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url TEXT`);
    await pool.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS description_en TEXT`);
    await pool.query(`CREATE TABLE IF NOT EXISTS shop_settings(
      id INT PRIMARY KEY, store_name TEXT, hero_title TEXT, hero_pill TEXT, hero_subtitle TEXT,
      announcement TEXT, free_shipping_note TEXT, whatsapp_number TEXT, whatsapp_display TEXT)`);
    await pool.query(`CREATE TABLE IF NOT EXISTS orders(
      id SERIAL PRIMARY KEY, customer_name TEXT, customer_phone TEXT, note TEXT,
      status TEXT DEFAULT 'pending', total NUMERIC DEFAULT 0, created_at TIMESTAMPTZ DEFAULT now())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS order_items(
      id SERIAL PRIMARY KEY, order_id INT REFERENCES orders(id) ON DELETE CASCADE,
      product_id INT, name_zh TEXT, price NUMERIC, qty INT)`);
    await pool.query(`CREATE TABLE IF NOT EXISTS import_batches(
      id SERIAL PRIMARY KEY, created_at TIMESTAMPTZ DEFAULT now(), rows_applied INT DEFAULT 0, note TEXT)`);
    await pool.query(`CREATE TABLE IF NOT EXISTS site_meta(
      key TEXT PRIMARY KEY, value TEXT, updated_at TIMESTAMPTZ DEFAULT now())`);
    // 防误删重播种（2026-12-05 修复）：
    // 以前这里只看 products 表是不是空的，空了就自动重播种。2026-12-04 18:53
    // 表里的 11 条数据被清空后，启动时又悄悄播回了初始数据，店主删掉的测试
    // 商品回来了、填好的库存也被抹掉。现在播种只发生在“从未播种过的全新
    // 数据库”上：site_meta 里没有 seeded=1 标记，且 products 表是空的。
    // 标记一旦写下就永久有效；以后表就算被清空，也绝不再自动重播种。
    const meta = await pool.query(`SELECT value FROM site_meta WHERE key='seeded'`);
    const alreadySeeded = meta.rows.length > 0;
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM products');
    if (rows[0].n === 0 && !alreadySeeded && process.env.SEED_ON_START !== 'false') {
      for (const p of seed.products) {
        await pool.query(`INSERT INTO products(external_id,name_zh,name_en,category,category_label,description,description_en,brand,retailer,merchant_url,badge,price,original_price,stock,status,sort_order,is_test,image_url)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) ON CONFLICT (external_id) DO NOTHING`,
          [p.externalId, p.nameZh, p.nameEn, p.category, p.categoryLabel, p.description, p.descriptionEn || null, p.brand, p.retailer, p.merchantUrl, p.badge, p.price, p.originalPrice, p.stock, p.status, p.sortOrder, !!p.isTest, p.imageUrl || null]);
      }
      await pool.query(`INSERT INTO site_meta(key,value) VALUES('seeded','1') ON CONFLICT (key) DO UPDATE SET value='1', updated_at=now()`);
    } else if (rows[0].n > 0 && !alreadySeeded) {
      // 修复前就播种好的老数据库：表里已有商品、只是还没有标记。
      // 只补一个标记，不动任何商品数据；下次启动起，空表也不会再重播种。
      await pool.query(`INSERT INTO site_meta(key,value) VALUES('seeded','1') ON CONFLICT (key) DO NOTHING`);
    } else if (rows[0].n === 0 && alreadySeeded) {
      console.warn('[db] products 表是空的，但该数据库以前已经播种过，拒绝自动重播种，请在后台检查数据。');
    }
    const s = await pool.query('SELECT COUNT(*)::int AS n FROM shop_settings');
    if (s.rows[0].n === 0) {
      const st = seed.settings;
      await pool.query(`INSERT INTO shop_settings(id,store_name,hero_title,hero_pill,hero_subtitle,announcement,free_shipping_note,whatsapp_number,whatsapp_display)
        VALUES(1,$1,$2,$3,$4,$5,$6,$7,$8)`,
        [st.storeName, st.heroTitle, st.heroPill, st.heroSubtitle, st.announcement, st.freeShippingNote, st.whatsappNumber, st.whatsappDisplay]);
    }
    for (const p of seed.products) {
      if (p.descriptionEn) await pool.query(`UPDATE products SET description_en=$2 WHERE external_id=$1 AND (description_en IS NULL OR description_en='')`, [p.externalId, p.descriptionEn]);
    }
    return;
  }
  const db = loadLocal();
  // 本地文件同样只播种一次：db.seeded 标记写下后，商品被清空也不再自动重播种。
  if (db.products.length === 0 && !db.seeded && process.env.SEED_ON_START !== 'false') {
    db.products = seedProducts(); db.seq.product = db.products.length + 1;
    db.seeded = true;
  } else if (db.products.length > 0 && !db.seeded) {
    db.seeded = true; // 老数据文件：只补标记，不动商品
  } else if (db.products.length === 0 && db.seeded) {
    console.warn('[db] 本地商品是空的，但以前已经播种过，拒绝自动重播种。');
  }
  if (!db.settings) db.settings = seedSettings();
  saveLocal();
}

// ---- 行格式统一：数据库列名 -> 前端字段名 ----
function rowToProduct(r) {
  return {
    id: r.id, externalId: r.external_id ?? r.externalId, nameZh: r.name_zh ?? r.nameZh,
    nameEn: r.name_en ?? r.nameEn, category: r.category, categoryLabel: r.category_label ?? r.categoryLabel,
    description: r.description, descriptionEn: r.description_en ?? r.descriptionEn ?? null, brand: r.brand, retailer: r.retailer,
    merchantUrl: r.merchant_url ?? r.merchantUrl, badge: r.badge, imageUrl: r.image_url ?? r.imageUrl ?? null,
    price: r.price == null ? null : Number(r.price),
    originalPrice: r.original_price == null ? null : Number(r.original_price),
    stock: r.stock, status: r.status, sortOrder: r.sort_order ?? r.sortOrder,
    isTest: r.is_test ?? r.isTest ?? false,
    updatedAt: r.updated_at ?? r.updatedAt,
  };
}
function rowToSettings(r) {
  return {
    storeName: r.store_name ?? r.storeName, heroTitle: r.hero_title ?? r.heroTitle,
    heroPill: r.hero_pill ?? r.heroPill, heroSubtitle: r.hero_subtitle ?? r.heroSubtitle,
    announcement: r.announcement, freeShippingNote: r.free_shipping_note ?? r.freeShippingNote,
    whatsappNumber: r.whatsapp_number ?? r.whatsappNumber,
    whatsappDisplay: r.whatsapp_display ?? r.whatsappDisplay,
  };
}

async function listProducts() {
  if (usePg) {
    const { rows } = await pool.query('SELECT * FROM products ORDER BY sort_order ASC, id ASC');
    return rows.map(rowToProduct);
  }
  return loadLocal().products.slice().sort((a, b) => (a.sortOrder - b.sortOrder) || (a.id - b.id));
}
async function getStorefront() {
  const products = (await listProducts()).filter(p => p.status === 'on_sale');
  return { products, settings: await getSettings(), total: products.length, targetProducts: 100, maxProducts: 500 };
}
async function getSettings() {
  if (usePg) {
    const { rows } = await pool.query('SELECT * FROM shop_settings WHERE id=1');
    return rows.length ? rowToSettings(rows[0]) : seedSettings();
  }
  return loadLocal().settings || seedSettings();
}
async function updateSettings(s) {
  if (usePg) {
    await pool.query(`UPDATE shop_settings SET store_name=$1,hero_title=$2,hero_pill=$3,hero_subtitle=$4,announcement=$5,free_shipping_note=$6,whatsapp_number=$7,whatsapp_display=$8 WHERE id=1`,
      [s.storeName, s.heroTitle, s.heroPill, s.heroSubtitle, s.announcement, s.freeShippingNote, s.whatsappNumber, s.whatsappDisplay]);
  } else { const db = loadLocal(); db.settings = { ...db.settings, ...s }; saveLocal(); }
  return getSettings();
}
function numOrNull(v) { if (v === '' || v === undefined || v === null) return null; const n = Number(v); return Number.isFinite(n) ? n : null; }
async function createProduct(p) {
  if (usePg) {
    const { rows } = await pool.query(`INSERT INTO products(external_id,name_zh,name_en,category,category_label,description,description_en,brand,retailer,merchant_url,badge,price,original_price,stock,status,sort_order,is_test,image_url)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING *`,
      [p.externalId || ('local-' + Date.now()), p.nameZh, p.nameEn || '', p.category || 'decor', p.categoryLabel || '', p.description || '', p.descriptionEn || '', p.brand || '', p.retailer || '', p.merchantUrl || '', p.badge || '', numOrNull(p.price), numOrNull(p.originalPrice), numOrNull(p.stock), p.status || 'on_sale', p.sortOrder ?? 999, false, p.imageUrl || null]);
    return rowToProduct(rows[0]);
  }
  const db = loadLocal();
  const item = { ...p, id: db.seq.product++, externalId: p.externalId || ('local-' + Date.now()), price: numOrNull(p.price), originalPrice: numOrNull(p.originalPrice), stock: numOrNull(p.stock), status: p.status || 'on_sale', sortOrder: p.sortOrder ?? 999, updatedAt: new Date().toISOString() };
  db.products.push(item); saveLocal(); return item;
}
async function updateProduct(id, p) {
  if (usePg) {
    const { rows } = await pool.query(`UPDATE products SET name_zh=$2,name_en=$3,category=$4,category_label=$5,description=$6,description_en=$7,brand=$8,retailer=$9,merchant_url=$10,badge=$11,price=$12,original_price=$13,stock=$14,status=$15,sort_order=$16,image_url=$17,updated_at=now() WHERE id=$1 RETURNING *`,
      [id, p.nameZh, p.nameEn, p.category, p.categoryLabel, p.description, p.descriptionEn || '', p.brand, p.retailer, p.merchantUrl, p.badge, numOrNull(p.price), numOrNull(p.originalPrice), numOrNull(p.stock), p.status, p.sortOrder, p.imageUrl || null]);
    return rows.length ? rowToProduct(rows[0]) : null;
  }
  const db = loadLocal(); const i = db.products.findIndex(x => String(x.id) === String(id));
  if (i < 0) return null;
  db.products[i] = { ...db.products[i], ...p, price: numOrNull(p.price), originalPrice: numOrNull(p.originalPrice), stock: numOrNull(p.stock), updatedAt: new Date().toISOString() };
  saveLocal(); return db.products[i];
}
async function updatePriceStock(id, { price, originalPrice, stock }) {
  const cur = (await listProducts()).find(p => String(p.id) === String(id));
  if (!cur) return null;
  return updateProduct(id, { ...cur, price, originalPrice, stock });
}
async function setProductStatus(id, status) {
  if (usePg) { const { rows } = await pool.query(`UPDATE products SET status=$2,updated_at=now() WHERE id=$1 RETURNING *`, [id, status]); return rows.length ? rowToProduct(rows[0]) : null; }
  const db = loadLocal(); const item = db.products.find(x => String(x.id) === String(id));
  if (!item) return null; item.status = status; item.updatedAt = new Date().toISOString(); saveLocal(); return item;
}
async function deleteProduct(id) {
  if (usePg) { await pool.query('DELETE FROM products WHERE id=$1', [id]); return true; }
  const db = loadLocal(); db.products = db.products.filter(x => String(x.id) !== String(id)); saveLocal(); return true;
}
async function listOrders() {
  if (usePg) {
    const { rows } = await pool.query('SELECT * FROM orders ORDER BY id DESC');
    for (const o of rows) {
      const items = await pool.query('SELECT * FROM order_items WHERE order_id=$1', [o.id]);
      o.items = items.rows.map(i => ({ productId: i.product_id, nameZh: i.name_zh, price: Number(i.price), qty: i.qty }));
      o.customerName = o.customer_name; o.customerPhone = o.customer_phone; o.createdAt = o.created_at;
    }
    return rows;
  }
  return loadLocal().orders.slice().reverse();
}
async function createOrder(o) {
  const total = (o.items || []).reduce((s, i) => s + Number(i.price || 0) * Number(i.qty || 1), 0);
  if (usePg) {
    const { rows } = await pool.query(`INSERT INTO orders(customer_name,customer_phone,note,status,total) VALUES($1,$2,$3,$4,$5) RETURNING *`,
      [o.customerName || '', o.customerPhone || '', o.note || '', o.status || 'pending', total]);
    for (const i of (o.items || [])) await pool.query(`INSERT INTO order_items(order_id,product_id,name_zh,price,qty) VALUES($1,$2,$3,$4,$5)`, [rows[0].id, i.productId || null, i.nameZh, Number(i.price || 0), Number(i.qty || 1)]);
    return rows[0];
  }
  const db = loadLocal(); const item = { id: db.seq.order++, ...o, total, createdAt: new Date().toISOString() };
  db.orders.push(item); saveLocal(); return item;
}
async function updateOrderStatus(id, status) {
  if (usePg) { await pool.query('UPDATE orders SET status=$2 WHERE id=$1', [id, status]); return true; }
  const db = loadLocal(); const o = db.orders.find(x => String(x.id) === String(id)); if (o) o.status = status; saveLocal(); return true;
}
async function deleteOrder(id) {
  if (usePg) { await pool.query('DELETE FROM orders WHERE id=$1', [id]); return true; }
  const db = loadLocal(); db.orders = db.orders.filter(x => String(x.id) !== String(id)); saveLocal(); return true;
}
async function listImports() {
  if (usePg) { const { rows } = await pool.query('SELECT * FROM import_batches ORDER BY id DESC LIMIT 20'); return rows; }
  return loadLocal().imports.slice().reverse();
}
// CSV 导入：按商品 ID 或中文名匹配，只预览、不直接写库；确认后才 applyImport
async function previewImport(rows) {
  const products = await listProducts();
  return rows.map(r => {
    const match = products.find(p => String(p.id) === String(r.id) || String(p.externalId) === String(r.id) || p.nameZh === r.name);
    if (!match) return { ...r, matched: false, error: '找不到该商品（按 ID / 中文名都没匹配到）' };
    return { ...r, matched: true, productId: match.id, nameZh: match.nameZh, oldPrice: match.price, oldOriginalPrice: match.originalPrice, oldStock: match.stock };
  });
}
async function applyImport(rows) {
  const preview = await previewImport(rows);
  let applied = 0;
  for (const r of preview) {
    if (!r.matched) continue;
    const patch = {};
    if (r.price !== '' && r.price !== undefined) patch.price = r.price;
    if (r.originalPrice !== '' && r.originalPrice !== undefined) patch.originalPrice = r.originalPrice;
    if (r.stock !== '' && r.stock !== undefined) patch.stock = r.stock;
    if (Object.keys(patch).length) { await updatePriceStock(r.productId, patch); applied++; }
  }
  if (usePg) await pool.query('INSERT INTO import_batches(rows_applied,note) VALUES($1,$2)', [applied, 'CSV 导入']);
  else { const db = loadLocal(); db.imports.push({ id: db.seq.import++, rowsApplied: applied, createdAt: new Date().toISOString() }); saveLocal(); }
  return { applied };
}
async function getDashboard() {
  const products = await listProducts();
  const orders = await listOrders();
  return {
    totalProducts: products.length, onSale: products.filter(p => p.status === 'on_sale').length,
    noPrice: products.filter(p => p.price == null).length,
    noStock: products.filter(p => p.stock == null).length,
    totalOrders: orders.length, recentOrders: orders.slice(0, 5),
    importHistory: await listImports(),
  };
}

module.exports = { init, listProducts, getStorefront, getSettings, updateSettings, createProduct, updateProduct, updatePriceStock, setProductStatus, deleteProduct, listOrders, createOrder, updateOrderStatus, deleteOrder, listImports, previewImport, applyImport, getDashboard, usePg };
