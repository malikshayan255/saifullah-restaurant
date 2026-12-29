import pg from 'pg';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('.railway.internal')
    ? { rejectUnauthorized: false }
    : false
});

const SEED_TABLES = [
  ['T1', 'Table 1', 'ٹیبل 1', 'dinein', 1],
  ['T2', 'Table 2', 'ٹیبل 2', 'dinein', 2],
  ['T3', 'Table 3', 'ٹیبل 3', 'dinein', 3],
  ['T4', 'Table 4', 'ٹیبل 4', 'dinein', 4],
  ['T5', 'Table 5', 'ٹیبل 5', 'dinein', 5],
  ['T6', 'Table 6', 'ٹیبل 6', 'dinein', 6],
  ['T7', 'Table 7', 'ٹیبل 7', 'dinein', 7],
  ['T8', 'Table 8', 'ٹیبل 8', 'dinein', 8],
  ['F1', 'Family 1', 'فیملی ہال 1', 'family', 9],
  ['F2', 'Family 2', 'فیملی ہال 2', 'family', 10],
  ['P1', 'Parcel 1', 'پارسل 1', 'takeaway', 11],
  ['P2', 'Parcel 2', 'پارسل 2', 'takeaway', 12],
  ['P3', 'Parcel 3', 'پارسل 3', 'takeaway', 13],
  ['P4', 'Parcel 4', 'پارسل 4', 'takeaway', 14]
];

