import { MODULE_METADATA } from '@nestjs/common/constants';

import { CurrencyModule } from './modules/currency/currency.module';
import { WorkerAppModule } from './worker-app.module';

describe('WorkerAppModule', () => {
  it('imports the currency module in the processor injection scope', () => {
    const imports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, WorkerAppModule) as unknown[];

    expect(imports).toContain(CurrencyModule);
  });
});
