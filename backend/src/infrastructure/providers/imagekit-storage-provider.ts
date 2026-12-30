import { backendEnv } from '../../config/env.js';
import { AppError } from '../../shared/types/errors.js';
import type {
  StorageProvider,
  StoredFileRef,
  UploadReceiptInput,
} from './storage-provider.js';

/**
 * ImageKit adapter implementing StorageProvider without coupling domain logic to ImageKit.
 */
export class ImageKitStorageProvider implements StorageProvider {
  public async uploadReceipt(input: UploadReceiptInput): Promise<StoredFileRef> {
    const { privateKey, urlEndpoint } = backendEnv.imagekit;
    if (!privateKey || !urlEndpoint) {
      throw new AppError({
        code: 'EXTERNAL_PROVIDER_ERROR',
        message: 'ImageKit is not configured on this server.',
        httpStatus: 503,
      });
    }

    const formData = new FormData();
    const base64File = Buffer.from(input.data).toString('base64');
    formData.append('file', `data:${input.contentType};base64,${base64File}`);
    formData.append('fileName', input.fileName);
    formData.append('folder', `/cohab/rooms/${input.roomId}/receipts`);

    const basicAuth = Buffer.from(`${privateKey}:`).toString('base64');
    const response = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
      },
      body: formData,
    });

    if (!response.ok) {
      throw new AppError({
        code: 'EXTERNAL_PROVIDER_ERROR',
        message: 'Receipt upload to ImageKit failed.',
        httpStatus: 502,
      });
    }

    const payload = (await response.json()) as { fileId: string; url: string };
    return {
      key: payload.fileId,
      url: payload.url,
    };
  }

  public async deleteFile(key: string): Promise<void> {
    const { privateKey } = backendEnv.imagekit;
    if (!privateKey) {
      return;
    }
    const basicAuth = Buffer.from(`${privateKey}:`).toString('base64');
    await fetch(`https://api.imagekit.io/v1/files/${encodeURIComponent(key)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Basic ${basicAuth}`,
      },
    });
  }
}
