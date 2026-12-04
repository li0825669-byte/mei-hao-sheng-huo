// 手动跑种子：node seed.js（只在数据库为空时写入，不会覆盖已有商品）
require('./db').init().then(() => { console.log('种子数据已就绪'); process.exit(0); });