const SEED_MENU = [
  // BBQ Platters
  ['platter-bbq 2 persons', 'bbq-platters', 'BBQ Platters', 'باربی کیو پلیٹر', 'BBQ platter, 2 persons', 'باربی کیو پلیٹر (2 افراد)', '2 chicken boti, 2 malai boti, 2 seekh kabab, rice, raita, cold drink', '2 چکن بوٹی، 2 ملائی بوٹی، 2 سیخ کباب، چاول، رائتہ، کولڈ ڈرنک', 1199, 'img/platter.jpg', 1],
  ['platter-bbq 3 to 4 persons', 'bbq-platters', 'BBQ Platters', 'باربی کیو پلیٹر', 'BBQ platter, 3 to 4 persons', 'باربی کیو پلیٹر (3 سے 4 افراد)', '3 chicken boti, 3 malai boti, 3 seekh kabab, 3 fish, 1 chicken piece, 1 beef piece, 2 quail, rice', '3 چکن بوٹی، 3 ملائی بوٹی، 3 سیخ کباب، 3 فش، 1 چکن پیس، 1 بیف پیس، 2 بٹیر، چاول', 2999, 'img/platter.jpg', 2],
  ['platter-bbq 6 persons', 'bbq-platters', 'BBQ Platters', 'باربی کیو پلیٹر', 'BBQ platter, 6 persons', 'باربی کیو پلیٹر (6 افراد)', '5 chicken boti, 5 malai boti, 5 seekh kabab, 5 fish, 4 quail, 2 chicken pieces, 2 beef pieces, rice', '5 چکن بوٹی، 5 ملائی بوٹی، 5 سیخ کباب، 5 فش، 4 بٹیر، 2 چکن پیس، 2 بیف پیس، چاول', 5499, 'img/platter.jpg', 3],
  // Shinwari Platters
  ['platter-shinwari 4 persons', 'shinwari', 'Shinwari Platters', 'شنواری پلیٹر', 'Shinwari platter, 4 persons', 'شنواری پلیٹر (4 افراد)', '3 chicken boti, 3 malai boti, 3 seekh kabab, 3 fish, 1 chicken piece, 1 beef piece, 2 quail, 2 mutton chops, rice', '3 چکن بوٹی، 3 ملائی بوٹی، 3 سیخ کباب، 3 فش، 1 چکن پیس، 1 بیف پیس، 2 بٹیر، 2 مٹن چانپ، چاول', 4799, 'img/kebab.jpg', 4],
  ['platter-shinwari 6 to 7 persons', 'shinwari', 'Shinwari Platters', 'شنواری پلیٹر', 'Shinwari platter, 6 to 7 persons', 'شنواری پلیٹر (6 سے 7 افراد)', '5 chicken boti, 5 malai boti, 5 seekh kabab, 5 fish, 4 quail, 2 chicken pieces, 2 beef pieces, 3 mutton chops, rice', '5 چکن بوٹی، 5 ملائی بوٹی، 5 سیخ کباب، 5 فش، 4 بٹیر، 2 چکن پیس، 2 بیف پیس، 3 مٹن چانپ، چاول', 7999, 'img/kebab.jpg', 5],
  // Arabic Mandi
  ['mandi 1 person', 'mandi', 'Arabic Mandi', 'عربی مندی', 'Arabic mandi, 1 person', 'عربی مندی (1 فرد)', 'Chicken piece and rice', 'چکن پیس اور چاول', 899, 'img/platter-l.jpg', 6],
  ['mandi 2 persons', 'mandi', 'Arabic Mandi', 'عربی مندی', 'Arabic mandi, 2 persons', 'عربی مندی (2 افراد)', 'Half chicken and full rice', 'آدھا چکن اور فل چاول', 1699, 'img/platter-l.jpg', 7],
  ['mandi 4 persons', 'mandi', 'Arabic Mandi', 'عربی مندی', 'Arabic mandi, 4 persons', 'عربی مندی (4 افراد)', 'Full chicken and rice', 'فل چکن اور چاول', 2999, 'img/platter-l.jpg', 8],
  // Barbecue
  ['bbq Chicken boti', 'bbq', 'Barbecue', 'باربی کیو', 'Chicken boti (4 pcs)', 'چکن بوٹی (4 پیس)', '', '', 399, 'img/tikka.jpg', 9],
  ['bbq Achari boti', 'bbq', 'Barbecue', 'باربی کیو', 'Achari boti (4 pcs)', 'اچاری بوٹی (4 پیس)', '', '', 449, 'img/tikka.jpg', 10],
  ['bbq Angara boti', 'bbq', 'Barbecue', 'باربی کیو', 'Angara boti (4 pcs)', 'انگارہ بوٹی (4 پیس)', '', '', 449, 'img/tikka.jpg', 11],
  ['bbq Green boti', 'bbq', 'Barbecue', 'باربی کیو', 'Green boti (4 pcs)', 'گرین بوٹی (4 پیس)', '', '', 549, 'img/tikka.jpg', 12],
  ['bbq Malai boti', 'bbq', 'Barbecue', 'باربی کیو', 'Malai boti (4 pcs)', 'ملائی بوٹی (4 پیس)', '', '', 449, 'img/tikka.jpg', 13],
  ['bbq Bihari boti', 'bbq', 'Barbecue', 'باربی کیو', 'Bihari boti (4 pcs)', 'بِہاری بوٹی (4 پیس)', '', '', 449, 'img/tikka.jpg', 14],
  ['bbq Chest piece', 'bbq', 'Barbecue', 'باربی کیو', 'Chest piece (1 pc)', 'چکن چیسٹ پیس (1 پیس)', '', '', 449, 'img/tikka.jpg', 15],
  ['bbq Leg piece', 'bbq', 'Barbecue', 'باربی کیو', 'Leg piece (1 pc)', 'لیگ پیس (1 پیس)', '', '', 399, 'img/tikka.jpg', 16],
  ['bbq Chicken wings', 'bbq', 'Barbecue', 'باربی کیو', 'Chicken wings (4 pcs)', 'چکن ونگز (4 پیس)', '', '', 399, 'img/tikka.jpg', 17],
  ['bbq Chicken kabab', 'bbq', 'Barbecue', 'باربی کیو', 'Chicken kabab (1 pc)', 'چکن کباب (1 پیس)', '', '', 199, 'img/kebab.jpg', 18],
  ['bbq Beef kabab', 'bbq', 'Barbecue', 'باربی کیو', 'Beef kabab (1 pc)', 'بیف کباب (1 پیس)', '', '', 249, 'img/kebab.jpg', 19],
  ['bbq Beef tikka', 'bbq', 'Barbecue', 'باربی کیو', 'Beef tikka (4 pcs)', 'بیف تکہ (4 پیس)', '', '', 499, 'img/tikka.jpg', 20],
  ['bbq Afghani tikka', 'bbq', 'Barbecue', 'باربی کیو', 'Afghani tikka (4 pcs)', 'افغانی تکہ (4 پیس)', '', '', 549, 'img/tikka.jpg', 21],
  ['bbq Fish tikka', 'bbq', 'Barbecue', 'باربی کیو', 'Fish tikka (4 pcs)', 'فش تکہ (4 پیس)', '', '', 499, 'img/tikka.jpg', 22],
  ['bbq Quail', 'bbq', 'Barbecue', 'باربی کیو', 'Quail (1 pc)', 'بٹیر (1 پیس)', '', '', 249, 'img/tikka.jpg', 23],
  // Fried Chicken Boti
  ['fry Dozen', 'fry', 'Fried Chicken Boti', 'چکن بوٹی فرائی', 'Fried chicken boti, Dozen', 'چکن بوٹی فرائی، درجن', '', '', 3999, 'img/tikka-l.jpg', 24],
  ['fry Half dozen', 'fry', 'Fried Chicken Boti', 'چکن بوٹی فرائی', 'Fried chicken boti, Half dozen', 'چکن بوٹی فرائی، آدھا درجن', '', '', 1999, 'img/tikka-l.jpg', 25],
  // Karahi & Handi
  ['karahi Chicken', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Chicken karahi', 'چکن کڑاہی', '', '', 1599, 'img/karahi.jpg', 26],
  ['karahi Achari', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Achari karahi', 'اچاری کڑاہی', '', '', 1799, 'img/karahi.jpg', 27],
  ['karahi White', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'White karahi', 'وائٹ کڑاہی', '', '', 1999, 'img/karahi.jpg', 28],
  ['karahi Shinwari', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Shinwari karahi', 'شنواری کڑاہی', '', '', 1799, 'img/karahi.jpg', 29],
  ['karahi Makhni', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Makhni karahi', 'مکھنی کڑاہی', '', '', 1899, 'img/karahi.jpg', 30],
  ['karahi Lahori', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Special Lahori karahi', 'اسپیشل لاہوری کڑاہی', '', '', 1999, 'img/karahi.jpg', 31],
  ['karahi Chicken handi', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Chicken handi', 'چکن ہانڈی', '', '', 1999, 'img/karahi.jpg', 32],
  ['karahi White handi', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Chicken white handi', 'چکن وائٹ ہانڈی', '', '', 2199, 'img/karahi.jpg', 33],
  ['karahi Kabab', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Kabab karahi', 'کباب کڑاہی', '', '', 2799, 'img/karahi.jpg', 34],
  ['karahi Beef tikka', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Beef tikka karahi', 'بیف تکہ کڑاہی', '', '', 2999, 'img/karahi.jpg', 35],
  ['karahi Mutton', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Mutton karahi', 'مٹن کڑاہی', '', '', 3799, 'img/karahi.jpg', 36],
  ['karahi Mutton white', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Mutton white karahi', 'مٹن وائٹ کڑاہی', '', '', 3999, 'img/karahi.jpg', 37],
  ['karahi Mutton Shinwari', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Mutton Shinwari karahi', 'مٹن شنواری کڑاہی', '', '', 3999, 'img/karahi.jpg', 38],
  ['karahi Desi chicken', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Desi chicken karahi', 'دیسی مرغ کڑاہی', '', '', 3799, 'img/karahi.jpg', 39],
  ['karahi Desi white', 'karahi', 'Karahi & Handi', 'کڑاہی اور ہانڈی', 'Desi white karahi', 'دیسی وائٹ کڑاہی', '', '', 3999, 'img/karahi.jpg', 40],
  // Curries
  ['salan Chicken korma', 'salan', 'Curries', 'سالن', 'Chicken korma', 'چکن قورمہ', '', '', 399, 'img/karahi-l.jpg', 41],
  ['salan Aloo keema', 'salan', 'Curries', 'سالن', 'Aloo keema', 'آلو قیمہ', '', '', 449, 'img/karahi-l.jpg', 42],
  ['salan Matar keema', 'salan', 'Curries', 'سالن', 'Matar keema', 'مٹر قیمہ', '', '', 449, 'img/karahi-l.jpg', 43],
  ['salan Jalfrezi', 'salan', 'Curries', 'سالن', 'Chicken jalfrezi', 'چکن جلفریزی', '', '', 549, 'img/karahi-l.jpg', 44],
  ['salan Katwa gosht', 'salan', 'Curries', 'سالن', 'Katwa gosht', 'کٹوا گوشت', '', '', 599, 'img/karahi-l.jpg', 45],
  ['salan Namkeen rosh', 'salan', 'Curries', 'سالن', 'Namkeen rosh', 'نمکین روش', '', '', 1199, 'img/karahi-l.jpg', 46],
  // Rice
  ['rice Chicken biryani', 'rice', 'Rice', 'چاول', 'Chicken biryani (Full)', 'چکن بریانی (فل پلیٹ)', '', '', 649, 'img/platter-l.jpg', 47],
  ['rice Chicken biryani half', 'rice', 'Rice', 'چاول', 'Chicken biryani (Half)', 'چکن بریانی (ہاف پلیٹ)', '', '', 399, 'img/platter-l.jpg', 48],
  ['rice Kabuli pulao', 'rice', 'Rice', 'چاول', 'Kabuli pulao', 'کابلی پلاؤ', '', '', 899, 'img/platter-l.jpg', 49],
  ['rice Half Kabuli', 'rice', 'Rice', 'چاول', 'Half Kabuli pulao', 'ہاف کابلی پلاؤ', '', '', 499, 'img/platter-l.jpg', 50],
  // Daal & Sabzi
  ['daal Daal mash', 'daal', 'Daal & Sabzi', 'دال اور سبزی', 'Daal mash', 'دال ماش', '', '', 249, 'img/daal.jpg', 50],
  ['daal Shahi mash', 'daal', 'Daal & Sabzi', 'دال اور سبزی', 'Shahi daal mash', 'شاہی دال ماش', '', '', 299, 'img/daal.jpg', 51],
  ['daal Daal chana', 'daal', 'Daal & Sabzi', 'دال اور سبزی', 'Daal chana', 'دال چنا', '', '', 249, 'img/daal.jpg', 52],
  ['daal Shahi chana', 'daal', 'Daal & Sabzi', 'دال اور سبزی', 'Shahi daal chana', 'شاہی دال چنا', '', '', 299, 'img/daal.jpg', 53],
  ['daal Lobia', 'daal', 'Daal & Sabzi', 'دال اور سبزی', 'Lobia', 'لوبیہ', '', '', 249, 'img/daal.jpg', 54],
  ['daal Shahi lobia', 'daal', 'Daal & Sabzi', 'دال اور سبزی', 'Shahi lobia', 'شاہی لوبیہ', '', '', 299, 'img/daal.jpg', 55],
  ['daal Vegetables', 'daal', 'Daal & Sabzi', 'دال اور سبزی', 'Vegetables', 'سبزی', '', '', 249, 'img/daal.jpg', 56],
  ['daal Kari pakora', 'daal', 'Daal & Sabzi', 'دال اور سبزی', 'Kari pakora', 'کڑی پکوڑہ', '', '', 249, 'img/daal.jpg', 57],
  ['daal Chickpeas', 'daal', 'Daal & Sabzi', 'دال اور سبزی', 'Chickpeas', 'چنے', '', '', 249, 'img/daal.jpg', 58],
  ['daal Egg chanay', 'daal', 'Daal & Sabzi', 'دال اور سبزی', 'Egg chanay', 'انڈہ چنے', '', '', 299, 'img/daal.jpg', 59],
  ['daal Murgh chanay', 'daal', 'Daal & Sabzi', 'دال اور سبزی', 'Chicken chanay', 'مرغ چنے', '', '', 449, 'img/daal.jpg', 60],
  // Roti & Paratha
  ['roti Pateer roti', 'roti', 'Roti & Paratha', 'روٹی اور پراٹھا', 'Pateer roti', 'پتیر روٹی', '', '', 25, '', 61],
  ['roti Naan', 'roti', 'Roti & Paratha', 'روٹی اور پراٹھا', 'Naan', 'نان', '', '', 35, '', 62],
  ['roti Plain paratha', 'roti', 'Roti & Paratha', 'روٹی اور پراٹھا', 'Plain paratha', 'سادہ پراٹھا', '', '', 70, '', 63],
  // Tea
  ['tea Plain tea', 'tea', 'Tea', 'چائے', 'Plain tea', 'سادہ چائے', '', '', 80, '', 64],
  ['tea Special tea', 'tea', 'Tea', 'چائے', 'Special tea', 'اسپیشل چائے', '', '', 100, '', 65],
  ['tea Jaggery tea', 'tea', 'Tea', 'چائے', 'Jaggery tea', 'گڑ والی چائے', '', '', 120, '', 66],
  ['tea Malai tea', 'tea', 'Tea', 'چائے', 'Malai tea', 'ملائی والی چائے', '', '', 120, '', 67],
  ['tea Kashmiri tea', 'tea', 'Tea', 'چائے', 'Kashmiri tea', 'کشمیری چائے', '', '', 150, '', 68],
  ['tea Malai plate', 'tea', 'Tea', 'چائے', 'Malai plate', 'ملائی پلیٹ', '', '', 250, '', 69],
  // Salad & Drinks
  ['side Chutney', 'side', 'Salad & Drinks', 'سلاد، رائتہ، پانی', 'Chutney', 'چٹنی', '', '', 49, '', 70],
  ['side Raita', 'side', 'Salad & Drinks', 'سلاد، رائتہ، پانی', 'Raita', 'رائتہ', '', '', 99, '', 71],
  ['side Salad', 'side', 'Salad & Drinks', 'سلاد، رائتہ، پانی', 'Salad', 'سلاد', '', '', 99, '', 72],
  ['side Cold drink', 'side', 'Salad & Drinks', 'سلاد، رائتہ، پانی', 'Cold drink', 'کولڈ ڈرنک', '', '', 0, '', 73],
  ['side Water, ½ litre', 'side', 'Salad & Drinks', 'سلاد، رائتہ، پانی', 'Water, ½ litre', 'پانی بوتل ½ لیٹر', '', '', 49, '', 74],
  ['side Water, 1½ litre', 'side', 'Salad & Drinks', 'سلاد، رائتہ، پانی', 'Water, 1½ litre', 'پانی بوتل 1½ لیٹر', '', '', 99, '', 75]
];

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      cat_en TEXT NOT NULL,
      cat_ur TEXT NOT NULL,
      name_en TEXT NOT NULL,
      name_ur TEXT NOT NULL,
      desc_en TEXT DEFAULT '',
      desc_ur TEXT DEFAULT '',
      price INTEGER NOT NULL DEFAULT 0,
      img TEXT DEFAULT '',
      available BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS restaurant_tables (
      id SERIAL PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      label_en TEXT NOT NULL,
      label_ur TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'dinein',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS khata_accounts (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      order_no TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'pos',
      table_id INTEGER REFERENCES restaurant_tables(id) ON DELETE SET NULL,
      table_label TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      payment_method TEXT DEFAULT '',
      subtotal INTEGER NOT NULL DEFAULT 0,
      discount INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL DEFAULT 0,
      customer_name TEXT DEFAULT '',
      customer_phone TEXT DEFAULT '',
      customer_addr TEXT DEFAULT '',
      note TEXT DEFAULT '',
      khata_id INTEGER REFERENCES khata_accounts(id) ON DELETE SET NULL,
      khata_name TEXT DEFAULT '',
      printed_count INTEGER NOT NULL DEFAULT 0,
      shift_date DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'Asia/Karachi' - INTERVAL '1 hour')::date),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      closed_at TIMESTAMPTZ
    );

    ALTER TABLE orders ADD COLUMN IF NOT EXISTS khata_id INTEGER REFERENCES khata_accounts(id) ON DELETE SET NULL;
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS khata_name TEXT DEFAULT '';
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS printed_count INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS shift_date DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'Asia/Karachi' - INTERVAL '1 hour')::date);

    CREATE TABLE IF NOT EXISTS order_items (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id TEXT DEFAULT '',
      name_en TEXT NOT NULL,
      name_ur TEXT NOT NULL,
      unit_price INTEGER NOT NULL DEFAULT 0,
      qty INTEGER NOT NULL DEFAULT 1,
      line_total INTEGER NOT NULL DEFAULT 0
    );
  `);

  for (const row of SEED_MENU) {
    await pool.query(
      `INSERT INTO menu_items (id, category, cat_en, cat_ur, name_en, name_ur, desc_en, desc_ur, price, img, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET name_en = EXCLUDED.name_en, name_ur = EXCLUDED.name_ur, price = EXCLUDED.price, sort_order = EXCLUDED.sort_order`,
      row
    );
  }

  const { rows: tCount } = await pool.query('SELECT COUNT(*)::int AS c FROM restaurant_tables');
  if (tCount[0].c === 0) {
    for (const row of SEED_TABLES) {
      await pool.query(
        `INSERT INTO restaurant_tables (code, label_en, label_ur, kind, sort_order)
         VALUES ($1,$2,$3,$4,$5) ON CONFLICT (code) DO NOTHING`,
        row
      );
    }
  } else {
    await pool.query(`UPDATE restaurant_tables SET code = 'P1', label_en = 'Parcel 1', label_ur = 'پارسل 1' WHERE code = 'TK1'`);
    await pool.query(`UPDATE restaurant_tables SET code = 'P2', label_en = 'Parcel 2', label_ur = 'پارسل 2' WHERE code = 'TK2'`);
    for (const row of SEED_TABLES.filter(r => r[3] === 'takeaway')) {
      await pool.query(
        `INSERT INTO restaurant_tables (code, label_en, label_ur, kind, sort_order)
         VALUES ($1,$2,$3,$4,$5) ON CONFLICT (code) DO NOTHING`,
        row
      );
    }
  }
}
