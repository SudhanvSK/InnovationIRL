import { describe, expect, it } from 'vitest';
import type { CustomerStatement } from '@khata/core';
import { buildReminder, buildUpiLink, type ReminderLang } from './reminders';

const AS_OF = Date.UTC(2026, 11, 12, 10, 0); // 12 Dec 2026 15:30 IST

function makeStatement(overrides: Partial<CustomerStatement> = {}): CustomerStatement {
  return {
    shop: { name: 'Hubballi Demo Kirana', phone: '9000000099', upiId: 'ksdemo@upi' },
    customer: { id: 'cust-1', name: 'Ramesh Kulkarni', phone: '9000000001' },
    balancePaise: 50_000,
    asOf: AS_OF,
    lastPaymentAt: null,
    entries: [],
    ...overrides,
  };
}

describe('buildUpiLink', () => {
  it('formats the standard UPI link with integer paise math', () => {
    expect(
      buildUpiLink({
        upiId: 'ksdemo@upi',
        payeeName: 'Hubballi Demo Kirana',
        amountPaise: 123_456,
        note: 'Khata payment',
      }),
    ).toBe('upi://pay?pa=ksdemo@upi&pn=Hubballi%20Demo%20Kirana&am=1234.56&cu=INR&tn=Khata%20payment');
  });

  it('formats sub-rupee amounts accurately (50 paise -> 0.50)', () => {
    expect(
      buildUpiLink({
        upiId: 'ksdemo@upi',
        payeeName: 'Shop',
        amountPaise: 50,
        note: 'Pay',
      }),
    ).toContain('am=0.50');
  });
});

