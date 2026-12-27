// Money is represented as integer INR paise, never floating-point rupees.
export const MAX_TRAVELERS = 1000;
export const MAX_AMOUNT_PAISE = 100_000_000; // ₹10,00,000 per input.

export type BudgetInput = {
  travelers: string;
  shared: string;
  perPerson: string;
  cap: string;
};

export type BudgetField = keyof BudgetInput;
export type BudgetSplit = {
  lowerPaise: number;
  lowerCount: number;
  upperPaise: number;
  upperCount: number;
};
export type BudgetScenario = {
  travelers: number;
  totalPaise: number;
  split: BudgetSplit;
  affordable: boolean | null;
};
export type BudgetResult =
  | { status: 'incomplete' | 'invalid'; field: BudgetField }
  | ({ status: 'ready'; capPaise: number | null; minimumTravelers: number | null; dropout: BudgetScenario | null } & BudgetScenario);

// Accept only plain decimal amounts with at most two fractional digits.
// In particular, an empty field is not the same as an actual zero-cost quote.
export function parseRupees(value: string): number | null {
  const trimmed = value.trim();
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(trimmed)) return null;
  const [whole, fraction = ''] = trimmed.split('.');
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(paise) && paise <= MAX_AMOUNT_PAISE ? paise : null;
}

export function parseTravelers(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isSafeInteger(n) && n >= 1 && n <= MAX_TRAVELERS ? n : null;
}

function scenario(travelers: number, shared: number, perPerson: number, cap: number | null): BudgetScenario {
  const totalPaise = shared + travelers * perPerson;
  const lowerPaise = Math.floor(totalPaise / travelers);
  const upperCount = totalPaise % travelers;
  const upperPaise = lowerPaise + (upperCount ? 1 : 0);
  return {
    travelers,
    totalPaise,
    split: { lowerPaise, lowerCount: travelers - upperCount, upperPaise, upperCount },
    affordable: cap === null ? null : upperPaise <= cap,
  };
}

// For a fixed shared quote S and individual charge P, every person can pay
// at most B exactly when S <= n*(B-P). Return the mathematical minimum,
// even if it exceeds the supported input headcount (UI can explain that).
function minimumGroup(shared: number, perPerson: number, cap: number | null): number | null {
  if (cap === null || cap < perPerson) return null;
  if (shared === 0) return 1;
  if (cap === perPerson) return null;
  return Math.ceil(shared / (cap - perPerson));
}

export function evaluateBudget(input: BudgetInput): BudgetResult {
  const travelers = parseTravelers(input.travelers);
  const shared = parseRupees(input.shared);
  const perPerson = parseRupees(input.perPerson);
  const capPaise = parseRupees(input.cap);
  const checks: [BudgetField, number | null][] = [
    ['travelers', travelers], ['shared', shared], ['perPerson', perPerson],
  ];
  if (input.cap.trim()) checks.push(['cap', capPaise]);
  for (const [field, value] of checks) {
    if (value === null) return { status: input[field].trim() ? 'invalid' : 'incomplete', field };
  }
  // Recheck the required fields explicitly for TypeScript narrowing.
  if (travelers === null || shared === null || perPerson === null) {
    return { status: 'incomplete', field: 'travelers' };
  }
  return {
    status: 'ready',
    ...scenario(travelers, shared, perPerson, capPaise),
    capPaise,
    minimumTravelers: minimumGroup(shared, perPerson, capPaise),
    dropout: travelers > 1 ? scenario(travelers - 1, shared, perPerson, capPaise) : null,
  };
}

// Compare equal-headcount scenarios only; an incomplete quote cannot win.
// This compares price, not subjective quality or whether the provider accepts
// a changed group size. Dropout is explicitly a fixed-quote what-if scenario.
export function compareBudgets(a: BudgetResult, b: BudgetResult): 'a' | 'b' | 'tie' | 'unavailable' {
  if (a.status !== 'ready' || b.status !== 'ready' || a.travelers !== b.travelers) return 'unavailable';
  return a.totalPaise < b.totalPaise ? 'a' : a.totalPaise > b.totalPaise ? 'b' : 'tie';
}
