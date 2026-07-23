import type { MetadataMap } from '../core/model';

export type AdapterWarningCode =
  | 'HTTP_ERROR'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE'
  | 'UNSUPPORTED_REPOSITORY';

export interface AdapterWarning {
  adapter: 'npm' | 'github';
  packageId: string;
  packageName: string;
  code: AdapterWarningCode;
  message: string;
}

export interface MetadataAdapterResult {
  metadata: MetadataMap;
  warnings: AdapterWarning[];
}
