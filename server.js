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

const SHIFT_DATE_SQL = `((NOW() AT TIME ZONE 'Asia/Karachi' - INTERVAL '1 hour')::date)`;

const makeOrderNo = (prefix = 'ORD') => {
  const d = new Date(Date.now() + 5 * 3600 * 1000 - 3600 * 1000);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const rnd = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${hh}${mm}-${rnd}`;
};

async function makeDailyOrderNo(dbClient, prefix) {
  const { rows: [r] } = await dbClient.query(
    `SELECT COUNT(*)::int AS c FROM orders WHERE shift_date = ${SHIFT_DATE_SQL}`
  );
  const seq = String((r?.c || 0) + 1).padStart(2, '0');
  return `${prefix}-${seq}`;
}

async function getOrderWithItems(dbClient, orderId) {
  const { rows: [ord] } = await dbClient.query(
    `SELECT o.*, COALESCE(json_agg(oi ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
     FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id WHERE o.id = $1 GROUP BY o.id`,
    [orderId]
  );
  return ord || null;
}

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

// POS: Tables + open orders + extra ad-hoc parcels
app.get('/api/pos/tables', requirePos, async (req, res) => {
  try {
    const { rows: tables } = await pool.query('SELECT * FROM restaurant_tables ORDER BY sort_order ASC, id ASC');
    const { rows: openOrders } = await pool.query(
      `SELECT o.*, COALESCE(json_agg(oi ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.status = 'open' AND o.source = 'pos'
       GROUP BY o.id
       ORDER BY o.created_at ASC`
    );
    const byTable = new Map();
    const extraParcels = [];
    for (const o of openOrders) {
      if (o.table_id) byTable.set(o.table_id, o);
      else extraParcels.push(o);
    }
    const { rows: [sd] } = await pool.query(`SELECT ${SHIFT_DATE_SQL}::text AS shift_date`);
    res.json({
      shift_date: sd?.shift_date || '',
      tables: tables.map(t => ({ ...t, open_order: byTable.get(t.id) || null })),
      extra_parcels: extraParcels
    });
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

    const orderNo = await makeDailyOrderNo(pool, table.code);
    const { rows: [created] } = await pool.query(
      `INSERT INTO orders (order_no, source, table_id, table_label, status, subtotal, total)
       VALUES ($1, 'pos', $2, $3, 'open', 0, 0) RETURNING *`,
      [orderNo, table.id, table.label_en]
    );
    res.json({ ...created, items: [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POS: Create a new Parcel order (uses next free P1..P4 or creates Parcel #N)
app.post('/api/pos/parcel/new', requirePos, async (req, res) => {
  try {
    const { rows: freeSlots } = await pool.query(
      `SELECT t.* FROM restaurant_tables t
       WHERE t.kind = 'takeaway'
         AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id = t.id AND o.status = 'open')
       ORDER BY t.sort_order ASC LIMIT 1`
    );
    if (freeSlots.length) {
      const slot = freeSlots[0];
      const orderNo = await makeDailyOrderNo(pool, slot.code);
      const { rows: [created] } = await pool.query(
        `INSERT INTO orders (order_no, source, table_id, table_label, status, subtotal, total)
         VALUES ($1, 'pos', $2, $3, 'open', 0, 0) RETURNING *`,
        [orderNo, slot.id, slot.label_en]
      );
      return res.json({ ...created, items: [] });
    }

    const { rows: [cnt] } = await pool.query(
      `SELECT COUNT(*)::int AS c FROM orders WHERE shift_date = ${SHIFT_DATE_SQL} AND table_label LIKE 'Parcel%'`
    );
    const pNum = Math.max(5, (cnt?.c || 0) + 1);
    const orderNo = await makeDailyOrderNo(pool, `P${pNum}`);
    const { rows: [created] } = await pool.query(
      `INSERT INTO orders (order_no, source, table_id, table_label, status, subtotal, total)
       VALUES ($1, 'pos', NULL, $2, 'open', 0, 0) RETURNING *`,
      [orderNo, `Parcel ${pNum}`]
    );
    res.json({ ...created, items: [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POS: Get single order by ID
app.get('/api/pos/orders/:id', requirePos, async (req, res) => {
  try {
    const ord = await getOrderWithItems(pool, parseInt(req.params.id, 10));
    if (!ord) return res.status(404).json({ error: 'Order not found' });
    res.json(ord);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POS: Update items on an open order (protects against reducing/removing items after printing without Owner PIN)
app.put('/api/pos/orders/:id/items', requirePos, async (req, res) => {
  const orderId = parseInt(req.params.id, 10);
  const { items = [], discount = 0, admin_pin = '' } = req.body || {};
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [ord] } = await client.query('SELECT * FROM orders WHERE id = $1 AND status = $2', [orderId, 'open']);
    if (!ord) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Open order not found' });
    }

    if ((ord.printed_count || 0) > 0) {
      const { rows: oldItems } = await client.query('SELECT menu_item_id, qty FROM order_items WHERE order_id = $1', [orderId]);
      const newQtyById = new Map();
      for (const it of items) {
        const k = String(it.menu_item_id || it.id || '');
        newQtyById.set(k, (newQtyById.get(k) || 0) + Math.max(1, parseInt(it.qty, 10) || 1));
      }
      const reduced = oldItems.some(oi => (newQtyById.get(String(oi.menu_item_id || '')) || 0) < oi.qty);
      const isOwner = req.headers['x-admin-pin'] === ADMIN_PIN || admin_pin === ADMIN_PIN;
      if (reduced && !isOwner) {
        await client.query('ROLLBACK');
        return res.status(403).json({ error: 'LOCKED_AFTER_PRINT', message: 'Bill already printed. Owner PIN required to reduce or remove items.' });
      }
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

    const updated = await getOrderWithItems(client, orderId);
    await client.query('COMMIT');
    res.json(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// POS: Track bill print count (locks item removal after first print)
app.post('/api/pos/orders/:id/print', requirePos, async (req, res) => {
  const orderId = parseInt(req.params.id, 10);
  try {
    await pool.query('UPDATE orders SET printed_count = COALESCE(printed_count, 0) + 1 WHERE id = $1', [orderId]);
    const ord = await getOrderWithItems(pool, orderId);
    if (!ord) return res.status(404).json({ error: 'Order not found' });
    res.json(ord);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POS: Pay & close order (works for open, pending, or khata)
app.post('/api/pos/orders/:id/pay', requirePos, async (req, res) => {
  const orderId = parseInt(req.params.id, 10);
  const method = ['cash', 'online', 'card'].includes(req.body?.payment_method) ? req.body.payment_method : 'cash';
  try {
    const { rows: [ord] } = await pool.query(
      `UPDATE orders SET status = 'paid', payment_method = $1, closed_at = NOW()
       WHERE id = $2 AND status IN ('open', 'pending', 'khata') RETURNING *`,
      [method, orderId]
    );
    if (!ord) return res.status(404).json({ error: 'Unpaid order not found' });
    res.json({ ok: true, order: ord });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POS: Mark order as Pending (unpaid/hold)
app.post('/api/pos/orders/:id/pending', requirePos, async (req, res) => {
  const orderId = parseInt(req.params.id, 10);
  const { customer_name = '', customer_phone = '', note = '' } = req.body || {};
  try {
    const { rows: [ord] } = await pool.query(
      `UPDATE orders SET status = 'pending',
       customer_name = COALESCE(NULLIF($1, ''), customer_name),
       customer_phone = COALESCE(NULLIF($2, ''), customer_phone),
       note = COALESCE(NULLIF($3, ''), note)
       WHERE id = $4 AND status = 'open' RETURNING *`,
      [String(customer_name), String(customer_phone), String(note), orderId]
    );
    if (!ord) return res.status(404).json({ error: 'Open order not found' });
    res.json({ ok: true, order: ord });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POS: Assign order to a Khata Group account
app.post('/api/pos/orders/:id/khata', requirePos, async (req, res) => {
  const orderId = parseInt(req.params.id, 10);
  const khataId = parseInt(req.body?.khata_id, 10);
  try {
    const { rows: [k] } = await pool.query('SELECT * FROM khata_accounts WHERE id = $1', [khataId]);
    if (!k) return res.status(404).json({ error: 'Khata account not found' });

    const { rows: [ord] } = await pool.query(
      `UPDATE orders SET status = 'khata', khata_id = $1, khata_name = $2, customer_name = $2, customer_phone = COALESCE(NULLIF(customer_phone, ''), $3)
       WHERE id = $4 AND status IN ('open', 'pending') RETURNING *`,
      [k.id, k.name, k.phone || '', orderId]
    );
    if (!ord) return res.status(404).json({ error: 'Open or pending order not found' });
    res.json({ ok: true, order: ord });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POS: Cancel unprinted order (or printed order with Owner PIN)
app.post('/api/pos/orders/:id/cancel', requirePos, async (req, res) => {
  const orderId = parseInt(req.params.id, 10);
  const isOwner = req.headers['x-admin-pin'] === ADMIN_PIN || req.body?.admin_pin === ADMIN_PIN;
  try {
    const { rows: [ord] } = await pool.query('SELECT * FROM orders WHERE id = $1', [orderId]);
    if (!ord) return res.status(404).json({ error: 'Order not found' });
    if ((ord.printed_count || 0) > 0 && !isOwner) {
      return res.status(403).json({ error: 'LOCKED_AFTER_PRINT', message: 'Printed bill cannot be cancelled without Owner PIN.' });
    }
    const { rows: [upd] } = await pool.query(
      `UPDATE orders SET status = 'cancelled', closed_at = NOW() WHERE id = $1 RETURNING *`,
      [orderId]
    );
    res.json({ ok: true, order: upd });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POS: Current 1 AM shift bills + any still-unpaid bills from prior shifts
app.get('/api/pos/bills', requirePos, async (req, res) => {
  try {
    const { rows: [sd] } = await pool.query(`SELECT ${SHIFT_DATE_SQL}::text AS shift_date`);
    const { rows: bills } = await pool.query(
      `SELECT o.*, COALESCE(json_agg(oi ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.shift_date = ${SHIFT_DATE_SQL} OR o.status IN ('open', 'pending', 'khata')
       GROUP BY o.id
       ORDER BY o.created_at DESC`
    );
    let cashTotal = 0, onlineTotal = 0, paidCount = 0, openTotal = 0, pendingTotal = 0, khataTotal = 0;
    for (const b of bills) {
      if (b.status === 'paid' && String(b.shift_date).slice(0, 10) === sd.shift_date) {
        paidCount++;
        if (b.payment_method === 'cash') cashTotal += b.total;
        else onlineTotal += b.total;
      } else if (b.status === 'open') openTotal += b.total;
      else if (b.status === 'pending') pendingTotal += b.total;
      else if (b.status === 'khata') khataTotal += b.total;
    }
    res.json({
      shift_date: sd.shift_date,
      summary: { cash_total: cashTotal, online_total: onlineTotal, paid_total: cashTotal + onlineTotal, paid_count: paidCount, open_total: openTotal, pending_total: pendingTotal, khata_total: khataTotal },
      bills
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POS: Khata Group accounts & unpaid khata bills
app.get('/api/pos/khata', requirePos, async (req, res) => {
  try {
    const { rows: accounts } = await pool.query('SELECT * FROM khata_accounts WHERE active = TRUE ORDER BY name ASC');
    const { rows: khataBills } = await pool.query(
      `SELECT o.*, COALESCE(json_agg(oi ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.status = 'khata'
       GROUP BY o.id
       ORDER BY o.created_at DESC`
    );
    const byAcc = new Map();
    for (const b of khataBills) {
      if (!byAcc.has(b.khata_id)) byAcc.set(b.khata_id, []);
      byAcc.get(b.khata_id).push(b);
    }
    res.json(accounts.map(a => {
      const bills = byAcc.get(a.id) || [];
      return { ...a, bills, balance: bills.reduce((s, b) => s + b.total, 0), bill_count: bills.length };
    }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/pos/khata', requirePos, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const phone = String(req.body?.phone || '').trim();
  if (!name) return res.status(400).json({ error: 'Name required' });
  try {
    const { rows: [acc] } = await pool.query(
      `INSERT INTO khata_accounts (name, phone) VALUES ($1, $2) RETURNING *`,
      [name, phone]
    );
    res.json({ ...acc, bills: [], balance: 0, bill_count: 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/pos/khata/:id/settle', requirePos, async (req, res) => {
  const khataId = parseInt(req.params.id, 10);
  const method = ['cash', 'online', 'card'].includes(req.body?.payment_method) ? req.body.payment_method : 'cash';
  try {
    const { rows } = await pool.query(
      `UPDATE orders SET status = 'paid', payment_method = $1, closed_at = NOW()
       WHERE khata_id = $2 AND status = 'khata' RETURNING *`,
      [method, khataId]
    );
    res.json({ ok: true, settled_count: rows.length, settled_total: rows.reduce((s, r) => s + r.total, 0) });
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

// ADMIN: Summary & full audit history (supports 1 AM PKT shift=today or days=N)
app.get('/api/admin/summary', requireAdmin, async (req, res) => {
  try {
    const shiftMode = req.query.shift === 'today';
    const days = Math.max(1, Math.min(90, parseInt(req.query.days, 10) || 1));
    const whereClause = shiftMode
      ? `WHERE o.shift_date = ${SHIFT_DATE_SQL}`
      : `WHERE o.created_at >= NOW() - ($1 || ' days')::INTERVAL`;
    const params = shiftMode ? [] : [days];

    const { rows: orders } = await pool.query(
      `SELECT o.*, COALESCE(json_agg(oi ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       ${whereClause}
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      params
    );

    const { rows: openTables } = await pool.query(
      `SELECT o.*, COALESCE(json_agg(oi ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.status = 'open'
       GROUP BY o.id
       ORDER BY o.created_at DESC`
    );

    const { rows: khataAccounts } = await pool.query(
      `SELECT k.*, COALESCE(SUM(o.total) FILTER (WHERE o.status = 'khata'), 0)::int AS balance,
              COUNT(o.id) FILTER (WHERE o.status = 'khata')::int AS bill_count
       FROM khata_accounts k
       LEFT JOIN orders o ON o.khata_id = k.id
       WHERE k.active = TRUE
       GROUP BY k.id
       ORDER BY balance DESC, k.name ASC`
    );

    let paidTotal = 0, cashTotal = 0, onlineTotal = 0, paidCount = 0, webCount = 0, cancelledCount = 0, pendingTotal = 0, pendingCount = 0, khataTotal = 0, khataCount = 0;
    for (const o of orders) {
      if (o.source === 'web') webCount++;
      if (o.status === 'paid') {
        paidTotal += o.total;
        paidCount++;
        if (o.payment_method === 'cash') cashTotal += o.total;
        else onlineTotal += o.total;
      } else if (o.status === 'cancelled') {
        cancelledCount++;
      } else if (o.status === 'pending') {
        pendingTotal += o.total;
        pendingCount++;
      } else if (o.status === 'khata') {
        khataTotal += o.total;
        khataCount++;
      }
    }
    const openTotal = openTables.reduce((s, o) => s + o.total, 0);
    const { rows: [sd] } = await pool.query(`SELECT ${SHIFT_DATE_SQL}::text AS shift_date`);

    res.json({
      shift_date: sd?.shift_date || '',
      stats: {
        paid_total: paidTotal,
        cash_total: cashTotal,
        online_total: onlineTotal,
        paid_count: paidCount,
        open_total: openTotal,
        open_count: openTables.length,
        pending_total: pendingTotal,
        pending_count: pendingCount,
        khata_total: khataTotal,
        khata_count: khataCount,
        web_count: webCount,
        cancelled_count: cancelledCount
      },
      open_tables: openTables,
      khata_accounts: khataAccounts,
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
