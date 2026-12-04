/**
 * The draft of the public segment page (/configurar-segmentos#<token>).
 *
 * Someone at the hospital groups its departments into segments; what they do
 * is saved as a draft that the NoHarm team reviews in the admin before it
 * takes effect. Pure functions only: the page keeps an IDraftState and every
 * change goes through here, so the rules of the payload (every department
 * shown exactly once, keys and names unique, new segments named from the
 * catalog) live in one place.
 *
 * Contract: backend docs/agents/segment-draft.md.
 */

export const MAX_SEGMENTS = 100;
export const MAX_NAME_LENGTH = 250;
export const MAX_NOTE_LENGTH = 2000;
export const KEY_PATTERN = /^[a-z0-9_-]{1,24}$/;

export interface IHospital {
  id: number;
  name: string;
}

export interface IDepartmentRef {
  idHospital: number;
  idDepartment: number;
}

export interface IDepartment extends IDepartmentRef {
  name: string;
}

export interface ICurrentSegment {
  id: number;
  name: string;
  departments: IDepartmentRef[];
}

export interface IDraftSegment {
  // the page's handle: "s<id>" for an existing segment, "n<k>" for a new one
  key: string;
  // segmento.idsegmento of an existing segment, null for a new one
  id: number | null;
  name: string;
}

export interface IAssignment extends IDepartmentRef {
  segment: string | null;
}

export interface ISavedDraft {
  id: number;
  savedAt: string;
  segments: IDraftSegment[];
  assignments: IAssignment[];
  note: string | null;
}

/**
 * A segment the page offers: the hospital never types a name, it picks one of
 * these. The standard ones (Adulto, Pediátrico) are where a schema with no
 * segment starts; the others are optional.
 */
export interface ICatalogSegment {
  name: string;
  standard: boolean;
}

export interface ISegmentDraftLink {
  valid: boolean;
  reason?: "expired" | "exhausted" | "revoked" | null;
  schema?: string;
  expiresAt?: string;
  saves?: number;
  maxSaves?: number;
  hospitals?: IHospital[];
  departments?: IDepartment[];
  segments?: ICurrentSegment[];
  catalog?: ICatalogSegment[];
  draft?: ISavedDraft | null;
}

export interface IDraftState {
  // the pending draft this page started from (or last saved), null for none
  baseDraftId: number | null;
  segments: IDraftSegment[];
  // department key -> segment key (null: no segment)
  assignments: Record<string, string | null>;
  note: string;
  // keys of segments removed in this page: never handed out to a new
  // segment, so anything still holding one (a bulk target) cannot land in
  // it; only the same segment, brought back (addSegment), takes its key again
  retiredKeys?: string[];
}

export interface ISavePayload {
  baseDraftId: number | null;
  segments: IDraftSegment[];
  assignments: IAssignment[];
  note: string | null;
}

export type NameError = "empty" | "tooLong" | "duplicate";

// filters of the departments table: a segment key, or one of these (a colon
// never appears in a key, so they cannot collide)
export const FILTER_ALL = ":all";
export const FILTER_NONE = ":none";
export type SegmentFilter = string;

/** The key of a department in the page's maps ("<idHospital>:<idDepartment>"). */
export const departmentKey = (department: IDepartmentRef) =>
  `${department.idHospital}:${department.idDepartment}`;

/** The key that stands for an existing segment of the current configuration. */
const existingKey = (id: number) => `s${id}`;

/** A segment name as the backend compares names: no extra spaces, any case. */
const folded = (name: string) =>
  name.trim().split(/\s+/).join(" ").toLocaleLowerCase();

/**
 * Where the page starts: the pending draft when there is one, else the
 * current configuration, else — a schema with no segment yet — the standard
 * segments of the catalog, with every department still to place. A
 * department the draft never saw (created after it was saved) keeps its
 * current segment when the draft still has that segment, and starts without
 * one otherwise.
 */
