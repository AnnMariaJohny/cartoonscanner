export interface TableNames {
  plannings: string;
  cartons: string;
  cartonTags: string;
  outerCartons: string;
  priceTags: string;
  saveRequests: string;
  cartonTypes: string;
  supervisors: string;
  scanErrors: string;
  counters: string;
}

export function tablesFromEnv(env: NodeJS.ProcessEnv = process.env): TableNames {
  const need = (k: string) => {
    const v = env[k];
    if (!v) throw new Error(`Missing environment variable ${k}`);
    return v;
  };
  return {
    plannings: need('PLANNINGS_TABLE'),
    cartons: need('CARTONS_TABLE'),
    cartonTags: need('CARTON_TAGS_TABLE'),
    outerCartons: need('OUTER_CARTONS_TABLE'),
    priceTags: need('PRICE_TAGS_TABLE'),
    saveRequests: need('SAVE_REQUESTS_TABLE'),
    cartonTypes: need('CARTON_TYPES_TABLE'),
    supervisors: need('SUPERVISORS_TABLE'),
    scanErrors: need('SCAN_ERRORS_TABLE'),
    counters: need('COUNTERS_TABLE'),
  };
}
