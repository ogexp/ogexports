export type BuyerVerificationSummary = {
  requiredCount: number;
  uploadedCount: number;
  verifiedCount: number;
  underReviewCount: number;
  remainingCount: number;
  nextRequiredLabel: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function summarizeBuyerVerificationSteps(steps: unknown[]): BuyerVerificationSummary {
  const requiredSteps = steps.filter(step => Object.keys(asRecord(step)).length > 0);
  let uploadedCount = 0;
  let verifiedCount = 0;
  let underReviewCount = 0;
  let remainingCount = 0;
  let nextRequiredLabel = '';

  for (const rawStep of requiredSteps) {
    const step = asRecord(rawStep);
    const document = asRecord(step.document);
    const status = text(step.status).toLowerCase();
    const description = text(step.desc).toLowerCase();
    const hasDocument = text(document.path).length > 0;

    if (hasDocument) uploadedCount += 1;
    if (status === 'verified') verifiedCount += 1;
    if (status === 'review') underReviewCount += 1;

    const needsAction = status === 'pending' || description.includes('rejected');
    if (needsAction) {
      remainingCount += 1;
      if (!nextRequiredLabel) nextRequiredLabel = text(step.label) || 'Required document';
    }
  }

  return {
    requiredCount: requiredSteps.length,
    uploadedCount,
    verifiedCount,
    underReviewCount,
    remainingCount,
    nextRequiredLabel,
  };
}
