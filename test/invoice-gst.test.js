const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');
const reports = require('../lib/reports');

function orderWith(items, coupon, total) {
  return {
    id: 1001,
    date: '29/11/2026',
    customer: 'Test Customer',
    status: 'completed',
    paymentMode: 'cash',
    items,
    coupon: coupon || '',
    subtotal: total ? total.subtotal : undefined,
    discount: total ? total.discount : undefined,
    tax: total ? total.tax : undefined,
    total: total ? total.total : undefined
  };
}

test('invoice uses the same HSN GST and total as the billed order', () => {
  const items = [{ id: 0, name: 'Rice', sku: 'R0', hsn: '1006', price: 100, qty: 2 }];
  const billed = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures(orderWith(items, ''));

  assert.deepEqual(
    { tax: printed.tax, total: printed.total, gstPercent: printed.rows[0].gstPercent },
    { tax: billed.tax, total: billed.total, gstPercent: billed.lines[0].gstPercent }
  );
});

test('CURRENT BEHAVIOUR: invoice uses the same HSN slab as pricing without gstRate', () => {
  const items = [{ id: 1, name: 'Rice', sku: 'R1', hsn: '1006', price: 100, qty: 2 }];
  const billed = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures(orderWith(items, ''));

  assert.equal(billed.tax, 10);
  assert.equal(billed.total, 210);
  assert.equal(billed.lines[0].gstPercent, 5);

  assert.equal(printed.tax, 10);
  assert.equal(printed.total, 210);
  assert.equal(printed.rows[0].gstPercent, 5);
});

test('CURRENT BEHAVIOUR: SAVE10 uses the same discount and tax basis in pricing and invoice', () => {
  const items = [{ id: 2, name: 'Rice', sku: 'R2', hsn: '1006', price: 1000, qty: 1 }];
  const billed = pricing.computeTotals(items, 'SAVE10');
  const printed = invoice.computeInvoiceFigures(orderWith(items, 'SAVE10'));

  assert.deepEqual(
    { discount: billed.discount, tax: billed.tax, total: billed.total },
    { discount: 100, tax: 45, total: 945 }
  );
  assert.deepEqual(
    { discount: printed.discount, tax: printed.tax, total: printed.total },
    { discount: 100, tax: 45, total: 945 }
  );
});

test('CURRENT BEHAVIOUR: invoice honors the configured maxDiscount cap', () => {
  const items = [{ id: 3, name: 'Coffee', sku: 'C1', hsn: '0901', price: 2000, qty: 1 }];
  const billed = pricing.computeTotals(items, 'SAVE10');
  const printed = invoice.computeInvoiceFigures(orderWith(items, 'SAVE10'));

  assert.equal(billed.discount, 150); // config maxDiscount for SAVE10
  assert.equal(printed.discount, 150);
  assert.equal(billed.total, 2183);
  assert.equal(printed.total, 2183);
});

test('CURRENT BEHAVIOUR: an explicit numeric gstRate makes pricing and invoice agree', () => {
  const items = [{ id: 4, name: 'Rice', sku: 'R4', hsn: '1006', gstRate: 5, price: 100, qty: 2 }];
  const billed = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures(orderWith(items, ''));

  assert.equal(billed.tax, 10);
  assert.equal(printed.tax, 10);
  assert.equal(billed.total, printed.total);
  assert.equal(printed.rows[0].gstPercent, 5);
});

test('CURRENT BEHAVIOUR: GST reconciliation matches the invoice and does not render a warning', () => {
  const items = [{ id: 5, name: 'Rice', sku: 'R5', hsn: '1006', price: 100, qty: 2 }];
  const billed = pricing.computeTotals(items, '');
  const order = orderWith(items, '', billed);
  const reconciliation = reports.getGstReconciliation({ orders: [order] });

  assert.equal(reconciliation.totalChecked, 1);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.totalDelta, 0);
  assert.equal(reconciliation.rows[0].matched, true);
  assert.equal(reconciliation.rows[0].delta, 0);

  const html = invoice.render(order);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice:/);
});