export function initialState(link: ISegmentDraftLink): IDraftState {
  const departments = link.departments ?? [];
  const current = link.segments ?? [];

  const currentSegmentOf = new Map<string, number>();
  current.forEach((segment) =>
    segment.departments.forEach((department) =>
      currentSegmentOf.set(departmentKey(department), segment.id),
    ),
  );

  if (!link.draft && current.length === 0) {
    const segments = (link.catalog ?? [])
      .filter((segment) => segment.standard)
      .map((segment, index) => ({
        key: `n${index + 1}`,
        id: null,
        name: segment.name,
      }));
    const assignments: Record<string, string | null> = {};
    departments.forEach((department) => {
      assignments[departmentKey(department)] = null;
    });

    return { baseDraftId: null, segments, assignments, note: "" };
  }

  if (!link.draft) {
    const segments = current.map((segment) => ({
      key: existingKey(segment.id),
      id: segment.id,
      name: segment.name,
    }));
    const assignments: Record<string, string | null> = {};
    departments.forEach((department) => {
      const id = currentSegmentOf.get(departmentKey(department));
      assignments[departmentKey(department)] =
        id === undefined ? null : existingKey(id);
    });

    return { baseDraftId: null, segments, assignments, note: "" };
  }

  const draft = link.draft;
  const segments = draft.segments.map((segment) => ({ ...segment }));
  const keys = new Set(segments.map((segment) => segment.key));
  const keyOfId = new Map<number, string>();
  segments.forEach((segment) => {
    if (segment.id !== null) keyOfId.set(segment.id, segment.key);
  });

  const drafted = new Map<string, string | null>();
  draft.assignments.forEach((assignment) =>
    drafted.set(
      departmentKey(assignment),
      assignment.segment !== null && keys.has(assignment.segment)
        ? assignment.segment
        : null,
    ),
  );

  const assignments: Record<string, string | null> = {};
  departments.forEach((department) => {
    const key = departmentKey(department);
    if (drafted.has(key)) {
      assignments[key] = drafted.get(key)!;
      return;
    }
    const id = currentSegmentOf.get(key);
    assignments[key] = id === undefined ? null : (keyOfId.get(id) ?? null);
  });

  return {
    baseDraftId: draft.id,
    segments,
    assignments,
    note: draft.note ?? "",
  };
}

/** Puts the given departments in a segment (null: takes them out of any). */
export function assign(
  state: IDraftState,
  departmentKeys: string[],
  segment: string | null,
): IDraftState {
  // a key the draft does not have (a segment removed meanwhile) assigns nothing
  if (segment !== null && !state.segments.some((item) => item.key === segment)) {
    return state;
  }

  const assignments = { ...state.assignments };
  departmentKeys.forEach((key) => {
    if (key in assignments) assignments[key] = segment;
  });

  return { ...state, assignments };
}

/** Why a segment name cannot be used, or null when it can. */
export function validateSegmentName(
  state: IDraftState,
  name: string,
  exceptKey?: string,
): NameError | null {
  const trimmed = name.trim();

  if (!trimmed) return "empty";
  if (trimmed.length > MAX_NAME_LENGTH) return "tooLong";

  const taken = state.segments.some(
    (segment) =>
      segment.key !== exceptKey && folded(segment.name) === folded(trimmed),
  );

  return taken ? "duplicate" : null;
}

/** The next free key for a new segment: n1, n2, ... */
export function nextSegmentKey(state: IDraftState): string {
  const used = new Set([
    ...state.segments.map((segment) => segment.key),
    ...(state.retiredKeys ?? []),
  ]);
  let n = 1;
  state.segments.forEach((segment) => {
    const match = /^n(\d+)$/.exec(segment.key);
    if (match) n = Math.max(n, Number(match[1]) + 1);
  });
  while (used.has(`n${n}`)) n += 1;

  return `n${n}`;
}

const sameName = (a: string, b: string) => folded(a) === folded(b);

/** The segments of the catalog the draft does not have yet, in its order. */
export function availableSegments(
  state: IDraftState,
  catalog: ICatalogSegment[],
): ICatalogSegment[] {
  if (state.segments.length >= MAX_SEGMENTS) return [];

  return catalog.filter(
    (entry) =>
      !state.segments.some((segment) => sameName(segment.name, entry.name)),
  );
}

/**
 * The optional segments of the catalog the draft has: they need departments
 * with enough patients and prescription history, and the page says so.
 */
export function optionalSegmentsInUse(
  state: IDraftState,
  catalog: ICatalogSegment[],
): string[] {
  return catalog
    .filter((entry) => !entry.standard)
    .filter((entry) =>
      state.segments.some((segment) => sameName(segment.name, entry.name)),
    )
    .map((entry) => entry.name);
}

/**
 * Adds a segment of the catalog (one of availableSegments). When the schema
 * has a segment of that name the draft left out (`current`: the segments of
 * the link), that segment comes back, under its own name, instead of a new
 * one: a removed segment is never deleted, so a new one would leave the
 * schema with two of that name, and the backend refuses it.
 */
