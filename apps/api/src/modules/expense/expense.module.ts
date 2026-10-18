import { Module } from '@nestjs/common';
import { ExpenseController } from './controllers/expense.controller';
import { LoanController } from './controllers/loan.controller';
import { VendorTaxController } from './controllers/vendor-tax.controller';
import { ExpenseService } from './services/expense.service';
import { LoanService } from './services/loan.service';
import { VendorTaxService } from './services/vendor-tax.service';
import { FileUploadService } from './services/file-upload.service';

@Module({
  controllers: [ExpenseController, LoanController, VendorTaxController],
  providers: [ExpenseService, LoanService, VendorTaxService, FileUploadService],
  exports: [ExpenseService, LoanService, VendorTaxService, FileUploadService],
})
export class ExpenseModule {}
