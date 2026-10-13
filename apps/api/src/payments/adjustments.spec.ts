import { planAdjustment, planSeatChange, proportionalAmounts } from './adjustments';
import { computeAmounts } from './money';

const policy = { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' } as const;
const passengerPays = { mode: 'PERCENT', value: 10, chargedTo: 'PASSENGER' } as const;

describe('planAdjustment', () => {
  const two = computeAmounts(2000, 2, policy);
  it('aucun ajustement si le montant est identique', () => {
    expect(planAdjustment(two, computeAmounts(2000, 2, policy)).kind).toBe('NONE');
  });
  it('complément à prélever quand le montant augmente', () => {
    expect(planAdjustment(two, computeAmounts(2000, 3, policy))).toMatchObject({ kind: 'CHARGE', amountXof: 2000 });
  });
  it('remboursement de la différence quand le montant baisse', () => {
    expect(planAdjustment(two, computeAmounts(1500, 2, policy))).toMatchObject({ kind: 'REFUND', amountXof: 1000 });
  });
  it('la commission à la charge du passager est comprise dans la différence', () => {
    const before = computeAmounts(2000, 1, passengerPays);
    const after = computeAmounts(2000, 2, passengerPays);
    expect(planAdjustment(before, after)).toMatchObject({ kind: 'CHARGE', amountXof: 2200 });
  });
});

describe('proportionalAmounts', () => {
  it('réduit chaque composante au prorata en gardant payé = net + commission', () => {
    const three = computeAmounts(1000, 3, policy);
    const one = proportionalAmounts(three, 3, 1);
    expect(one).toEqual({ subtotalXof: 1000, commissionXof: 100, passengerPaysXof: 1000, driverNetXof: 900 });
    expect(one.passengerPaysXof).toBe(one.driverNetXof + one.commissionXof);
  });
  it('arrondit à l’entier inférieur sans créer de fraction', () => {
    const a = { subtotalXof: 1001, commissionXof: 101, passengerPaysXof: 1001, driverNetXof: 900 };
    const r = proportionalAmounts(a, 3, 1);
    expect(Number.isInteger(r.passengerPaysXof) && Number.isInteger(r.commissionXof)).toBe(true);
    expect(r.passengerPaysXof).toBe(r.driverNetXof + r.commissionXof);
  });
  it('refuse une augmentation ou un nombre de places invalide', () => {
    const a = computeAmounts(1000, 2, policy);
    expect(() => proportionalAmounts(a, 2, 3)).toThrow(RangeError);
    expect(() => proportionalAmounts(a, 0, 0)).toThrow(RangeError);
  });
});

describe('planSeatChange', () => {
  const paid = computeAmounts(1000, 2, policy);
  it('diminution : remboursement de la part des places retirées', () => {
    expect(planSeatChange(paid, computeAmounts(1000, 1, policy), 2, 1)).toMatchObject({ kind: 'REFUND', amountXof: 1000 });
  });
  it('augmentation : complément', () => {
    expect(planSeatChange(paid, computeAmounts(1000, 3, policy), 2, 3)).toMatchObject({ kind: 'CHARGE', amountXof: 1000 });
  });
  it('diminution : le nouveau montant de la politique actuelle fait foi quand il est plus bas', () => {
    expect(planSeatChange(paid, computeAmounts(1000, 1, passengerPays), 2, 1)).toMatchObject({ kind: 'REFUND', amountXof: 900 });
  });
  it('diminution alors que le prix a augmenté depuis : retombe sur le prorata, jamais de prélèvement', () => {
    const plan = planSeatChange(paid, computeAmounts(3000, 1, policy), 2, 1);
    expect(plan).toMatchObject({ kind: 'REFUND', amountXof: 1000 });
  });
  it('augmentation qui ne coûterait rien de plus : aucun mouvement', () => {
    expect(planSeatChange(paid, computeAmounts(0, 3, policy), 2, 3).kind).toBe('NONE');
  });
});
