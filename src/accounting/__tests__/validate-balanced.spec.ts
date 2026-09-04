import { AppException } from '../../common/exceptions/app.exception';
import { validateBalancedLines } from '../utils/validate-balanced';

describe('validateBalancedLines', () => {
  it('accepts balanced entries', () => {
    const result = validateBalancedLines([
      { accountId: 'a', debit: '1000' },
      { accountId: 'b', credit: '1000' },
    ]);
    expect(result.totalDebit.toString()).toBe('1000');
    expect(result.totalCredit.toString()).toBe('1000');
  });

  it('rejects unbalanced entries', () => {
    expect(() =>
      validateBalancedLines([
        { accountId: 'a', debit: '1000' },
        { accountId: 'b', credit: '900' },
      ]),
    ).toThrow(AppException);
  });

  it('rejects a single line entry', () => {
    expect(() => validateBalancedLines([{ accountId: 'a', debit: '100' }])).toThrow(AppException);
  });

  it('rejects lines with both debit and credit', () => {
    expect(() =>
      validateBalancedLines([
        { accountId: 'a', debit: '100', credit: '100' },
        { accountId: 'b', debit: '50' },
        { accountId: 'c', credit: '150' },
      ]),
    ).toThrow(AppException);
  });

  it('rejects lines with neither debit nor credit', () => {
    expect(() =>
      validateBalancedLines([
        { accountId: 'a', debit: '0' },
        { accountId: 'b', credit: '100' },
      ]),
    ).toThrow(AppException);
  });

  it('handles decimal amounts exactly', () => {
    const result = validateBalancedLines([
      { accountId: 'a', debit: '10.55' },
      { accountId: 'b', debit: '0.45' },
      { accountId: 'c', credit: '11.00' },
    ]);
    expect(result.totalDebit.equals(result.totalCredit)).toBe(true);
  });
});
