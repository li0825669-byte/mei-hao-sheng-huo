# 美好生活 · Render 部署包

这是一体店的完整代码包：公开店面 + 管理后台，共用同一份商品数据。
后台改价、改库存、上下架后，公开店面刷新就同步；结账只走 WhatsApp，没有在线支付。

> ⚠️ 这只是代码包，**还没有部署上线**。要上线必须由 Leon 自己在 Render / 域名商那边完成注册、付款和域名购买（见第 5 节）。
> 部署前请先在后台删掉测试商品「男男女女」（见第 6 节），不要把它发给顾客。

---

## 1. 包里有什么

| 文件 | 说明 |
|---|---|
| `server.js` | 服务器入口：同时提供店面 `/`、后台 `/admin`、API `/api/*` |
| `db.js` | 数据层：有 `DATABASE_URL` 时用 PostgreSQL，没有时用本地 `data/local-db.json`（仅测试） |
| `seed.js` | 手动跑种子：`node seed.js`（数据库为空时才写入，不覆盖已有商品） |
| `public/index.html` | 公开店面：分类筛选、搜索、价格排序、购物车、WhatsApp 下单 |
| `public/admin.html` | 管理后台：经营概览、商品管理、订单管理、批量导入、店铺设置 |
| `data/seed.json` | 商品数据种子：11 件（10 件真商品 + 1 件测试商品，已标注） |
| `render.yaml` | Render Blueprint：一键建 Web 服务 + PostgreSQL 数据库 |
| `package.json` | 依赖：`express` + `pg`，Node ≥ 20 |
| `.env.example` | 环境变量示例，复制成 `.env` 只供本地测试 |
| `.gitignore` | 不提交 `node_modules/`、`.env`、本地测试数据库 |

## 2. 数据（已按 2026-12-04 核实）

- 商品共 11 件：10 件真商品 + 1 件测试商品。
- 真商品价格（商家标价作初始售价，Leon 自己再核对）：花瓶 $56、Spa Day 蜡烛 $24、抱枕套 $20.99（原价 $60）、餐具 $67.99、收纳篮 $55、浴巾套装 $54.99、香薰机 $23.99、砧板 $37.99、黑莓蜡烛 $32、毛巾 8 件套 $46.99（原价 $47.99）。
- 真商品库存：**全部留空**，等 Leon 自己填，没有编造。
- 测试商品：`男男女女`，$6，库存 10 件，`data/seed.json` 里 `isTest: true`，已标注“建议删除”。
- WhatsApp 下单号：`(929) 582-5556` / `19295825556`，在 `data/seed.json` 的 settings 里。
- 店面文案：店名「美好生活」，主标题「把日子过成喜欢的样子」，公告「本周生活提案 · 也可直接 WhatsApp 下单」。**没有“满 $75 免邮”**，不要再加回去。

## 3. 费用（2026 年 12 月查到的 Render 大致价格，付款前请在 Render 官网再确认一次）

| 档位 | 月费 | 适合 |
|---|---|---|
| 免费试用 | $0 | 先看看能不能跑起来。网站 15 分钟没人访问会休眠，再打开约等 1 分钟；免费数据库 30 天后过期，数据会丢。**不适合正式开店。** |
| 正式开店 | 网站约 $7/月 + 数据库约 $6/月 ≈ **$13/月** | 网站一直在线，数据库不过期。 |
| 域名 | 约 $10–15/年 | 在域名商（如 Namecheap、Cloudflare Registrar、GoDaddy）买，名字自己挑，比如 `meihaoshenghuo.com`（买之前先查有没有被人注册）。 |

## 4. 部署步骤（一步一步来）

### 第 1 步：注册 Render（Leon 自己做）
1. 打开 https://render.com ，点 **Sign Up**，用 Google 账号注册（最简单，不用记新密码）。
2. 注册时不用填信用卡，先用免费档试；正式开店要付费时再在 Render 里绑卡。

### 第 2 步：把代码传到 GitHub（Leon 自己做，5 分钟）
1. 打开 https://github.com ，注册/登录后点 **New repository**，名字填 `mei-hao-sheng-huo`，选 **Public**，点创建。
2. 把本包整个文件夹上传到这个仓库（网页上点 **Add file → Upload files**，把包里的文件全选上去；不要传 `node_modules/`，也没有这个文件夹）。
3. 注意：不要把真实密码写进代码里提交，`ADMIN_PASSWORD` 只在 Render 里填。

