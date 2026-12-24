// A photo is kept by the browser, a failure is not: Drive away for one moment must not hide the photo for 10 minutes.
import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PhotosService } from './photos.service.js';
import { ReadingService } from './reading.service.js';
import { ReviewController } from './review.controller.js';
import { ReviewService } from './review.service.js';

it('GET /ledger/photos/:id', async () => {
  const image = vi.fn().mockRejectedValueOnce(new ConflictException('Không kết nối được với Google Drive.')).mockResolvedValue({ data: Buffer.from('x'), type: 'image/png' });
  const mod = await Test.createTestingModule({
    controllers: [ReviewController],
    providers: [{ provide: ReviewService, useValue: { image } }, { provide: ReadingService, useValue: {} }, { provide: PhotosService, useValue: {} }],
  }).compile();
  const app = mod.createNestApplication();
  await app.init();
  try {
    const failed = await request(app.getHttpServer()).get('/ledger/photos/6');
    expect([failed.status, failed.headers['cache-control']]).toEqual([409, undefined]);
    const ok = await request(app.getHttpServer()).get('/ledger/photos/6');
    expect([ok.status, ok.headers['cache-control'], ok.headers['content-type'], ok.headers['x-content-type-options']]).toEqual([200, 'private, max-age=600', 'image/png', 'nosniff']);
  } finally {
    await app.close();
  }
});
