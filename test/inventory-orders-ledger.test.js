const test = require('node:test');
const assert = require('node:assert/strict');

const inventory = require('../lib/inventory');
const orders = require('../lib/orders');
const ledger = require('../lib/ledger');

test('selling exactly the remaining sellable stock is allowed', () => {
  const products = [
    { id: 6, name: 'A2 Gir Cow Ghee 500ml', stock: 1, reserved: 0 },
    { id: 10, name: 'Byadgi Chilli Powder 500g', stock: 4, reserved: 3 }
  ];

  assert.deepEqual(inventory.check(products, [{ id: 6, qty: 1 }]), { ok: true });
  assert.deepEqual(inventory.check(products, [{ id: 10, qty: 1 }]), { ok: true });
});

test('cancelling an order restores stock for its line item ids', () => {
  const db = {
    products: [{ id: 6, name: 'A2 Gir Cow Ghee 500ml', stock: 0, reserved: 0 }],
    orders: [{
      id: 1007,
      status: 'pending',
      date: '10/03/2022',
      items: [{ id: 6, name: 'A2 Gir Cow Ghee 500ml', qty: 1, price: 450 }],
      paymentMode: 'cash',
      total: 450
    }],
    customers: []
  };

  const result = orders.cancel(db, 1007, 'Cancelled by test');

  assert.equal(result.ok, true);
  assert.equal(db.orders[0].status, 'cancelled');
  assert.equal(db.products[0].stock, 1);
});

test('order history sorts DD/MM/YYYY dates chronologically and filters date ranges', () => {
  const db = {
    orders: [
      { id: 1004, date: '30/01/2022', status: 'completed', customer: 'A' },
      { id: 1001, date: '28/12/2021', status: 'completed', customer: 'B' },
      { id: 1008, date: '15/03/2022', status: 'completed', customer: 'C' }
    ]
  };

  assert.deepEqual(orders.list(db, {}).map((order) => order.id), [1008, 1004, 1001]);
  assert.deepEqual(
    orders.list(db, { from: '2022-01-01', to: '2022-02-01' }).map((order) => order.id),
    [1004]
  );
});

test('recording a settlement converts the request amount to a number before adding it', () => {
  const db = {
    customers: [{
      id: 1,
      name: 'Meera Joshi',
      openingBalance: 432.01,
      totalBilled: 2000,
      totalSettled: 1200
    }],
    settlements: [],
    nextSettlementId: 501
  };

  const result = ledger.recordSettlement(db, 1, '500', 'upi', 'Part payment');

  assert.equal(result.ok, true);
  assert.equal(db.customers[0].totalSettled, 1700);
  assert.equal(db.customers[0].balance, 732.01);
  assert.equal(result.settlement.amount, 500);
});