### 第 3 步：在 Render 一键建服务和数据库
1. 在 Render 点 **New → Blueprint**，选刚才的 GitHub 仓库，Render 会读到 `render.yaml`，自动建出一个 Web 服务 + 一个 PostgreSQL 数据库。
2. 等它提示设置环境变量：`ADMIN_PASSWORD` 那一项 Render 会自动生成一个随机密码——**把它记下来**，这就是后台密码。也可以改成你自己记得住的密码。
3. 点 **Apply**，等部署完成（第一次约 3–5 分钟）。状态变成 **Live** 就是跑起来了。
4. 打开 Render 给的临时网址（形如 `https://mei-hao-sheng-huo.onrender.com`），应该能看到「美好生活」店面，11 件商品都在。

### 第 4 步：检查同步（很重要）
1. 打开临时网址后面的 `/admin`，用第 3 步的后台密码登录。
2. 先删掉测试商品「男男女女」（商品管理里点删除）。
3. 随便改一件真商品的价格（比如花瓶改成 $55），保存。
4. 回到店面刷新，价格应该立刻变成 $55。能变，就说明同步是通的。再把它改回 $56。
5. 再补库存：真商品库存现在都是空的，在商品管理里逐件填，或者用「批量导入价格库存」上传 CSV（先下载模板再填）。

### 第 5 步：买域名、绑域名（Leon 自己做）
1. 在域名商买一个域名，名字自己定，买之前先查是否已被注册。
2. 在 Render 的服务页面点 **Settings → Custom Domain**，填你的域名，按提示去域名商那里加一条 DNS 记录（一般是 CNAME，指到 Render 给的地址）。
3. 等 DNS 生效（一般几分钟到几小时），Render 会自动发 HTTPS 证书。之后顾客就用你自己的域名打开店面，比如 `https://meihaoshenghuo.com`。
4. 旧的 Muse 公开链接不要再发给顾客了，那是个不会同步的旧副本。

### 第 6 步：提交给谷歌收录（可选）
1. 打开 Google Search Console，选 **网址前缀**，粘贴你自己的域名，点继续。
2. 验证方式选 **HTML 标签**，把 Google 给的那行 `<meta name="google-site-verification" ...>` 复制下来。
3. 把那行代码加进 `public/index.html` 的 `<head>` 里，重新推到 GitHub，Render 会自动重新部署。
4. 回 Search Console 点 **验证**，通过后再用 **网址检查** 提交首页，点 **请求编入索引**。收录通常要几天到几周，不保证一定收录和排名。

## 5. 必须 Leon 自己做的事（Muse 不能代做）

- 注册 Render 账号、GitHub 账号（用自己的邮箱 / Google 账号）。
- 在 Render 绑卡付款（正式开店档约 $13/月）。
- 买域名、付域名费、在域名商那里改 DNS。
- 记好并保管后台密码 `ADMIN_PASSWORD`；丢了只能在 Render 里重设。
- 删测试商品、核对 10 件真商品的价格、填库存——价格和库存是 Leon 自己定的，Muse 不替他编。

## 6. 常见问题

- **打开很慢 / 第一次要等一分钟**：免费档休眠了，等它醒过来；正式开店请用付费档（网站约 $7/月）。
- **数据库 30 天后过期**：免费数据库就是这样，正式开店请用付费数据库（约 $6/月），并定期在后台导出/备份商品数据。
- **改了后台，店面没变**：先刷新店面（Ctrl+R / 下拉刷新）；再确认改的是 Render 上这个店的后台，不是原来 Muse 里的后台——两个后台的数据是不通的，Muse 里的旧店不要再用了。
- **后台进不去**：密码是 Render 环境变量 `ADMIN_PASSWORD` 的值，不是 Muse 的密码；在 Render → 服务 → Environment 里查看/重设，改完要重新部署才生效。
- **部署失败**：在 Render 的 Logs 里看报错，常见原因是 Node 版本或 `DATABASE_URL` 没连上数据库；把报错截图发给 Muse 就能帮你看。

## 7. 本地测试（可选，不上线也能跑）

```bash
cd mei-hao-sheng-huo-deploy
npm install
ADMIN_PASSWORD=123456 npm start
```

打开 http://localhost:3000 看店面，http://localhost:3000/admin 进后台（密码 123456）。
本地没有 `DATABASE_URL` 时用 `data/local-db.json` 存数据，只供测试，正式部署以 Render 的 PostgreSQL 为准。
