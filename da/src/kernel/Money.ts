const AMOUNT_PATTERN = /^-?\d+(\.\d{1,2})?$/u;

/** Amount in euro cents, kept as an integer to avoid floating-point drift. */
export class Money {
  static readonly ZERO = new Money(0n);

  private constructor(readonly cents: bigint) {}

  /** Parses a decimal amount such as "12", "-3.5" or "19.99". */
  static tryParse(value: string): Money | null {
    if (!AMOUNT_PATTERN.test(value)) return null;
    const negative = value.startsWith("-");
    const [whole, fraction = ""] = value.replace(/^-/u, "").split(".");
    const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
    return new Money(negative ? -cents : cents);
  }

  static parse(value: string): Money {
    const money = Money.tryParse(value);
    if (!money) throw new TypeError(`Invalid amount: ${value}`);
    return money;
  }

  static sum(amounts: Iterable<Money>): Money {
    let cents = 0n;
    for (const amount of amounts) cents += amount.cents;
    return new Money(cents);
  }

  plus(other: Money): Money {
    return new Money(this.cents + other.cents);
  }

  isZero(): boolean {
    return this.cents === 0n;
  }

  isNegative(): boolean {
    return this.cents < 0n;
  }

  /** Euro value for display only; never use it for calculations. */
  toEuros(): number {
    return Number(this.cents) / 100;
  }
}
