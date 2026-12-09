export const CREDITS_EVENT = "higgs:credits";

export interface CreditsEventDetail {
  credits?: number;
}

/** Ask the app shell to refresh the credit balance (and optionally set it). */
export function refreshCredits(detail?: CreditsEventDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<CreditsEventDetail>(CREDITS_EVENT, { detail }));
}
