// 美好生活一体店 - 服务器
// 一个服务同时提供：公开店面 / 、管理后台 /admin、API /api/*
// 店面和后台读同一张 products 表，后台改完，店面刷新即同步。
// 没有在线支付：结账只生成 WhatsApp 消息，跳到 wa.me 下单。
const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/healthz', (_req, res) => res.json({ ok: true }));

// ---- 后台密码：Render 上在环境变量 ADMIN_PASSWORD 里设 ----
// 没设时本地默认 changeme（仅供测试，上线前必须改掉）。
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'changeme';
function requireAdmin(req, res, next) {
  if (req.headers['x-admin-token'] === ADMIN_PASSWORD) return next();
  return res.status(401).json({ ok: false, error: '需要后台密码' });
}

// ---- 公开 API：店面每次打开都实时读数据库，不缓存 ----
// 这样后台改价/库存/上下架后，顾客刷新店面立刻看到新内容。
app.get('/api/storefront', async (_req, res) => {
  try { res.json({ ok: true, data: await db.getStorefront() }); }
  catch (e) { res.status(500).json({ ok: false, error: String(e.message || e) }); }
});

// ---- 后台 API ----
app.post('/api/admin/login', (req, res) => {
  if (req.body && req.body.password === ADMIN_PASSWORD) return res.json({ ok: true, token: ADMIN_PASSWORD });
  return res.status(401).json({ ok: false, error: '密码不对' });
});
app.get('/api/admin/dashboard', requireAdmin, async (_req, res) => res.json({ ok: true, data: await db.getDashboard() }));
app.get('/api/admin/products', requireAdmin, async (_req, res) => res.json({ ok: true, data: { products: await db.listProducts(), total: (await db.listProducts()).length, targetProducts: 100, maxProducts: 500 } }));
app.post('/api/admin/products', requireAdmin, async (req, res) => res.json({ ok: true, data: await db.createProduct(req.body || {}) }));
app.put('/api/admin/products/:id', requireAdmin, async (req, res) => {
  const data = await db.updateProduct(req.params.id, req.body || {});
  if (!data) return res.status(404).json({ ok: false, error: '找不到该商品' });
  res.json({ ok: true, data });
});
app.patch('/api/admin/products/:id/price-stock', requireAdmin, async (req, res) => {
  const data = await db.updatePriceStock(req.params.id, req.body || {});
  if (!data) return res.status(404).json({ ok: false, error: '找不到该商品' });
  res.json({ ok: true, data });
});
app.patch('/api/admin/products/:id/status', requireAdmin, async (req, res) => {
  const data = await db.setProductStatus(req.params.id, (req.body || {}).status);
  if (!data) return res.status(404).json({ ok: false, error: '找不到该商品' });
  res.json({ ok: true, data });
});
app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => { await db.deleteProduct(req.params.id); res.json({ ok: true }); });
app.get('/api/admin/orders', requireAdmin, async (_req, res) => res.json({ ok: true, data: await db.listOrders() }));
app.post('/api/admin/orders', requireAdmin, async (req, res) => res.json({ ok: true, data: await db.createOrder(req.body || {}) }));
app.patch('/api/admin/orders/:id/status', requireAdmin, async (req, res) => { await db.updateOrderStatus(req.params.id, (req.body || {}).status); res.json({ ok: true }); });
app.delete('/api/admin/orders/:id', requireAdmin, async (req, res) => { await db.deleteOrder(req.params.id); res.json({ ok: true }); });
app.get('/api/admin/settings', requireAdmin, async (_req, res) => res.json({ ok: true, data: await db.getSettings() }));
app.put('/api/admin/settings', requireAdmin, async (req, res) => res.json({ ok: true, data: await db.updateSettings(req.body || {}) }));
// CSV 导入：先预览新旧对比，确认后才保存；某一列留空 = 那一项不更新
app.post('/api/admin/import/preview', requireAdmin, async (req, res) => res.json({ ok: true, data: await db.previewImport((req.body || {}).rows || []) }));
app.post('/api/admin/import/apply', requireAdmin, async (req, res) => res.json({ ok: true, data: await db.applyImport((req.body || {}).rows || []) }));

app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

db.init().then(() => {
  app.listen(PORT, () => console.log(`美好生活一体店已启动，端口 ${PORT}，数据库：${db.usePg ? 'PostgreSQL' : '本地 JSON（仅测试）'}`));
}).catch(e => { console.error('数据库初始化失败', e); process.exit(1); });
