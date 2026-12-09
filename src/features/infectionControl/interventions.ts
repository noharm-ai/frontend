// the outcomes a pending intervention can be given (interventionStatus)
export const OUTCOMES = ["a", "n", "j", "x"];

// the status of an intervention still waiting for its outcome
export const PENDING_STATUS = "s";

// what the interventions modal's filter shows: "notAccepted" takes both "n"
// and "j"; "x" (does not apply) shows only in "all"
export type InterventionFilter = "all" | "pending" | "accepted" | "notAccepted";

export const INTERVENTION_FILTERS: InterventionFilter[] = [
  "all",
  "pending",
  "accepted",
  "notAccepted",
];

const FILTER_STATUSES: Record<Exclude<InterventionFilter, "all">, string[]> = {
  pending: [PENDING_STATUS],
  accepted: ["a"],
  notAccepted: ["n", "j"],
};

interface FilterableIntervention {
  status: string;
}

export const matchesFilter = (
  intervention: FilterableIntervention,
  filter: InterventionFilter,
): boolean =>
  filter === "all" || FILTER_STATUSES[filter].includes(intervention.status);

export const countByFilter = (
  interventions: FilterableIntervention[],
): Record<InterventionFilter, number> =>
  INTERVENTION_FILTERS.reduce(
    (counts, filter) => ({
      ...counts,
      [filter]: interventions.filter((item) => matchesFilter(item, filter))
        .length,
    }),
    {} as Record<InterventionFilter, number>,
  );

interface GroupableIntervention extends FilterableIntervention {
  idIntervention: string;
  // the prescribed drug, "0" for an intervention on the patient
  id: string;
  idDrug: string | null;
  drugName: string;
  date: string;
}

export interface InterventionGroup<T extends GroupableIntervention> {
  key: string;
  // on the patient, not on a drug
  patient: boolean;
  drugName: string;
  // pending first, then the newest
  interventions: T[];
  pending: number;
}

const time = (date: string) => {
  const parsed = Date.parse(date);
  return Number.isNaN(parsed) ? 0 : parsed;
};

/** Pending first, then the newest first */
export const compareInterventions = (
  a: GroupableIntervention,
  b: GroupableIntervention,
): number => {
  const aPending = a.status === PENDING_STATUS;
  const bPending = b.status === PENDING_STATUS;
  if (aPending !== bPending) return aPending ? -1 : 1;

  return time(b.date) - time(a.date);
};

const groupKey = (intervention: GroupableIntervention) => {
  if (intervention.id === "0") return "patient";
  // the drug, not the prescribed item: each prescription has its own
  return `drug-${intervention.idDrug ?? intervention.drugName}`;
};

/**
 * The interventions by drug (and the ones on the patient), each group sorted
 * pending first then newest first, and the groups in the order of their first
 * intervention
 */
export const groupInterventions = <T extends GroupableIntervention>(
  interventions: T[],
): InterventionGroup<T>[] => {
  const groups = new Map<string, InterventionGroup<T>>();

  interventions.forEach((intervention) => {
    const key = groupKey(intervention);
    const group = groups.get(key) ?? {
      key,
      patient: key === "patient",
      drugName: intervention.drugName,
      interventions: [],
      pending: 0,
    };

    group.interventions.push(intervention);
    if (intervention.status === PENDING_STATUS) group.pending += 1;
    groups.set(key, group);
  });

  const sorted = [...groups.values()].map((group) => ({
    ...group,
    interventions: [...group.interventions].sort(compareInterventions),
  }));

  return sorted.sort((a, b) =>
    compareInterventions(a.interventions[0], b.interventions[0]),
  );
};
