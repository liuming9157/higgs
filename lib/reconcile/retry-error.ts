/** A normal "not finished yet" outcome, retried after `delaySeconds`. */
export class RetryLaterError extends Error {
  delaySeconds: number;

  constructor(delaySeconds: number, reason = "retry later") {
    super(reason);
    this.name = "RetryLaterError";
    this.delaySeconds = delaySeconds;
  }
}
