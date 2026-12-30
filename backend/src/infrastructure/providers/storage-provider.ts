export interface UploadReceiptInput {
  readonly roomId: string;
  readonly fileName: string;
  readonly contentType: string;
  readonly data: Uint8Array;
}

export interface StoredFileRef {
  readonly key: string;
  readonly url: string;
}

export interface StorageProvider {
  uploadReceipt(input: UploadReceiptInput): Promise<StoredFileRef>;
  deleteFile(key: string): Promise<void>;
}