describe('buildReminder', () => {
  it('limits to maxItems newest-first, formats sale/payment/adjustment, and hides notes', () => {
    const entries: CustomerStatement['entries'] = [
      {
        at: AS_OF - 7000,
        dayKey: '2026-12-06',
        kind: 'sale',
        amountPaise: 10_000,
        method: null,
        note: 'SECRET_NOTE_DO_NOT_LEAK',
        lines: [{ productId: 'p1', name: 'Sugar', unit: 'kg', qtyMilli: 1000, unitPricePaise: 4600, lineTotalPaise: 4600 }],
      },
      { at: AS_OF - 6000, dayKey: '2026-12-07', kind: 'payment', amountPaise: -5_000, method: 'cash', note: 'SECRET_CASH_NOTE', lines: [] },
      { at: AS_OF - 5000, dayKey: '2026-12-08', kind: 'adjustment', amountPaise: 20_000, method: null, note: 'SECRET_ADJ_NOTE', lines: [] },
      { at: AS_OF - 4000, dayKey: '2026-12-09', kind: 'adjustment', amountPaise: -20_000, method: null, note: null, lines: [] },
      { at: AS_OF - 3000, dayKey: '2026-12-10', kind: 'payment', amountPaise: -10_000, method: 'upi', note: null, lines: [] },
      { at: AS_OF - 2000, dayKey: '2026-12-11', kind: 'sale', amountPaise: 25_000, method: null, note: null, lines: [{ productId: 'p2', name: 'Toor Dal', unit: 'kg', qtyMilli: 1500, unitPricePaise: 16500, lineTotalPaise: 24750 }] },
      {
        at: AS_OF - 1000,
        dayKey: '2026-12-12',
        kind: 'sale',
        amountPaise: 30_000,
        method: null,
        note: 'SECRET_TOP_NOTE',
        lines: [
          { productId: 'p1', name: 'Sona Masoori Rice', unit: 'kg', qtyMilli: 2000, unitPricePaise: 6200, lineTotalPaise: 12400 },
          { productId: 'p2', name: 'Toor Dal', unit: 'kg', qtyMilli: 1000, unitPricePaise: 16500, lineTotalPaise: 16500 },
          { productId: 'p3', name: 'Milk 500ml', unit: 'pcs', qtyMilli: 1000, unitPricePaise: 2800, lineTotalPaise: 2800 },
          { productId: 'p4', name: 'Matchbox', unit: 'pcs', qtyMilli: 2000, unitPricePaise: 200, lineTotalPaise: 400 },
        ],
      },
    ];

    const res = buildReminder(makeStatement({ entries }), { lang: 'en', includeUpi: true, maxItems: 5 });
    expect(res.lang).toBe('en');
    expect(res.upiLink).toBe('upi://pay?pa=ksdemo@upi&pn=Hubballi%20Demo%20Kirana&am=500.00&cu=INR&tn=Khata%20payment');

    const bulletLines = res.text.split('\n').filter((line) => line.startsWith('- '));
    expect(bulletLines).toHaveLength(5);
    expect(bulletLines[0]).toContain('12 Dec: Sona Masoori Rice 2 kg, Toor Dal 1 kg, Milk 500ml 1 pcs +1 more = ₹300.00');
    expect(bulletLines[1]).toContain('11 Dec: Toor Dal 1.5 kg = ₹250.00');
    expect(bulletLines[2]).toBe('- 10 Dec: Paid ₹100.00');
    expect(bulletLines[3]).toBe('- 9 Dec: Balance adjusted -₹200.00');
    expect(bulletLines[4]).toBe('- 8 Dec: Balance adjusted +₹200.00');

    expect(res.text).not.toContain('SECRET_');
    expect(res.text).not.toContain('cust-1');
  });

  it('starts with localized greetings in kn and hi and handles advance balance', () => {
    const knRes = buildReminder(makeStatement({ balancePaise: -25_000 }), { lang: 'kn', includeUpi: true });
    expect(knRes.text.startsWith('ನಮಸ್ಕಾರ Ramesh Kulkarni,')).toBe(true);
    expect(knRes.text).toContain('ಮುಂಗಡ ಮೊತ್ತ: ₹250.00');
    expect(knRes.upiLink).toBeNull();

    const hiRes = buildReminder(makeStatement({ balancePaise: 50_000 }), { lang: 'hi', includeUpi: true });
    expect(hiRes.text.startsWith('नमस्ते Ramesh Kulkarni जी,')).toBe(true);
    expect(hiRes.upiLink).not.toBeNull();
  });

  it('omits UPI link when balance is 0, includeUpi is false, or upiId is null', () => {
    const zero = buildReminder(makeStatement({ balancePaise: 0 }), { lang: 'en', includeUpi: true });
    expect(zero.text).toContain('You have no amount due as of 12 Dec. Thank you!');
    expect(zero.upiLink).toBeNull();

    const disabled = buildReminder(makeStatement({ balancePaise: 50_000 }), { lang: 'en', includeUpi: false });
    expect(disabled.upiLink).toBeNull();
    expect(disabled.text).not.toContain('upi://pay');

    const noUpi = buildReminder(
      makeStatement({ shop: { name: 'Shop', phone: null, upiId: null } }),
      { lang: 'en', includeUpi: true },
    );
    expect(noUpi.upiLink).toBeNull();
  });

  it('privacy: never includes other customer names or any 10-digit phone number across all languages', () => {
    const fixtureCustomers = [
      { id: 'c1', name: 'Ramesh Kulkarni', phone: '9000000001' },
      { id: 'c2', name: 'Ramesh Joshi', phone: '9000000002' },
      { id: 'c3', name: 'Lakshmi Hiremath', phone: '9000000003' },
      { id: 'c4', name: 'Fatima Shaikh', phone: '9000000004' },
      { id: 'c5', name: 'Anil Shetty', phone: '9000000005' },
    ];

    const langs: ReminderLang[] = ['en', 'kn', 'hi'];
    for (const c of fixtureCustomers) {
      const stmt = makeStatement({
        customer: c,
        entries: [
          {
            at: AS_OF - 1000,
            dayKey: '2026-12-12',
            kind: 'sale',
            amountPaise: 12_000,
            method: null,
            note: 'Came with Ramesh Joshi 9000000002',
            lines: [{ productId: 'p1', name: 'Sugar', unit: 'kg', qtyMilli: 2000, unitPricePaise: 4600, lineTotalPaise: 9200 }],
          },
        ],
      });

      for (const lang of langs) {
        const { text } = buildReminder(stmt, { lang, includeUpi: true });
        expect(text).toContain(c.name);
        expect(/\d{10}/.test(text)).toBe(false);
        for (const other of fixtureCustomers) {
          if (other.id !== c.id) {
            expect(text).not.toContain(other.name);
          }
        }
      }
    }
  });
});
