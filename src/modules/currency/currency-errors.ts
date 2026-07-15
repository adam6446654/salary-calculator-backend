export class ExchangeRateUnavailableError extends Error {
  public constructor(
    public readonly baseCurrency: string,
    public readonly targetCurrency: string,
  ) {
    super(`No safe exchange rate is available for ${baseCurrency}/${targetCurrency}`);
    this.name = 'ExchangeRateUnavailableError';
  }
}
