# Tax Engine

Tax is a labelled estimate driven by published `TaxYear` versions. Each version records effective dates, currency, taxability switches, official-source metadata, review date, brackets, and mandatory deductions. Brackets are marginal, ordered, range-checked, non-overlapping, optionally contiguous, and only the final bracket may be open-ended. Deductions are percentage or flat, select a taxable basis, and can be capped.

Only draft datasets are editable. Publication revalidates the complete bracket set and requires source metadata. No real tax rates are invented: the included seed is an explicit synthetic test jurisdiction and is blocked in production.
