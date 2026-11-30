// Sample data (same as the frontend mock) used by the local server, the tests and `npm run seed`.
import type { CartonType, Planning } from './types';

export const SEED_PLANNINGS: Planning[] = [
  { planningNo: '202600001', contract: 'MG8483351-01', itemNo: 'W54087', deliveryNo: 'D001',
    pcsPlanned: 20, cartonTypeName: 'Standard', boxesPlan: 20,
    plannedTime: '2026-01-27T10:54:00', cartonsTotal: 20, cartonsScanned: 0 },
  { planningNo: '202600002', contract: 'MG8483352-01', itemNo: 'W54090', deliveryNo: 'D002',
    pcsPlanned: 12, cartonTypeName: 'Standard', boxesPlan: 12,
    plannedTime: '2026-01-28T09:00:00', cartonsTotal: 12, cartonsScanned: 0 },
];

export const SEED_CARTON_TYPES: CartonType[] = [
  { code: 'BDCM1', label: 'BDCM1 (60X30X40)', length: 60, width: 30, height: 40 },
  { code: 'BDCM2', label: 'BDCM2 (40X30X40)', length: 40, width: 30, height: 40 },
  { code: 'OTHER', label: 'Other', length: 0, width: 0, height: 0 },
];

export const SEED_SUPERVISORS = [
  { id: 'S1', name: 'Kamal' },
  { id: 'S2', name: 'Nimal' },
];
