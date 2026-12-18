// Deterministic generator for the DEMO sales dataset (synthetic). Run: npm run demo-data
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
let s = 20240101;
const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const wpick = (a, w) => { let r = rnd() * w.reduce((x, y) => x + y, 0); for (let i = 0; i < a.length; i++) { r -= w[i]; if (r <= 0) return a[i]; } return a[a.length - 1]; };

const products = [
  ['Laptop Pro 15', 'Electronics', 1200, 0.22], ['Wireless Mouse', 'Electronics', 25, 0.4], ['Mechanical Keyboard', 'Electronics', 90, 0.35],
  ['4K Monitor', 'Electronics', 380, 0.25], ['Office Chair', 'Furniture', 210, 0.3], ['Standing Desk', 'Furniture', 450, 0.28],
  ['Bookshelf', 'Furniture', 130, 0.3], ['Notebook Pack', 'Stationery', 12, 0.5], ['Gel Pens Box', 'Stationery', 9, 0.5],
  ['Desk Organizer', 'Stationery', 22, 0.45], ['Noise-Cancel Headphones', 'Accessories', 180, 0.3], ['USB-C Hub', 'Accessories', 45, 0.38], ['Laptop Backpack', 'Accessories', 60, 0.35],
];
const regions = ['North', 'South', 'East', 'West'];
const segments = ['Consumer', 'Corporate', 'Small Business'];
const seasonal = { 8: 0.55, 11: 1.6, 12: 1.9, 1: 0.9, 2: 0.9 };
const rows = [];
let id = 1000;
for (let y = 2024; y <= 2025; y++) {
  for (let m = 1; m <= 12; m++) {
    if (y === 2025 && m > 6) break;
    const n = Math.max(5, Math.round(13 * (seasonal[m] ?? 1)));
    for (let i = 0; i < n; i++) {
      const [product, category, price, margin] = pick(products);
      const region = wpick(regions, [2, 2, 2, 3]);
      const seg = pick(segments);
      const day = 1 + Math.floor(rnd() * 28);
      const qty = category === 'Stationery' ? 5 + Math.floor(rnd() * 25) : category === 'Electronics' && price > 300 ? 1 + Math.floor(rnd() * 3) : 1 + Math.floor(rnd() * 6);
      const discount = rnd() < 0.08 ? 0.35 + rnd() * 0.15 : rnd() < 0.3 ? 0.05 + rnd() * 0.1 : 0;
      const unit = +(price * (1 - discount)).toFixed(2);
      const revenue = +(qty * unit).toFixed(2);
      const cost = price * (1 - margin) * qty;
      const profit = +(revenue - cost).toFixed(2);
      rows.push([`ORD-${id++}`, `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`, product, category, region, qty, unit, revenue, profit, seg]);
    }
  }
}
// Planted anomaly: bulk laptop order, March 2025, West.
rows.push([`ORD-${id++}`, '2025-03-14', 'Laptop Pro 15', 'Electronics', 'West', 60, 1150, 69000, 15000, 'Corporate']);
rows.sort((a, b) => a[1].localeCompare(b[1]));
// Quality issues: 3 missing cells, 1 duplicate row.
rows[10][9] = ''; rows[57][4] = ''; rows[120][8] = '';
rows.push([...rows[30]]);
const header = 'order_id,order_date,product,category,region,quantity,unit_price,revenue,profit,customer_segment';
const csv = [header, ...rows.map((r) => r.join(','))].join('\n') + '\n';
fs.writeFileSync(path.join(here, '../src/data/demo_sales.csv'), csv);
console.log(`demo_sales.csv: ${rows.length} rows`);
