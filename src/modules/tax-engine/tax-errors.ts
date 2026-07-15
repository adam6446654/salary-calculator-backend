export class TaxDatasetNotFoundError extends Error {
  public constructor(public readonly taxYearId: string) {
    super(`Published tax dataset not found: ${taxYearId}`);
    this.name = 'TaxDatasetNotFoundError';
  }
}

export class InvalidTaxDatasetError extends Error {
  public constructor(public readonly issues: string[]) {
    super(`Invalid tax dataset: ${issues.join('; ')}`);
    this.name = 'InvalidTaxDatasetError';
  }
}
