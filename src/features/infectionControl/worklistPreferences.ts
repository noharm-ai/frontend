import { getStorageItem, setStorageItem } from "utils/storage";

// the worklist columns each user may show or hide (the open button is always
// there): the default ones, each grouping what goes together (the patient
// carries the admission, department and bed; the deadlines the next review
// and the earliest validity), then the optional ones, hidden until a user
// adds them, to see one of those apart
export const DEFAULT_COLUMNS = [
  "globalScore",
  "awareScore",
  "patient",
  "status",
  "pendings",
  "deadlines",
] as const;

export const OPTIONAL_COLUMNS = [
  "admission",
  "department",
  "bed",
  "statusDate",
  "nextReview",
  "validity",
  "admissionDate",
  "age",
] as const;

export const WORKLIST_COLUMNS = [...DEFAULT_COLUMNS, ...OPTIONAL_COLUMNS];

export type WorklistColumn =
  | (typeof DEFAULT_COLUMNS)[number]
  | (typeof OPTIONAL_COLUMNS)[number];

// the columns hidden until a user changes them
export const DEFAULT_HIDDEN: WorklistColumn[] = [...OPTIONAL_COLUMNS];

/** Whether a column is one of the optional ones */
const isOptional = (column: WorklistColumn) =>
  (OPTIONAL_COLUMNS as readonly WorklistColumn[]).includes(column);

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

// kept in this browser: the default columns hidden and the optional ones
// shown (so a column added later shows up, or not, as its group does), and
// the order (a key of its own: the single order kept before, under other
// keys, is left behind for the new default)
const HIDDEN_COLUMNS_KEY = "infectionControl.worklist.hiddenColumns";
const EXTRA_COLUMNS_KEY = "infectionControl.worklist.extraColumns";
const SORT_KEY = "infectionControl.worklist.sort";

/** A list kept in this browser, empty when it can't be read */
const loadList = (key: string): unknown[] => {
  try {
    const parsed = JSON.parse(getStorageItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** The columns hidden in this browser: the default ones hidden there and the
 * optional ones not added; anything not a column is dropped, and never all
 * of them */
export function loadHiddenColumns(): WorklistColumn[] {
  const hiddenDefaults = loadList(HIDDEN_COLUMNS_KEY);
  const extras = loadList(EXTRA_COLUMNS_KEY);
  const hidden = WORKLIST_COLUMNS.filter((column) =>
    isOptional(column)
      ? !extras.includes(column)
      : hiddenDefaults.includes(column),
  );
  return hidden.length < WORKLIST_COLUMNS.length ? hidden : DEFAULT_HIDDEN;
}

/** Keeps the columns hidden in this browser */
export function saveHiddenColumns(hidden: WorklistColumn[]) {
  setStorageItem(
    HIDDEN_COLUMNS_KEY,
    JSON.stringify(hidden.filter((column) => !isOptional(column))),
  );
  setStorageItem(
    EXTRA_COLUMNS_KEY,
    JSON.stringify(
      OPTIONAL_COLUMNS.filter((column) => !hidden.includes(column)),
    ),
  );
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
