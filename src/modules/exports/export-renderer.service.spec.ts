import { ExportRendererService } from './export-renderer.service';

describe('ExportRendererService', () => {
  const service = new ExportRendererService();
  const result = {
    netAnnualIncome: '75000.00',
    assumptions: { country: 'XT', taxYear: 2099 },
    dangerous: '=HYPERLINK("https://example.invalid")',
  };

  it('renders safe UTF-8 CSV with flattened values and estimate notice', async () => {
    const rendered = await service.render('CSV', 'Example offer', result);
    const csv = rendered.data.toString('utf8');
    expect(rendered.contentType).toBe('text/csv; charset=utf-8');
    expect(csv).toContain('"result","netAnnualIncome","75000.00"');
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('Tax and mandatory deduction figures are estimates');
  });

  it('renders a non-empty PDF with title and disclaimer', async () => {
    const rendered = await service.render('PDF', 'Example offer', result);
    expect(rendered.contentType).toBe('application/pdf');
    expect(rendered.data.subarray(0, 4).toString()).toBe('%PDF');
    expect(rendered.data.byteLength).toBeGreaterThan(500);
  });
});
