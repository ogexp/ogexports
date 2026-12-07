import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File as ExpoFile } from 'expo-file-system';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetBuyerCompanyContactsQueryKey,
  getGetBuyerCompanyQueryKey,
  useCreateBuyerCompanyContact,
  useDeleteBuyerCompanyContact,
  useGetBuyerCompany,
  useGetBuyerCompanyContacts,
  useUpdateBuyerCompany,
  useUpdateBuyerCompanyContact,
  useUpdateBuyerCompanyPreferences,
  useUploadBuyerCompanyKycDocument,
} from '@workspace/api-client-react';
import { BuyerAuthGate } from '@/components/BuyerAuthGate';
import { BrandedConfirmDialog } from '@/components/BrandedConfirmDialog';
import { Action, Card, ErrorState, Field, LoadingCard, Screen, Status } from '@/components/InvestorUI';
import { CountryPicker } from '@/components/CountryPicker';
import { LocalizedText as Text } from '@/components/LocalizedText';
import { useAuth } from '@/context/AuthContext';
import { useColors } from '@/hooks/useColors';
import { INVESTOR_DOCUMENT_MIME_TYPES } from '@/lib/upload-rules';
import { uploadInvestorFile } from '@/lib/file-upload';
import { first, list, messageOf, record } from '@/lib/data';
import {
  areBuyerCompanyVerificationDocumentsComplete,
  BUYER_COMPANY_SETUP_STEPS,
  nextBuyerCompanySetupTab,
  type BuyerCompanySetupTab,
} from '@/lib/buyer-company-setup-flow';
import { summarizeBuyerVerificationSteps } from '@/lib/buyer-verification-summary';
import { MotionProgress } from '@/lib/motion';

type CompanyTab = BuyerCompanySetupTab;
type CompanyFields = {
  company_name: string;
  registration_no: string;
  import_license: string;
  tax_id: string;
  business_type: string;
  annual_volume: string;
  website: string;
  country: string;
  city: string;
  address: string;
};
type ContactFields = { name: string; title: string; email: string; phone: string; is_primary: boolean };

const emptyCompany: CompanyFields = {
  company_name: '', registration_no: '', import_license: '', tax_id: '',
  business_type: '', annual_volume: '', website: '', country: '', city: '', address: '',
};
const emptyContact: ContactFields = { name: '', title: '', email: '', phone: '', is_primary: false };
const kycSteps = ['company_registration', 'import_license', 'tax_registration', 'kyc_documents'];

function csvValues(value: string) {
  return [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))];
}

function joinNames(value: unknown) {
  if (!Array.isArray(value)) return '';
  return value
    .map(item => typeof item === 'string' ? item : first(record(item), ['name']))
    .filter(Boolean)
    .join(', ');
}

