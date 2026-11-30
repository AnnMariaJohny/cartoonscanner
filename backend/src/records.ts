// Internal shapes (what is stored). The public API shapes are in types.ts (copied from the frontend).
import type { ScanErrorCode, ScanSeverity } from './types';

export interface OuterRecord {
  barcode: string;
  contract?: string;
  size?: string;
  id?: string;
  savedCartonNo?: string; // set (atomically) when a carton is saved with this outer barcode
}

export interface PriceTagRecord {
  barcode: string;
  item: string;
  size: string;
  id: string;
}

export interface CartonRecord {
  cartonNo: string;
  requestId: string;
  planningNo: string;
  outerBarcode: string;
  size: string;
  id: string;
  boxSerialNo: number;
  cartonType: string;
  length: number;
  width: number;
  height: number;
  packQty: number;
  packTime: string;
  operator: string;
}

export interface SupervisorRecord {
  id: string;
  name: string;
  passwordHash: string;
  failedAttempts: number;
  lockedUntil: number; // epoch ms, 0 = not locked
}

export interface CommitInput {
  carton: Omit<CartonRecord, 'cartonNo' | 'boxSerialNo'>; // the store assigns these two
  tags: PriceTagRecord[];
}

export type CommitResult =
  | { kind: 'saved' | 'repeat'; carton: CartonRecord }
  | { kind: 'conflict'; message: string };

export interface ScanErrorEntry {
  code: ScanErrorCode;
  severity: ScanSeverity;
  barcode: string;
  operator: string;
}

export interface ApprovalEntry {
  barcode: string;
  code: string;
  supervisorId: string;
  operator: string;
}
