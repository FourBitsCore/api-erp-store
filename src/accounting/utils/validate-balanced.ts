import { AppException } from '../../common/exceptions/app.exception';
import { toDecimal } from '../../common/validators/money';

export interface BalancedLineInput {
  accountId: string;
  debit?: string | number;
  credit?: string | number;
}

export interface BalancedTotals {
  totalDebit: ReturnType<typeof toDecimal>;
  totalCredit: ReturnType<typeof toDecimal>;
}

export function validateBalancedLines(lines: BalancedLineInput[]): BalancedTotals {
  if (!lines || lines.length < 2) {
    throw new AppException('INVALID_JOURNAL_LINE', 'Journal entry requires at least two lines', 422);
  }

  let totalDebit = toDecimal(0);
  let totalCredit = toDecimal(0);

  for (const line of lines) {
    const debit = line.debit !== undefined && line.debit !== null ? toDecimal(line.debit) : toDecimal(0);
    const credit = line.credit !== undefined && line.credit !== null ? toDecimal(line.credit) : toDecimal(0);

    if (debit.isZero() && credit.isZero()) {
      throw new AppException('INVALID_JOURNAL_LINE', 'Each journal line must have a debit or credit amount', 422);
    }
    if (!debit.isZero() && !credit.isZero()) {
      throw new AppException('INVALID_JOURNAL_LINE', 'A journal line cannot have both debit and credit', 422);
    }

    totalDebit = totalDebit.plus(debit);
    totalCredit = totalCredit.plus(credit);
  }

  if (!totalDebit.equals(totalCredit)) {
    throw new AppException(
      'UNBALANCED_JOURNAL',
      'Journal total debit must equal total credit',
      422,
      { totalDebit: totalDebit.toString(), totalCredit: totalCredit.toString() },
    );
  }

  return { totalDebit, totalCredit };
}
