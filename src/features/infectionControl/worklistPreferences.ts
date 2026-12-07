import { getStorageItem, setStorageItem } from "utils/storage";

// the worklist columns each user may show or hide, in the table's order (the
// open button is always there)
export const WORKLIST_COLUMNS = [
  "patient",
  "admission",
  "department",
  "status",
  "globalScore",
  "pendings",
  "nextReview",
  "validity",
] as const;

export type WorklistColumn = (typeof WORKLIST_COLUMNS)[number];

// how the backend orders the worklist, before its limit cuts it:
// "status" the open ones longest in their status first, then the closed ones
// latest closed first; "globalScore" the highest global score first
export const WORKLIST_ORDERS = ["status", "globalScore"] as const;

export type WorklistOrder = (typeof WORKLIST_ORDERS)[number];

export const DEFAULT_ORDER: WorklistOrder = "status";

// kept in this browser: the columns hidden (not the ones shown, so a column
// added later shows up) and the order
const HIDDEN_COLUMNS_KEY = "infectionControl.worklist.hiddenColumns";
const ORDER_KEY = "infectionControl.worklist.order";

/** Whether a value is one of the worklist orders */
export const isWorklistOrder = (value: unknown): value is WorklistOrder =>
  WORKLIST_ORDERS.includes(value as WorklistOrder);

/** The columns hidden in this browser; anything not a column is dropped, and
 * never all of them */
export function loadHiddenColumns(): WorklistColumn[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(getStorageItem(HIDDEN_COLUMNS_KEY) ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const hidden = WORKLIST_COLUMNS.filter((column) => parsed.includes(column));
  return hidden.length < WORKLIST_COLUMNS.length ? hidden : [];
}

/** Keeps the columns hidden in this browser */
export function saveHiddenColumns(hidden: WorklistColumn[]) {
  setStorageItem(HIDDEN_COLUMNS_KEY, JSON.stringify(hidden));
}

/** The worklist order chosen in this browser, the default without one */
export function loadOrder(): WorklistOrder {
  const order = getStorageItem(ORDER_KEY);
  return isWorklistOrder(order) ? order : DEFAULT_ORDER;
}

/** Keeps the worklist order in this browser */
export function saveOrder(order: WorklistOrder) {
  setStorageItem(ORDER_KEY, order);
}
