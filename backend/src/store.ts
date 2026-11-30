// The only thing the business rules know about storage. Two implementations:
// DynamoStore (AWS) and MemoryStore (local dev server and fast tests).
import type { CartonType, Planning, Supervisor } from './types';
import type {
  ApprovalEntry, CartonRecord, CommitInput, CommitResult, OuterRecord,
  PriceTagRecord, ScanErrorEntry, SupervisorRecord,
} from './records';

export interface Store {
  listPlannings(): Promise<Planning[]>;
  getPlanning(planningNo: string): Promise<Planning | null>;
  findPlanningsByContract(contract: string): Promise<Planning[]>;
  listCartonTypes(): Promise<CartonType[]>;
  listSupervisors(): Promise<Supervisor[]>;
  getSupervisor(id: string): Promise<SupervisorRecord | null>;
  setSupervisorState(id: string, failedAttempts: number, lockedUntil: number): Promise<void>;
  getOuter(barcode: string): Promise<OuterRecord | null>;
  getCartonByOuter(barcode: string): Promise<CartonRecord | null>;
  getCarton(cartonNo: string): Promise<CartonRecord | null>;
  listCartons(planningNo: string): Promise<CartonRecord[]>; // oldest first
  getPriceTag(barcode: string): Promise<PriceTagRecord | null>;
  getTagOwner(barcode: string): Promise<string | null>; // cartonNo of a SAVED carton holding this tag
  getSaveRequest(requestId: string): Promise<CartonRecord | null>;
  logScanError(planningNo: string, e: ScanErrorEntry): Promise<void>;
  logApproval(planningNo: string, a: ApprovalEntry): Promise<void>;
  countErrors(planningNo: string): Promise<number>;
  /** Atomic: carton + tags + outer marker + planning counter. All or nothing. */
  commitCarton(input: CommitInput): Promise<CommitResult>;
}