export default function BuyerCompany() {
  const colors = useColors();
  const { token, apiOrigin } = useAuth();
  const routeParams = useLocalSearchParams<{ tab?: string }>();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<CompanyTab>(() => routeParams.tab === 'verification' ? 'verification' : 'company');
  const [companyFields, setCompanyFields] = useState<CompanyFields>(emptyCompany);
  const [preferences, setPreferences] = useState({ payment_terms: '', incoterm: '', shipping: '', ports: '', commodities: '' });
  const [contactFields, setContactFields] = useState<ContactFields>(emptyContact);
  const [editingContact, setEditingContact] = useState<number | null>(null);
  const [contactToDelete, setContactToDelete] = useState<{ id: number; name: string } | null>(null);
  const [showContactForm, setShowContactForm] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [uploadingType, setUploadingType] = useState('');
  const companyQuery = useGetBuyerCompany({
    query: { queryKey: getGetBuyerCompanyQueryKey(), enabled: !!token, staleTime: 30_000 },
  });
  const contactsQuery = useGetBuyerCompanyContacts({
    query: { queryKey: getGetBuyerCompanyContactsQueryKey(), enabled: !!token, staleTime: 30_000 },
  });
  const saveCompany = useUpdateBuyerCompany();
  const savePreferences = useUpdateBuyerCompanyPreferences();
  const createContact = useCreateBuyerCompanyContact();
  const updateContact = useUpdateBuyerCompanyContact();
  const deleteContact = useDeleteBuyerCompanyContact();
  const uploadKyc = useUploadBuyerCompanyKycDocument();
  const companyPayload = record(record(companyQuery.data).data);
  const company = record(companyPayload.company);
  const prefs = record(companyPayload.trade_preferences);
  const contacts = contactsQuery.data ? list(record(contactsQuery.data).data) : list(companyPayload.contacts);
  const kyc = record(companyPayload.kyc);
  const steps = list(kyc.steps).filter(step => {
    const row = record(step);
    return first(row, ['doc_type']) !== 'banking_details'
      && first(row, ['label']) !== 'Banking Details';
  });
  const isComplete = areBuyerCompanyVerificationDocumentsComplete(steps);
  const verificationSummary = summarizeBuyerVerificationSteps(steps);
  const uploadedProgress = verificationSummary.requiredCount > 0
    ? verificationSummary.uploadedCount / verificationSummary.requiredCount * 100
    : 0;

  useEffect(() => {
    if (!companyQuery.isSuccess) return;
    setCompanyFields({
      company_name: first(company, ['company_name']),
      registration_no: first(company, ['registration_no']),
      import_license: first(company, ['import_license']),
      tax_id: first(company, ['tax_id']),
      business_type: first(company, ['business_type']),
      annual_volume: first(company, ['annual_volume']),
      website: first(company, ['website']),
      country: first(company, ['country']),
      city: first(company, ['city']),
      address: first(company, ['address']),
    });
    setPreferences({
      payment_terms: first(prefs, ['payment_terms']),
      incoterm: first(prefs, ['incoterm']),
      shipping: first(prefs, ['shipping']),
      ports: joinNames(prefs.ports),
      commodities: joinNames(prefs.commodities),
    });
  }, [companyQuery.data, companyQuery.isSuccess]);

  const verificationStatus = useMemo(() => first(record(kyc.application), ['status'], 'Not started'), [kyc.application]);

  async function refreshCompany() {
    const [companyResult] = await Promise.all([
      companyQuery.refetch(),
      queryClient.invalidateQueries({ queryKey: getGetBuyerCompanyContactsQueryKey() }),
    ]);
    if (companyResult.isError) {
      throw companyResult.error ?? new Error('The saved company information could not be reloaded.');
    }
    return record(record(companyResult.data).data);
  }

  async function saveCompanyDetails() {
    setError('');
    setNotice('');
    try {
      const data = Object.fromEntries(
        Object.entries(companyFields).map(([key, value]) => [key, value.trim()]),
      ) as CompanyFields;
      const response = record(await saveCompany.mutateAsync({ data }));
      const savedCompany = record(record(response.data).company);
      if (!Object.keys(savedCompany).length) {
        throw new Error('The server did not confirm the saved company details. Please try again.');
      }
      await refreshCompany();
      setTab(nextBuyerCompanySetupTab('company') ?? 'verification');
      setNotice('Company details saved. Next, upload the four required verification documents.');
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function saveTradePreferences() {
    setError('');
    setNotice('');
    try {
      const response = record(await savePreferences.mutateAsync({
        data: {
          payment_terms: preferences.payment_terms.trim(),
          incoterm: preferences.incoterm.trim(),
          shipping: preferences.shipping.trim(),
          ports: csvValues(preferences.ports),
          commodities: csvValues(preferences.commodities),
        },
      }));
      if (!Object.keys(record(response.data)).length) {
        throw new Error('The server did not confirm the saved trade preferences. Please try again.');
      }
      await refreshCompany();
      setNotice('Trade preferences saved and confirmed.');
    } catch (err) {
      setError(messageOf(err));
    }
  }

  function beginEditContact(contact: Record<string, unknown>) {
    setEditingContact(Number(first(contact, ['id'])));
    setContactFields({
      name: first(contact, ['name']),
      title: first(contact, ['title']),
      email: first(contact, ['email']),
      phone: first(contact, ['phone']),
      is_primary: Boolean(contact.is_primary),
    });
    setShowContactForm(true);
    setError('');
    setNotice('');
  }

  async function saveContact(continueToPreferences = true) {
    setError('');
    setNotice('');
    const wasEditing = editingContact !== null;
    try {
      if (!contactFields.name.trim()) throw new Error('Enter the contact person’s name.');
      const data = { ...contactFields, name: contactFields.name.trim(), title: contactFields.title.trim(), email: contactFields.email.trim(), phone: contactFields.phone.trim() };
      if (editingContact) {
        await updateContact.mutateAsync({ id: editingContact, data });
      } else {
        await createContact.mutateAsync({ data });
      }
      await refreshCompany();
      setContactFields(emptyContact);
      setEditingContact(null);
      setShowContactForm(false);
      if (continueToPreferences) {
        setTab(nextBuyerCompanySetupTab('contacts') ?? 'preferences');
        setNotice(wasEditing ? 'Contact updated. Review your trade preferences next.' : 'Contact saved. Review your trade preferences next.');
      } else {
        setShowContactForm(true);
        setNotice('Contact saved. Add another contact or continue when you are ready.');
      }
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function confirmDeleteContact() {
    if (!contactToDelete) return;
    try {
      await deleteContact.mutateAsync({ id: contactToDelete.id });
      await refreshCompany();
      setNotice('Company contact removed.');
      setContactToDelete(null);
    } catch (err) {
      setContactToDelete(null);
      setError(messageOf(err));
    }
  }

  async function pickAndUpload(docType: string) {
    setError('');
    setNotice('');
    setUploadingType(docType);
    try {
      let uploadSource: string | ExpoFile;
      let fileName: string;
      let mimeType: string;
      if (Platform.OS === 'web') {
        const result = await DocumentPicker.getDocumentAsync({ type: [...INVESTOR_DOCUMENT_MIME_TYPES], copyToCacheDirectory: true });
        if (result.canceled) return;
        const file = result.assets[0];
        if (!file) throw new Error('No file was selected. Try again.');
        uploadSource = file.uri;
        fileName = file.name;
        mimeType = file.mimeType ?? 'application/octet-stream';
      } else {
        const result = await ExpoFile.pickFileAsync({ mimeTypes: [...INVESTOR_DOCUMENT_MIME_TYPES] });
        if (result.canceled) return;
        uploadSource = result.result;
        fileName = result.result.name;
        mimeType = result.result.type || 'application/octet-stream';
      }
      const path = await uploadInvestorFile(uploadSource, fileName, mimeType, 'kyc', apiOrigin);
      const response = record(await uploadKyc.mutateAsync({ data: { doc_type: docType, path, original_name: fileName } }));
      const document = record(record(response.data).document);
      if (!first(document, ['path'])) {
        throw new Error('The verification document did not receive a server confirmation. Please try uploading again.');
      }
      const refreshed = await refreshCompany();
      const updatedSteps = list(record(refreshed.kyc).steps);
      const hasCompletedVerification = areBuyerCompanyVerificationDocumentsComplete(updatedSteps);
      if (!isComplete && hasCompletedVerification) {
        setTab(nextBuyerCompanySetupTab('verification') ?? 'contacts');
        setNotice('All required documents are submitted. Company contacts and trade preferences are optional.');
      } else {
        setNotice(first(response, ['message'], 'File submitted for verification review.'));
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setUploadingType('');
    }
  }

  if (!token) {
    return <BuyerAuthGate title="Company profile" body="Sign in to manage company details, verification documents, contacts, and trade preferences." returnTo="/buyer-company" />;
  }

  const tabs: [CompanyTab, string][] = BUYER_COMPANY_SETUP_STEPS.map(step => [step.id, step.tabLabel]);
  const currentStepIndex = BUYER_COMPANY_SETUP_STEPS.findIndex(step => step.id === tab);
  const currentStep = BUYER_COMPANY_SETUP_STEPS[currentStepIndex];

  return (
    <Screen title="Company profile" subtitle="Company information and trade setup" refreshable>
      <BrandedConfirmDialog
        visible={contactToDelete !== null}
        eyebrow="COMPANY PROFILE · CONTACTS"
        title="Remove this contact?"
        message="This person will no longer be listed as a company contact."
        context={contactToDelete?.name}
        icon="user-x"
        tone="danger"
        confirmLabel="Remove contact"
        busyLabel="Removing…"
        busy={deleteContact.isPending}
        onCancel={() => setContactToDelete(null)}
        onConfirm={() => void confirmDeleteContact()}
        testID="buyer-contact-remove-confirmation"
      />
      {companyQuery.isLoading ? <LoadingCard label="Loading company profile…" lines={3} /> : null}
      {companyQuery.isError ? <ErrorState message="Company profile could not be loaded." error={companyQuery.error} onRetry={() => void companyQuery.refetch()} /> : null}
      {companyQuery.isSuccess ? (
        <>
          <Card style={{ padding: 13, marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: colors.secondary, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name={currentStep.icon} size={17} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <Text style={{ color: colors.mutedForeground, fontSize: 9, fontWeight: '800', letterSpacing: 1 }}>STEP</Text>
                  <Text style={{ color: colors.mutedForeground, fontSize: 9, fontWeight: '800', letterSpacing: 1 }}>{currentStepIndex + 1}/{BUYER_COMPANY_SETUP_STEPS.length}</Text>
                  <Text style={{ color: currentStep.importance === 'required' ? colors.primary : colors.mutedForeground, fontSize: 9, fontWeight: '800', letterSpacing: 0.7 }}>
                    {currentStep.importance === 'required' ? 'Required' : currentStep.importance === 'optional' ? 'Optional' : 'Start here'}
                  </Text>
                </View>
                <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: '800', marginTop: 2 }}>{currentStep.title}</Text>
                <Text style={{ color: colors.mutedForeground, fontSize: 10, lineHeight: 15, marginTop: 2 }}>{currentStep.description}</Text>
              </View>
            </View>
            {tab === 'verification' ? (
              <View style={{ marginTop: 10, paddingTop: 9, borderTopWidth: 1, borderTopColor: colors.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ color: colors.mutedForeground, fontSize: 10, fontWeight: '700' }}>Required documents uploaded</Text>
                  <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '800' }}>{verificationSummary.uploadedCount}/{verificationSummary.requiredCount}</Text>
                </View>
                <MotionProgress value={uploadedProgress} height={4} color={colors.primary} trackColor={colors.border} style={{ marginTop: 7 }} />
              </View>
            ) : null}
            <View accessibilityLabel={`Setup progress ${currentStepIndex + 1} of ${BUYER_COMPANY_SETUP_STEPS.length}`} style={{ flexDirection: 'row', gap: 4, marginTop: 10 }}>
              {BUYER_COMPANY_SETUP_STEPS.map((step, index) => (
                <View key={step.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: index <= currentStepIndex ? colors.primary : colors.border }} />
              ))}
            </View>
          </Card>
          <View style={{ flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: colors.secondary, marginBottom: 15 }}>
            {tabs.map(([value, label]) => (
              <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: tab === value }} onPress={() => { setTab(value); setError(''); setNotice(''); }} style={{ flex: 1, minHeight: 38, borderRadius: 11, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 3, backgroundColor: tab === value ? colors.card : 'transparent', borderWidth: tab === value ? 1 : 0, borderColor: colors.border }}>
                <Text style={{ color: tab === value ? colors.primary : colors.mutedForeground, fontSize: 10, fontWeight: '800' }}>{label}</Text>
              </Pressable>
            ))}
          </View>

          {error ? (
            <Card style={{ padding: 11, marginBottom: 10, borderColor: colors.destructive }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <Feather name="alert-circle" size={16} color={colors.destructive} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.destructive, fontSize: 12, fontWeight: '800', marginBottom: 3 }}>Could not save changes</Text>
                  <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 11, lineHeight: 16 }}>{error}</Text>
                </View>
              </View>
            </Card>
          ) : null}
          {notice ? (
            <Card style={{ padding: 11, marginBottom: 10, borderColor: colors.primary }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="check-circle" size={16} color={colors.primary} />
                <Text accessibilityLiveRegion="polite" style={{ color: colors.primary, fontSize: 12, fontWeight: '700', flex: 1 }}>{notice}</Text>
              </View>
            </Card>
          ) : null}

          {tab === 'company' ? (
            <Card style={{ padding: 15 }}>
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800', marginBottom: 12 }}>Business details</Text>
              <Field label="Company name" value={companyFields.company_name} onChangeText={company_name => setCompanyFields(value => ({ ...value, company_name }))} />
              <Field label="Company registration number" value={companyFields.registration_no} onChangeText={registration_no => setCompanyFields(value => ({ ...value, registration_no }))} />
              <Field label="Import license" value={companyFields.import_license} onChangeText={import_license => setCompanyFields(value => ({ ...value, import_license }))} />
              <Field label="Tax ID / VAT number" value={companyFields.tax_id} onChangeText={tax_id => setCompanyFields(value => ({ ...value, tax_id }))} />
              <Field label="Business type" value={companyFields.business_type} onChangeText={business_type => setCompanyFields(value => ({ ...value, business_type }))} placeholder="Importer, distributor, manufacturer…" />
              <Field label="Annual purchase volume" value={companyFields.annual_volume} onChangeText={annual_volume => setCompanyFields(value => ({ ...value, annual_volume }))} />
              <Field label="Company website" value={companyFields.website} onChangeText={website => setCompanyFields(value => ({ ...value, website }))} autoCapitalize="none" />
              <CountryPicker label="Country" value={companyFields.country} onChange={country => setCompanyFields(value => ({ ...value, country }))} placeholder="Select country" testID="buyer-company-country" />
              <Field label="City" value={companyFields.city} onChangeText={city => setCompanyFields(value => ({ ...value, city }))} />
              <Field label="Business address" value={companyFields.address} onChangeText={address => setCompanyFields(value => ({ ...value, address }))} multiline />
              <Action title="Save company details" icon="save" loading={saveCompany.isPending} disabled={saveCompany.isPending} onPress={() => void saveCompanyDetails()} testID="buyer-company-save" />
            </Card>
          ) : null}

          {tab === 'verification' ? (
            <>
              <Card style={{ padding: 15, marginBottom: 11 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800' }}>Required company documents</Text>
                    <Text style={{ color: colors.mutedForeground, fontSize: 11, lineHeight: 16, marginTop: 5 }}>
                      Upload the listed records. OG Exports compliance will review each submission.
                    </Text>
                  </View>
                  <Status value={verificationStatus} />
                </View>
                <View style={{ marginTop: 12, gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>Required documents uploaded</Text>
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>{verificationSummary.uploadedCount}/{verificationSummary.requiredCount}</Text>
                  </View>
                  <MotionProgress value={uploadedProgress} height={6} color={colors.primary} trackColor={colors.secondary} style={{ marginTop: 4, marginBottom: 4 }} />
                  <Text style={{ color: colors.mutedForeground, fontSize: 10, lineHeight: 15 }}>
                    {verificationSummary.verifiedCount} <Text>verified</Text> · {verificationSummary.underReviewCount} <Text>in review</Text> · {verificationSummary.remainingCount} <Text>need action</Text>
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={{ color: colors.mutedForeground, fontSize: 10, lineHeight: 15 }}>Compliance verification</Text>
                    <Text style={{ color: colors.mutedForeground, fontSize: 10, lineHeight: 15 }}>{first(companyPayload, ['verification_pct'], '0')}%</Text>
                  </View>
                </View>
              </Card>
              {steps.map((step, index) => {
                const docType = first(step, ['doc_type'], kycSteps[index] ?? '');
                const stepDocument = record(step.document);
                const fileName = first(stepDocument, ['original_name']);
                const isUploading = uploadingType === docType;
                return (
                  <Card key={docType || String(index)} style={{ padding: 14, marginBottom: 9 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={{ color: colors.foreground, fontWeight: '700', flex: 1 }}>{first(step, ['label'], 'Verification document')}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={{ borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4, backgroundColor: colors.secondary }}>
                          <Text style={{ color: colors.primary, fontSize: 8, fontWeight: '800', letterSpacing: 0.4 }}>Required</Text>
                        </View>
                        <Status value={first(step, ['status'], 'Pending')} />
                      </View>
                    </View>
                    <Text style={{ color: colors.mutedForeground, fontSize: 11, lineHeight: 17, marginTop: 6 }}>{first(step, ['desc'])}</Text>
                    {fileName ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                        <Feather name="file-text" size={13} color={colors.primary} />
                        <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 10, flex: 1 }}>{fileName}</Text>
                      </View>
                    ) : null}
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 10 }}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${fileName ? 'Replace' : 'Upload'} ${first(step, ['label'], 'verification document')}`}
                        accessibilityState={{ disabled: !!uploadingType, busy: isUploading }}
                        disabled={!!uploadingType}
                        testID={`buyer-company-upload-${docType}`}
                        onPress={() => void pickAndUpload(docType)}
                        style={({ pressed }) => ({
                          minWidth: 92,
                          minHeight: 38,
                          paddingHorizontal: 11,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: colors.primary,
                          backgroundColor: pressed ? colors.lightGreen : colors.secondary,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          opacity: uploadingType && !isUploading ? 0.5 : 1,
                        })}
                      >
                        {isUploading
                          ? <ActivityIndicator size="small" color={colors.primary} />
                          : <Feather name={fileName ? 'refresh-cw' : 'upload'} size={14} color={colors.primary} />}
                        <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                          {isUploading ? 'Uploading' : fileName ? 'Replace' : 'Upload'}
                        </Text>
                      </Pressable>
                    </View>
                  </Card>
                );
              })}
              {isComplete ? (
                <Action
                  title="Continue to company contacts"
                  icon="arrow-right"
                  secondary
                  onPress={() => {
                    setTab(nextBuyerCompanySetupTab('verification') ?? 'contacts');
                    setNotice('');
                    setError('');
                  }}
                />
              ) : null}
            </>
          ) : null}

          {tab === 'contacts' ? (
            <>
              {contactsQuery.isError ? <ErrorState message="Company contacts could not be loaded." error={contactsQuery.error} onRetry={() => void contactsQuery.refetch()} /> : null}
              {contacts.map((contact, index) => {
                const id = Number(first(contact, ['id']));
                return (
                  <Card key={first(contact, ['id'], String(index))} style={{ padding: 14, marginBottom: 9 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.secondary, justifyContent: 'center', alignItems: 'center' }}>
                        <Feather name="user" size={16} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.foreground, fontWeight: '800', fontSize: 13 }}>{first(contact, ['name'], 'Contact')}</Text>
                        <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 3 }}>{first(contact, ['title'], 'Company contact')}</Text>
                      </View>
                      {contact.is_primary ? <Status value="Primary" /> : null}
                    </View>
                    {first(contact, ['email']) ? <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 10 }}>{first(contact, ['email'])}</Text> : null}
                    {first(contact, ['phone']) ? <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 4 }}>{first(contact, ['phone'])}</Text> : null}
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                      <Pressable accessibilityRole="button" onPress={() => beginEditContact(contact)}><Text style={{ color: colors.primary, fontWeight: '700', fontSize: 11 }}>Edit</Text></Pressable>
                      {Number.isInteger(id) && id > 0 ? <Pressable accessibilityRole="button" onPress={() => { setError(''); setContactToDelete({ id, name: first(contact, ['name'], 'Contact') }); }}><Text style={{ color: colors.destructive, fontWeight: '700', fontSize: 11 }}>Remove</Text></Pressable> : null}
                    </View>
                  </Card>
                );
              })}
              {!contacts.length && !contactsQuery.isLoading ? <Card style={{ padding: 14, marginBottom: 10 }}><Text style={{ color: colors.mutedForeground, fontSize: 12 }}>No additional company contacts yet.</Text></Card> : null}
              {showContactForm ? (
                <Card style={{ padding: 14, marginBottom: 11 }}>
                  <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800', marginBottom: 10 }}>{editingContact ? 'Edit contact' : 'Add contact'}</Text>
                  <Field label="Name" value={contactFields.name} onChangeText={name => setContactFields(value => ({ ...value, name }))} />
                  <Field label="Role or title" value={contactFields.title} onChangeText={title => setContactFields(value => ({ ...value, title }))} />
                  <Field label="Email" value={contactFields.email} onChangeText={email => setContactFields(value => ({ ...value, email }))} keyboardType="email-address" />
                  <Field label="Phone" value={contactFields.phone} onChangeText={phone => setContactFields(value => ({ ...value, phone }))} keyboardType="phone-pad" />
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: contactFields.is_primary }} onPress={() => setContactFields(value => ({ ...value, is_primary: !value.is_primary }))} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Feather name={contactFields.is_primary ? 'check-square' : 'square'} size={16} color={colors.primary} />
                    <Text style={{ color: colors.foreground, fontSize: 12 }}>Set as primary contact</Text>
                  </Pressable>
                  <Action title={editingContact ? 'Save & continue' : 'Save & continue'} icon="arrow-right" loading={createContact.isPending || updateContact.isPending} disabled={createContact.isPending || updateContact.isPending} onPress={() => void saveContact(true)} />
                  {!editingContact ? <Action title="Save & add another" icon="user-plus" secondary loading={createContact.isPending} disabled={createContact.isPending || updateContact.isPending} onPress={() => void saveContact(false)} /> : null}
                  <Action title="Cancel" secondary onPress={() => { setShowContactForm(false); setEditingContact(null); setContactFields(emptyContact); }} />
                </Card>
              ) : (
                <>
                  <Action title="Add company contact" icon="user-plus" onPress={() => { setContactFields(emptyContact); setEditingContact(null); setShowContactForm(true); setError(''); setNotice(''); }} />
                  <Action
                    title="Continue to trade preferences"
                    icon="arrow-right"
                    secondary
                    disabled={contactsQuery.isLoading}
                    onPress={() => {
                      setTab(nextBuyerCompanySetupTab('contacts') ?? 'preferences');
                      setNotice('Contacts saved. Set your preferred trade terms next.');
                      setError('');
                    }}
                  />
                </>
              )}
            </>
          ) : null}

          {tab === 'preferences' ? (
            <Card style={{ padding: 15 }}>
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800', marginBottom: 6 }}>Preferred trade terms</Text>
              <Text style={{ color: colors.mutedForeground, fontSize: 11, lineHeight: 16, marginBottom: 10 }}>These help prefill future quote requests. Enter multiple ports or commodities separated by commas.</Text>
              <Field label="Payment terms" value={preferences.payment_terms} onChangeText={payment_terms => setPreferences(value => ({ ...value, payment_terms }))} placeholder="LC at Sight" />
              <Field label="Preferred incoterm" value={preferences.incoterm} onChangeText={incoterm => setPreferences(value => ({ ...value, incoterm }))} placeholder="FOB" />
              <Field label="Shipping preference" value={preferences.shipping} onChangeText={shipping => setPreferences(value => ({ ...value, shipping }))} />
              <Field label="Preferred ports" value={preferences.ports} onChangeText={ports => setPreferences(value => ({ ...value, ports }))} placeholder="Only ports in your company country" />
              <Field label="Interested commodities" value={preferences.commodities} onChangeText={commodities => setPreferences(value => ({ ...value, commodities }))} />
              <Action title="Save trade preferences" icon="save" loading={savePreferences.isPending} disabled={savePreferences.isPending} onPress={() => void saveTradePreferences()} />
            </Card>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
