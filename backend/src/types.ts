// Shared contract for the whole team (frontend + backend).
// Always import with `import type { ... }`.

export type SizeCode = string; // '064', '077', '309'

export interface Planning {
  planningNo: string; // '202600001'
  contract: string; // 'MG8463351-01'
  itemNo: string; // 'W54087'
  deliveryNo: string; // 'D001'
  pcsPlanned: number; // PCS Planned per carton
  cartonTypeName: string; // 'Standard', 'Mini', etc.
  boxesPlan: number; // 'Boxes Plan' tile
  plannedTime: string; // ISO date-time
  cartonsTotal: number; // 'No. of Ctns'
  cartonsScanned: number; // 'No. of Ctns [Scanned]'
}

export interface CartonType {
  code: string; // 'BDCM1' or 'OTHER'
  label: string; // 'BDCM1 (60X30X40)'
  length: number;
  width: number;
  height: number; // 0 for OTHER (user types them)
}

export interface OuterCarton {
  barcode: string;
  size: SizeCode; // cyan 'Size' tile
  id: string; // cyan 'ID' tile
  boxSerialNo: number;
}

export interface PriceTag {
  barcode: string;
  item: string;
  size: SizeCode;
  id: string;
}

export type ScanSeverity = 'simple' | 'critical';
export type ScanErrorCode =
  | 'ALREADY_SCANNED_CARTON'
  | 'CONTRACT_MISMATCH' // outer carton errors
  | 'DUPLICATE_TAG'
  | 'WRONG_BARCODE'
  | 'OVER_SCANNED' // simple price tag errors
  | 'SIZE_MISMATCH'
  | 'ITEM_MISMATCH'; // critical: supervisor needed

export interface ScanError {
  code: ScanErrorCode;
  severity: ScanSeverity;
  message: string;
}
export interface OuterScanResult {
  ok: boolean;
  carton?: OuterCarton;
  error?: ScanError;
}
export interface TagScanResult {
  ok: boolean;
  tag?: PriceTag;
  error?: ScanError;
}

export interface Supervisor {
  id: string;
  name: string;
}

export interface ScannedCarton {
  // rows of the 'Scanned Cartons' table
  cartonNo: string;
  optionSize: SizeCode;
  cartonType: string;
  length: number;
  width: number;
  height: number;
  packQty: number;
  packTime: string;
}

export interface SaveCartonInput {
  requestId: string; // same value when a save is retried, so the backend never saves the carton twice
  planningNo: string;
  outerBarcode: string;
  cartonType: string;
  length: number;
  width: number;
  height: number;
  pcsPlanned: number;
  tags: PriceTag[];
}

export interface CartonLabel {
  cartonNo: string;
  barcode: string;
  contract: string;
  itemNo: string;
  size: SizeCode;
  id: string;
  packQty: number;
  packTime: string;
  boxSerialNo: number;
}

export interface Report {
  planningNo: string;
  planned: number;
  scanned: number;
  cartonsSaved: number;
  errors: number;
}
