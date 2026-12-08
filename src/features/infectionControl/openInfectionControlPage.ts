import {
  trackPrescriptionAction,
  TrackedPrescriptionAction,
} from "src/utils/tracker";

/** Opens the infection control page of the admission in a new tab */
export const openInfectionControlPage = (admissionNumber: number) => {
  trackPrescriptionAction(TrackedPrescriptionAction.OPEN_INFECTION_CONTROL);
  window.open(`/controle-infeccao/${admissionNumber}`);
};