export function addSegment(
  state: IDraftState,
  name: string,
  current: ICurrentSegment[] = [],
): { state: IDraftState; key: string } {
  const inDraft = new Set(state.segments.map((segment) => segment.id));
  const removed = current.find(
    (segment) => !inDraft.has(segment.id) && sameName(segment.name, name),
  );

  if (removed) {
    const own = existingKey(removed.id);
    const taken = state.segments.some((segment) => segment.key === own);
    const key = taken ? nextSegmentKey(state) : own;

    return {
      key,
      state: {
        ...state,
        segments: [
          ...state.segments,
          { key, id: removed.id, name: removed.name },
        ],
      },
    };
  }

  const key = nextSegmentKey(state);

  return {
    key,
    state: {
      ...state,
      segments: [...state.segments, { key, id: null, name: name.trim() }],
    },
  };
}

/** Drops a segment from the draft; its departments are left without one. */
export function removeSegment(state: IDraftState, key: string): IDraftState {
  const assignments = { ...state.assignments };
  Object.keys(assignments).forEach((department) => {
    if (assignments[department] === key) assignments[department] = null;
  });

  return {
    ...state,
    segments: state.segments.filter((segment) => segment.key !== key),
    assignments,
    retiredKeys: [...(state.retiredKeys ?? []), key],
  };
}

/** Sets the note for the NoHarm team. */
export const setNote = (state: IDraftState, note: string): IDraftState => ({
  ...state,
  note: note.slice(0, MAX_NOTE_LENGTH),
});

/** How many departments each segment has; null counts the unassigned ones. */
export function countBySegment(state: IDraftState): Map<string | null, number> {
  const counts = new Map<string | null, number>([[null, 0]]);
  state.segments.forEach((segment) => counts.set(segment.key, 0));
  Object.values(state.assignments).forEach((segment) =>
    counts.set(segment, (counts.get(segment) ?? 0) + 1),
  );

  return counts;
}

/** Number of departments in a segment, out of all the page shows. */
export function progress(state: IDraftState): {
  assigned: number;
  total: number;
} {
  const values = Object.values(state.assignments);

  return {
    assigned: values.filter((segment) => segment !== null).length,
    total: values.length,
  };
}

/** What stops the draft from being saved, if anything. */
export function validateDraft(state: IDraftState): string[] {
  const errors: string[] = [];

  if (state.segments.length > MAX_SEGMENTS) errors.push("tooManySegments");
  if (state.note.length > MAX_NOTE_LENGTH) errors.push("noteTooLong");
  state.segments.forEach((segment) => {
    if (!KEY_PATTERN.test(segment.key)) errors.push("invalidKey");
    if (validateSegmentName(state, segment.name, segment.key)) {
      errors.push("invalidName");
    }
  });

  return [...new Set(errors)];
}

/**
 * The names of the segments that stop the draft from being saved (a name
 * empty, too long or repeated ignoring case, or a malformed key), so the
 * message can say which ones. The backend refuses the same, existing
 * segments included.
 */
export function invalidSegmentNames(state: IDraftState): string[] {
  return state.segments
    .filter(
      (segment) =>
        !KEY_PATTERN.test(segment.key) ||
        validateSegmentName(state, segment.name, segment.key) !== null,
    )
    .map((segment) => segment.name.trim() || "—");
}

/**
 * The draft posted to /public/segment-draft/save: every department shown,
 * once, in the order the backend sent them.
 */
export function buildPayload(
  state: IDraftState,
  departments: IDepartmentRef[],
): ISavePayload {
  const keys = new Set(state.segments.map((segment) => segment.key));
  const note = state.note.trim();

  return {
    baseDraftId: state.baseDraftId,
    segments: state.segments.map(({ key, id, name }) => ({
      key,
      id,
      name: name.trim(),
    })),
    assignments: departments.map(({ idHospital, idDepartment }) => {
      const segment = state.assignments[departmentKey({ idHospital, idDepartment })];

      return {
        idHospital,
        idDepartment,
        segment: segment && keys.has(segment) ? segment : null,
      };
    }),
    note: note ? note : null,
  };
}

/**
 * What the draft says, without its base: two states with the same signature
 * save the same draft. The page compares it with the one last saved (or
 * loaded) to tell whether there are unsaved changes.
 */
export function draftSignature(
  state: IDraftState,
  departments: IDepartmentRef[],
): string {
  const { segments, assignments, note } = buildPayload(state, departments);

  return JSON.stringify({ segments, assignments, note });
}
