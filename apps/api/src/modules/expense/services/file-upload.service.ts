import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class FileUploadService {
  private readonly uploadRoot = path.resolve(__dirname, '../../../public/uploads/claims');

  constructor() {
    if (!fs.existsSync(this.uploadRoot)) {
      fs.mkdirSync(this.uploadRoot, { recursive: true });
    }
  }

  async upload(file: Express.Multer.File): Promise<string> {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeName = Buffer.from(path.basename(file.originalname || 'filename'), 'binary').toString('hex');
    const fileName = `${Date.now()}-${safeName}${ext}`;
    const dest = path.join(this.uploadRoot, fileName);
    fs.writeFileSync(dest, file.buffer);
    return `/uploads/claims/${fileName}`;
  }
}
