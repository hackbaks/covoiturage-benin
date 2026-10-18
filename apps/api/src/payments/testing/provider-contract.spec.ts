import { describeProviderContract } from './provider-contract';
import { StubPaymentProvider } from '../stub.provider';

const stub = new StubPaymentProvider();
describeProviderContract('stub', { provider: () => stub, goodPhone: '+22997000001', failingPhone: '+22997000000',
  pending: { arm: () => { stub.pendingCharges = 1; }, settle: (key, outcome) => stub.settle('charge', key, outcome) },
});
