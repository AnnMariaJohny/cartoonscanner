// The ONLY file pages import data from. When the real backend is ready,
// set VITE_USE_MOCKS=false and VITE_API_URL in .env; nothing else changes.
import * as mock from './mock';
import { isDemo } from '../utils/demo';
import type {
  Planning,
  CartonType,
  OuterCarton,
  PriceTag,
  OuterScanResult,
  TagScanResult,
  Supervisor,
  ScannedCarton,
  SaveCartonInput,
  CartonLabel,
  Report,
} from '../types';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS !== 'false';
// Demo mode (judges) always uses the fake backend, even when the real one is switched on.
const m = () => USE_MOCKS || isDemo();
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

async function http<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('token');
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection.');
  }
  if (res.status === 401) {
    localStorage.removeItem('token');
    throw new Error('Session expired. Please log in again.');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? 'Request failed (' + res.status + ')');
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });
const seg = encodeURIComponent;

// Sign in with Amazon Cognito (the deployed setup). Set VITE_COGNITO_REGION and VITE_USER_POOL_CLIENT_ID.
// Without them the app calls POST /auth/login instead (only the local dev server has that).
const COGNITO_REGION = import.meta.env.VITE_COGNITO_REGION as string | undefined;
const COGNITO_CLIENT_ID = import.meta.env.VITE_USER_POOL_CLIENT_ID as string | undefined;

async function cognitoLogin(username: string, password: string): Promise<{ token: string; name: string }> {
  let res: Response;
  try {
    res = await fetch('https://cognito-idp.' + COGNITO_REGION + '.amazonaws.com/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-amz-json-1.1',
        'X-Amz-Target': 'AWSCognitoIdentityProviderService.InitiateAuth',
      },
      body: JSON.stringify({
        AuthFlow: 'USER_PASSWORD_AUTH',
        ClientId: COGNITO_CLIENT_ID,
        AuthParameters: { USERNAME: username, PASSWORD: password },
      }),
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (String(data?.__type ?? '').includes('NotAuthorized') || String(data?.__type ?? '').includes('UserNotFound')) {
      throw new Error('Wrong username or password');
    }
    throw new Error(data?.message ?? 'Login failed (' + res.status + ')');
  }
  if (data?.ChallengeName || !data?.AuthenticationResult?.IdToken) {
    throw new Error('This account needs its password set by an administrator.');
  }
  return { token: data.AuthenticationResult.IdToken as string, name: username };
}

export const api = {
  login: (u: string, p: string) =>
    m()
      ? mock.login(u, p)
      : COGNITO_CLIENT_ID && COGNITO_REGION
        ? cognitoLogin(u, p)
        : http<{ token: string; name: string }>('/auth/login', post({ username: u, password: p })),

  listPlannings: () => (m() ? mock.listPlannings() : http<Planning[]>('/plannings')),

  getPlanning: (no: string) => (m() ? mock.getPlanning(no) : http<Planning>('/plannings/' + seg(no))),

  listCartonTypes: () => (m() ? mock.listCartonTypes() : http<CartonType[]>('/carton-types')),

  listSupervisors: () => (m() ? mock.listSupervisors() : http<Supervisor[]>('/supervisors')),

  scanOuterCarton: (barcode: string, planningNo: string) =>
    m() ? mock.scanOuterCarton(barcode, planningNo)
      : http<OuterScanResult>('/scan/outer-carton', post({ barcode, planningNo })),

  scanPriceTag: (barcode: string, carton: OuterCarton, existing: PriceTag[], pcsPlanned: number, planningNo?: string) =>
    m() ? mock.scanPriceTag(barcode, carton, existing, pcsPlanned)
      : http<TagScanResult>('/scan/price-tag', post({ barcode, carton, existing, pcsPlanned, planningNo })),

  // `audit` (optional) lets the backend record which supervisor approved which wrong tag.
  verifySupervisor: (supervisorId: string, password: string, audit?: { barcode: string; planningNo: string; code: string }) =>
    m() ? mock.verifySupervisor(supervisorId, password)
      : http<{ ok: boolean; locked?: boolean; message?: string }>('/supervisors/verify', post({ supervisorId, password, ...audit })),

  saveCarton: (i: SaveCartonInput) =>
    m() ? mock.saveCarton(i) : http<ScannedCarton>('/plannings/' + seg(i.planningNo) + '/cartons', post(i)),

  listScannedCartons: (no: string) =>
    m() ? mock.listScannedCartons(no) : http<ScannedCarton[]>('/plannings/' + seg(no) + '/cartons'),

  getLabel: (cartonNo: string) =>
    m() ? mock.getLabel(cartonNo) : http<CartonLabel>('/cartons/' + seg(cartonNo) + '/label'),

  getReport: (no: string) =>
    m() ? mock.getReport(no) : http<Report>('/plannings/' + seg(no) + '/report'),
};

/** true when the fake backend is in use (mock mode or demo mode). */
export const usingMocks = m;
