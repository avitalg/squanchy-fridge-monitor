import { Router } from 'express';
import type { UploadFileInput } from '../../../shared/types.ts';
import type { Db } from '../../db.ts';
import { HttpError, onlyAllow } from '../../http.ts';
import { processUploads } from './uploads.service.ts';

function isUploadFile(file: unknown): file is UploadFileInput {
  const candidate = file as UploadFileInput;
  return (
    typeof candidate?.name === 'string' &&
    typeof candidate?.content === 'string' &&
    (candidate.loggerId === undefined || typeof candidate.loggerId === 'string')
  );
}

function parseFiles(body: unknown): UploadFileInput[] {
  const files = (body as { files?: unknown } | undefined)?.files;
  if (!Array.isArray(files) || files.length === 0 || !files.every(isUploadFile)) {
    throw new HttpError(400, 'Send { files: [{ name, content, loggerId? }] }');
  }
  return files;
}

export function uploadsRouter(db: Db): Router {
  const router = Router();

  // ?dryRun=true previews the files without saving them.
  router
    .route('/uploads')
    .post((request, response) => {
      const save = request.query.dryRun !== 'true';
      response.json(processUploads(db, parseFiles(request.body), save));
    })
    .all(onlyAllow('POST'));

  return router;
}
