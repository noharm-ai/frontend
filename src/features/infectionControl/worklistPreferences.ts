import { getStorageItem, setStorageItem } from "utils/storage";

// the worklist columns each user may show or hide, in the table's order (the
// open button is always there)
export const WORKLIST_COLUMNS = [
  "patient",
  "admission",
  "department",
  "status",
  "globalScore",
  "awareScore",
  "pendings",
  "nextReview",
  "validity",
] as const;

export type WorklistColumn = (typeof WORKLIST_COLUMNS)[number];

// how the backend orders the worklist, before its limit cuts it:
// "status" the open ones longest in their status first, then the closed ones
// latest closed first; "globalScore" the highest global score first;
// "awareScore" the highest AWaRe score first (the open ones always first)
export const WORKLIST_ORDERS = ["status", "globalScore", "awareScore"] as const;

export type WorklistOrder = (typeof WORKLIST_ORDERS)[number];

// the orders by a score, each with its column on the worklist
export const SCORE_ORDERS = ["globalScore", "awareScore"] as const;

export type ScoreOrder = (typeof SCORE_ORDERS)[number];

/** Whether a value is an order by a score (the key of its column) */
export const isScoreOrder = (value: unknown): value is ScoreOrder =>
  SCORE_ORDERS.includes(value as ScoreOrder);

// "desc" the order as above, the patients to look at first on top; "asc"
// reverses its key: the lowest score first (none still last), or the
// open ones shortest in their status first (the open ones always before the
// closed ones)
export const WORKLIST_DIRECTIONS = ["desc", "asc"] as const;

export type WorklistDirection = (typeof WORKLIST_DIRECTIONS)[number];

// the worklist order as the backend takes it
export interface IWorklistSort {
  orderBy: WorklistOrder;
  orderDirection: WorklistDirection;
}

export const DEFAULT_SORT: IWorklistSort = {
  orderBy: "status",
  orderDirection: "desc",
};

// kept in this browser: the columns hidden (not the ones shown, so a column
// added later shows up) and the order
const HIDDEN_COLUMNS_KEY = "infectionControl.worklist.hiddenColumns";
const ORDER_KEY = "infectionControl.worklist.order";
const DIRECTION_KEY = "infectionControl.worklist.orderDirection";

/** Whether a value is one of the worklist orders */
const isWorklistOrder = (value: unknown): value is WorklistOrder =>
  WORKLIST_ORDERS.includes(value as WorklistOrder);

/** Whether a value is one of the worklist order directions */
const isWorklistDirection = (value: unknown): value is WorklistDirection =>
  WORKLIST_DIRECTIONS.includes(value as WorklistDirection);

/** The worklist order of its two values, the default for one that is not
 * valid */
export const toWorklistSort = (
  orderBy: unknown,
  orderDirection: unknown,
): IWorklistSort => ({
  orderBy: isWorklistOrder(orderBy) ? orderBy : DEFAULT_SORT.orderBy,
  orderDirection: isWorklistDirection(orderDirection)
    ? orderDirection
    : DEFAULT_SORT.orderDirection,
});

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
export function loadSort(): IWorklistSort {
  return toWorklistSort(
    getStorageItem(ORDER_KEY),
    getStorageItem(DIRECTION_KEY),
  );
}

/** Keeps the worklist order in this browser */
export function saveSort(sort: IWorklistSort) {
  setStorageItem(ORDER_KEY, sort.orderBy);
  setStorageItem(DIRECTION_KEY, sort.orderDirection);
}
