import { Router } from 'express';
import type { UploadFileInput } from '../../../shared/types.ts';
import type { Db } from '../../db.ts';
import { HttpError } from '../../http.ts';
import { processUploads } from './uploads.service.ts';

function parseFiles(body: unknown): UploadFileInput[] {
  const files = (body as { files?: unknown } | undefined)?.files;
  const isValid =
    Array.isArray(files) &&
    files.length > 0 &&
    files.every(
      (file) =>
        typeof file?.name === 'string' &&
        typeof file?.content === 'string' &&
        (file.loggerId === undefined || typeof file.loggerId === 'string'),
    );
  if (!isValid) {
    throw new HttpError(400, 'Send { files: [{ name, content, loggerId? }] }');
  }
  return files;
}

export function uploadsRouter(db: Db): Router {
  const router = Router();

  // ?dryRun=true parses and previews without saving.
  router.post('/uploads', (request, response) => {
    const save = request.query.dryRun !== 'true';
    response.json(processUploads(db, parseFiles(request.body), save));
  });

  return router;
}
