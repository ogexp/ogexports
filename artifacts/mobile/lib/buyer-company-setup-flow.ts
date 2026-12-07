export type BuyerCompanySetupTab = 'company' | 'verification' | 'contacts' | 'preferences';

export const BUYER_COMPANY_SETUP_STEPS: {
  id: BuyerCompanySetupTab;
  title: string;
  tabLabel: string;
  description: string;
  icon: 'briefcase' | 'shield' | 'users' | 'sliders';
  importance: 'setup' | 'required' | 'optional';
}[] = [
  { id: 'company', title: 'Company details', tabLabel: 'Company', description: 'Add your registered business information.', icon: 'briefcase', importance: 'setup' },
  { id: 'verification', title: 'Required documents', tabLabel: 'Documents', description: 'Submit the four records required for company verification.', icon: 'shield', importance: 'required' },
  { id: 'contacts', title: 'Company contacts', tabLabel: 'Contacts', description: 'Optional: add people OG Exports can reach.', icon: 'users', importance: 'optional' },
  { id: 'preferences', title: 'Trade preferences', tabLabel: 'Trade', description: 'Optional: save terms for future requests.', icon: 'sliders', importance: 'optional' },
];

export function nextBuyerCompanySetupTab(tab: BuyerCompanySetupTab): BuyerCompanySetupTab | null {
  const index = BUYER_COMPANY_SETUP_STEPS.findIndex(step => step.id === tab);
  return index >= 0 ? BUYER_COMPANY_SETUP_STEPS[index + 1]?.id ?? null : null;
}

export function areBuyerCompanyVerificationDocumentsComplete(steps: unknown[]): boolean {
  return steps.length > 0 && steps.every(step => {
    if (typeof step !== 'object' || step === null || Array.isArray(step)) return false;
    const document = (step as Record<string, unknown>).document;
    if (typeof document !== 'object' || document === null || Array.isArray(document)) return false;
    const path = (document as Record<string, unknown>).path;
    return typeof path === 'string' && path.trim().length > 0;
  });
}
