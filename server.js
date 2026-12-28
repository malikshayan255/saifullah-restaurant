import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool, initDb } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 8080;
const POS_PIN = process.env.POS_PIN || '1234';
const ADMIN_PIN = process.env.ADMIN_PIN || '2580';

app.use(express.json({ limit: '1mb' }));

// Static assets (html, img, fonts, reels)
app.use('/img', express.static(path.join(__dirname, 'img'), { maxAge: '7d' }));
app.use('/fonts', express.static(path.join(__dirname, 'fonts'), { maxAge: '30d' }));
app.use('/reels', express.static(path.join(__dirname, 'reels'), { maxAge: '7d' }));

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/pos', (req, res) => res.sendFile(path.join(__dirname, 'pos.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'admin.html')));

function requirePos(req, res, next) {
  const pin = req.headers['x-pos-pin'] || '';
  if (pin === POS_PIN || pin === ADMIN_PIN) return next();
  return res.status(401).json({ error: 'Invalid POS PIN' });
}

function requireAdmin(req, res, next) {
  const pin = req.headers['x-admin-pin'] || '';
  if (pin === ADMIN_PIN) return next();
  return res.status(401).json({ error: 'Invalid Owner PIN' });
}

const makeOrderNo = (prefix = 'ORD') => {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const rnd = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${hh}${mm}-${rnd}`;
};

// Public menu
app.get('/api/menu', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM menu_items ORDER BY sort_order ASC, name_en ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Public website WhatsApp order logger (non-blocking)
app.post('/api/orders', async (req, res) => {
  const { items = [], customer_name = '', customer_phone = '', customer_addr = '', note = '', delivery_type = 'delivery' } = req.body || {};
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'No items' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let subtotal = 0;
    const cleanItems = [];
    for (const it of items) {
      const qty = Math.max(1, Math.min(99, parseInt(it.qty, 10) || 1));
      const price = Math.max(0, parseInt(it.unit_price, 10) || 0);
      const lineTotal = qty * price;
      subtotal += lineTotal;
      cleanItems.push({
        menu_item_id: String(it.id || ''),
        name_en: String(it.name_en || it.name_ur || 'Item'),
        name_ur: String(it.name_ur || it.name_en || 'آئٹم'),
        unit_price: price,
        qty,
        line_total: lineTotal
      });
    }

    const orderNo = makeOrderNo('WEB');
    const tableLabel = delivery_type === 'pickup' ? 'Online Pickup' : 'Online Delivery';
    const { rows: [order] } = await client.query(
      `INSERT INTO orders (order_no, source, table_label, status, payment_method, subtotal, total, customer_name, customer_phone, customer_addr, note)
       VALUES ($1, 'web', $2, 'open', 'whatsapp', $3, $3, $4, $5, $6, $7) RETURNING *`,
      [orderNo, tableLabel, subtotal, String(customer_name), String(customer_phone), String(customer_addr), String(note)]
    );

    for (const ci of cleanItems) {
      await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, name_en, name_ur, unit_price, qty, line_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [order.id, ci.menu_item_id, ci.name_en, ci.name_ur, ci.unit_price, ci.qty, ci.line_total]
      );
    }
    await client.query('COMMIT');
    res.json({ ok: true, order_id: order.id, order_no: order.order_no });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// Auth endpoints
app.post('/api/pos/auth', (req, res) => {
  const { pin } = req.body || {};
  if (pin === POS_PIN || pin === ADMIN_PIN) return res.json({ ok: true, role: pin === ADMIN_PIN ? 'admin' : 'pos' });
  return res.status(401).json({ error: 'Wrong PIN' });
});

app.post('/api/admin/auth', (req, res) => {
  const { pin } = req.body || {};
  if (pin === ADMIN_PIN) return res.json({ ok: true });
  return res.status(401).json({ error: 'Wrong Owner PIN' });
});

// POS: Tables + open orders
app.get('/api/pos/tables', requirePos, async (req, res) => {
  try {
    const { rows: tables } = await pool.query('SELECT * FROM restaurant_tables ORDER BY sort_order ASC, id ASC');
    const { rows: openOrders } = await pool.query(
      `SELECT o.*, COALESCE(json_agg(oi ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.status = 'open' AND o.source = 'pos'
       GROUP BY o.id`
    );
    const byTable = new Map(openOrders.map(o => [o.table_id, o]));
    res.json(tables.map(t => ({ ...t, open_order: byTable.get(t.id) || null })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POS: Open or get order for a table
app.post('/api/pos/tables/:id/open', requirePos, async (req, res) => {
  const tableId = parseInt(req.params.id, 10);
  try {
    const { rows: [table] } = await pool.query('SELECT * FROM restaurant_tables WHERE id = $1', [tableId]);
    if (!table) return res.status(404).json({ error: 'Table not found' });

    const { rows: existing } = await pool.query(
      `SELECT o.*, COALESCE(json_agg(oi ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.table_id = $1 AND o.status = 'open'
       GROUP BY o.id LIMIT 1`,
      [tableId]
    );
    if (existing.length) return res.json(existing[0]);

    const { rows: [created] } = await pool.query(
      `INSERT INTO orders (order_no, source, table_id, table_label, status, subtotal, total)
       VALUES ($1, 'pos', $2, $3, 'open', 0, 0) RETURNING *`,
      [makeOrderNo(table.code), table.id, table.label_en]
    );
    res.json({ ...created, items: [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POS: Update items on an open order
app.put('/api/pos/orders/:id/items', requirePos, async (req, res) => {
  const orderId = parseInt(req.params.id, 10);
  const { items = [], discount = 0 } = req.body || {};
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [ord] } = await client.query('SELECT * FROM orders WHERE id = $1 AND status = $2', [orderId, 'open']);
    if (!ord) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Open order not found' });
    }

    await client.query('DELETE FROM order_items WHERE order_id = $1', [orderId]);
    let subtotal = 0;
    for (const it of items) {
      const qty = Math.max(1, Math.min(99, parseInt(it.qty, 10) || 1));
      const unitPrice = Math.max(0, parseInt(it.unit_price, 10) || 0);
      const lineTotal = qty * unitPrice;
      subtotal += lineTotal;
      await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, name_en, name_ur, unit_price, qty, line_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [orderId, String(it.menu_item_id || it.id || ''), String(it.name_en), String(it.name_ur), unitPrice, qty, lineTotal]
      );
    }
    const disc = Math.max(0, Math.min(subtotal, parseInt(discount, 10) || 0));
    const total = Math.max(0, subtotal - disc);
    await client.query('UPDATE orders SET subtotal = $1, discount = $2, total = $3 WHERE id = $4', [subtotal, disc, total, orderId]);

    const { rows: [updated] } = await client.query(
      `SELECT o.*, COALESCE(json_agg(oi ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id WHERE o.id = $1 GROUP BY o.id`,
      [orderId]
    );
    await client.query('COMMIT');
    res.json(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// POS: Pay & close order
app.post('/api/pos/orders/:id/pay', requirePos, async (req, res) => {
  const orderId = parseInt(req.params.id, 10);
  const method = ['cash', 'online', 'card'].includes(req.body?.payment_method) ? req.body.payment_method : 'cash';
  try {
    const { rows: [ord] } = await pool.query(
      `UPDATE orders SET status = 'paid', payment_method = $1, closed_at = NOW()
       WHERE id = $2 AND status = 'open' RETURNING *`,
      [method, orderId]
    );
    if (!ord) return res.status(404).json({ error: 'Open order not found' });
    res.json({ ok: true, order: ord });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POS: Live website orders
app.get('/api/pos/web-orders', requirePos, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.*, COALESCE(json_agg(oi ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.source = 'web' AND o.created_at >= NOW() - INTERVAL '24 hours'
       GROUP BY o.id
       ORDER BY o.status = 'open' DESC, o.created_at DESC
       LIMIT 30`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/pos/web-orders/:id/status', requirePos, async (req, res) => {
  const orderId = parseInt(req.params.id, 10);
  const status = req.body?.status === 'paid' ? 'paid' : 'cancelled';
  const method = req.body?.payment_method || 'cash';
  try {
    const { rows: [ord] } = await pool.query(
      `UPDATE orders SET status = $1, payment_method = $2, closed_at = NOW() WHERE id = $3 RETURNING *`,
      [status, method, orderId]
    );
    res.json({ ok: true, order: ord });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ADMIN: Summary & full audit history
app.get('/api/admin/summary', requireAdmin, async (req, res) => {
  try {
    const days = Math.max(1, Math.min(90, parseInt(req.query.days, 10) || 1));
    const { rows: orders } = await pool.query(
      `SELECT o.*, COALESCE(json_agg(oi ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.created_at >= NOW() - ($1 || ' days')::INTERVAL
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [days]
    );

    const { rows: openTables } = await pool.query(
      `SELECT o.*, COALESCE(json_agg(oi ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.status = 'open'
       GROUP BY o.id
       ORDER BY o.created_at DESC`
    );

    let paidTotal = 0, cashTotal = 0, onlineTotal = 0, paidCount = 0, webCount = 0, cancelledCount = 0;
    for (const o of orders) {
      if (o.source === 'web') webCount++;
      if (o.status === 'paid') {
        paidTotal += o.total;
        paidCount++;
        if (o.payment_method === 'cash') cashTotal += o.total;
        else onlineTotal += o.total;
      } else if (o.status === 'cancelled') {
        cancelledCount++;
      }
    }
    const openTotal = openTables.reduce((s, o) => s + o.total, 0);

    res.json({
      stats: {
        paid_total: paidTotal,
        cash_total: cashTotal,
        online_total: onlineTotal,
        paid_count: paidCount,
        open_total: openTotal,
        open_count: openTables.length,
        web_count: webCount,
        cancelled_count: cancelledCount
      },
      open_tables: openTables,
      orders
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ADMIN: Cancel/Void order
app.post('/api/admin/orders/:id/cancel', requireAdmin, async (req, res) => {
  const orderId = parseInt(req.params.id, 10);
  try {
    const { rows: [ord] } = await pool.query(
      `UPDATE orders SET status = 'cancelled', closed_at = NOW() WHERE id = $1 RETURNING *`,
      [orderId]
    );
    res.json({ ok: true, order: ord });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ADMIN: Update menu item price / availability
app.put('/api/admin/menu/:id', requireAdmin, async (req, res) => {
  const { price, available } = req.body || {};
  try {
    const { rows: [item] } = await pool.query(
      `UPDATE menu_items SET price = COALESCE($1, price), available = COALESCE($2, available) WHERE id = $3 RETURNING *`,
      [price !== undefined ? parseInt(price, 10) : null, available !== undefined ? Boolean(available) : null, req.params.id]
    );
    if (!item) return res.status(404).json({ error: 'Item not found' });
    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

initDb()
  .then(() => {
    app.listen(PORT, () => console.log(`Saif Ullah Restaurant server listening on :${PORT}`));
  })
  .catch(err => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
