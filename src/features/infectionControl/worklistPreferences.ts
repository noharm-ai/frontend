import { getStorageItem, setStorageItem } from "utils/storage";

// the worklist columns each user may show or hide, in the table's order (the
// open button is always there)
// (the patient carries the admission, department and bed; the deadlines the
// next review and the earliest validity)
export const WORKLIST_COLUMNS = [
  "globalScore",
  "awareScore",
  "patient",
  "status",
  "pendings",
  "deadlines",
] as const;

export type WorklistColumn = (typeof WORKLIST_COLUMNS)[number];

// the keys the backend orders the worklist by, before its limit cuts it:
// "status" the open ones longest in their status first, then the closed ones
// latest closed first; "globalScore" the highest global score first;
// "awareScore" the highest AWaRe score first (the open ones always first)
export const WORKLIST_ORDERS = ["awareScore", "globalScore", "status"] as const;

export type WorklistOrder = (typeof WORKLIST_ORDERS)[number];

// "desc" a key as above, the patients to look at first on top; "asc"
// reverses it: the lowest score first (none still last), or the open ones
// shortest in their status first (the open ones always before the closed
// ones)
export const WORKLIST_DIRECTIONS = ["desc", "asc"] as const;

export type WorklistDirection = (typeof WORKLIST_DIRECTIONS)[number];

// one key of the worklist order, as the backend takes it
export interface IWorklistOrderKey {
  by: WorklistOrder;
  direction: WorklistDirection;
}

// the worklist order: by its first key, then the next breaks its ties, and
// so on (at most one of each key, never none)
export type IWorklistSort = IWorklistOrderKey[];

// the heaviest antimicrobials first, then the longest in their status (the
// backend's DEFAULT_WORKLIST_ORDER)
export const DEFAULT_SORT: IWorklistSort = [
  { by: "awareScore", direction: "desc" },
  { by: "status", direction: "desc" },
];

/** Whether a value is one of the worklist order keys */
const isWorklistOrder = (value: unknown): value is WorklistOrder =>
  WORKLIST_ORDERS.includes(value as WorklistOrder);

/** Whether a value is one of the worklist order directions */
const isWorklistDirection = (value: unknown): value is WorklistDirection =>
  WORKLIST_DIRECTIONS.includes(value as WorklistDirection);

/** The worklist order of a list of keys: the keys not valid and the repeated
 * ones dropped, a bad direction read as "desc"; the default when none is
 * left */
export const toWorklistSort = (value: unknown): IWorklistSort => {
  if (!Array.isArray(value)) return DEFAULT_SORT;

  const sort: IWorklistSort = [];
  value.forEach((item) => {
    const by = item?.by;
    if (!isWorklistOrder(by) || sort.some((key) => key.by === by)) return;
    sort.push({
      by,
      direction: isWorklistDirection(item?.direction) ? item.direction : "desc",
    });
  });
  return sort.length ? sort : DEFAULT_SORT;
};

/** Whether two worklist orders are the same */
export const isSameSort = (a: IWorklistSort, b: IWorklistSort) =>
  a.length === b.length &&
  a.every(
    (key, index) =>
      key.by === b[index].by && key.direction === b[index].direction,
  );

/** The worklist order as a query string value: "awareScore.desc,status.desc" */
export const sortToParam = (sort: IWorklistSort) =>
  sort.map((key) => `${key.by}.${key.direction}`).join(",");

/** The worklist order of a sortToParam value, the default without one */
export const sortFromParam = (param: string | null): IWorklistSort =>
  toWorklistSort(
    (param ?? "")
      .split(",")
      .filter(Boolean)
      .map((item) => {
        const [by, direction] = item.split(".");
        return { by, direction };
      }),
  );

// kept in this browser: the columns hidden (not the ones shown, so a column
// added later shows up) and the order (a key of its own: the single order
// kept before, under other keys, is left behind for the new default)
const HIDDEN_COLUMNS_KEY = "infectionControl.worklist.hiddenColumns";
const SORT_KEY = "infectionControl.worklist.sort";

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
  try {
    return toWorklistSort(JSON.parse(getStorageItem(SORT_KEY) ?? "null"));
  } catch {
    return DEFAULT_SORT;
  }
}

/** Keeps the worklist order in this browser */
export function saveSort(sort: IWorklistSort) {
  setStorageItem(SORT_KEY, JSON.stringify(sort));
}
