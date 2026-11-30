import type { CartonType, Planning, Supervisor } from './types';
import type {
  ApprovalEntry, CartonRecord, CommitInput, CommitResult, OuterRecord,
  PriceTagRecord, ScanErrorEntry, SupervisorRecord,
} from './records';
import type { Store } from './store';

export class MemoryStore implements Store {
  plannings = new Map<string, Planning>();
  cartonTypes: CartonType[] = [];
  supervisors = new Map<string, SupervisorRecord>();
  outers = new Map<string, OuterRecord>();
  priceTags = new Map<string, PriceTagRecord>();
  cartons = new Map<string, CartonRecord>();
  tagOwner = new Map<string, string>();
  saveRequests = new Map<string, string>();
  errors: (ScanErrorEntry & { planningNo: string })[] = [];
  approvals: (ApprovalEntry & { planningNo: string })[] = [];
  private counter = 0;

  async listPlannings() { return [...this.plannings.values()].map((p) => ({ ...p })); }
  async getPlanning(no: string) { const p = this.plannings.get(no); return p ? { ...p } : null; }
  async findPlanningsByContract(c: string) { return (await this.listPlannings()).filter((p) => p.contract === c); }
  async listCartonTypes() { return [...this.cartonTypes]; }
  async listSupervisors(): Promise<Supervisor[]> { return [...this.supervisors.values()].map(({ id, name }) => ({ id, name })); }
  async getSupervisor(id: string) { const s = this.supervisors.get(id); return s ? { ...s } : null; }
  async setSupervisorState(id: string, failedAttempts: number, lockedUntil: number) {
    const s = this.supervisors.get(id);
    if (s) { s.failedAttempts = failedAttempts; s.lockedUntil = lockedUntil; }
  }
  async getOuter(barcode: string) { const o = this.outers.get(barcode); return o ? { ...o } : null; }
  async getCartonByOuter(barcode: string) {
    const no = this.outers.get(barcode)?.savedCartonNo;
    return no ? this.cartons.get(no) ?? null : null;
  }
  async getCarton(no: string) { return this.cartons.get(no) ?? null; }
  async listCartons(planningNo: string) {
    return [...this.cartons.values()].filter((c) => c.planningNo === planningNo).sort((a, b) => a.boxSerialNo - b.boxSerialNo);
  }
  async getPriceTag(barcode: string) { return this.priceTags.get(barcode) ?? null; }
  async getTagOwner(barcode: string) { return this.tagOwner.get(barcode) ?? null; }
  async getSaveRequest(requestId: string) {
    const no = this.saveRequests.get(requestId);
    return no ? this.cartons.get(no) ?? null : null;
  }
  async logScanError(planningNo: string, e: ScanErrorEntry) { this.errors.push({ planningNo, ...e }); }
  async logApproval(planningNo: string, a: ApprovalEntry) { this.approvals.push({ planningNo, ...a }); }
  async countErrors(planningNo: string) { return this.errors.filter((e) => e.planningNo === planningNo).length; }

  // No await inside, so it is atomic in this single-threaded process.
  async commitCarton({ carton, tags }: CommitInput): Promise<CommitResult> {
    const repeat = this.saveRequests.get(carton.requestId);
    if (repeat) return { kind: 'repeat', carton: this.cartons.get(repeat)! };
    if (this.outers.get(carton.outerBarcode)?.savedCartonNo) return { kind: 'conflict', message: 'This outer carton is already saved' };
    const taken = tags.find((t) => this.tagOwner.has(t.barcode));
    if (taken) return { kind: 'conflict', message: `Price tag ${taken.barcode} is already in another saved carton` };
    const planning = this.plannings.get(carton.planningNo);
    if (!planning) return { kind: 'conflict', message: 'Planning not found' };

    this.counter += 1;
    const record: CartonRecord = { ...carton, cartonNo: 'CTN-' + (10000 + this.counter), boxSerialNo: planning.cartonsScanned + 1 };
    this.cartons.set(record.cartonNo, record);
    this.saveRequests.set(carton.requestId, record.cartonNo);
    this.outers.set(carton.outerBarcode, { ...(this.outers.get(carton.outerBarcode) ?? { barcode: carton.outerBarcode }), savedCartonNo: record.cartonNo });
    for (const t of tags) this.tagOwner.set(t.barcode, record.cartonNo);
    planning.cartonsScanned += 1;
    return { kind: 'saved', carton: record };
  }
}
