export class InvalidCalculationInputError extends Error {
  public constructor(
    public readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = 'InvalidCalculationInputError';
  }
}
