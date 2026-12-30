import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { CustomerInfo } from 'react-native-purchases';

import { API_URL, api } from '@/lib/api';
import { useSession } from '@/lib/auth';
import {
  getProPackage,
  hasProEntitlement,
  initializePurchases,
  isPurchasesSupported,
  openSubscriptionManagement,
  PRO_TRIAL_LABEL,
  PRO_TRIAL_MONTHS,
  purchasePro,
  restorePro,
} from '@/lib/purchases';
import { supabase } from '@/lib/supabase';
import type { BusinessType, TaxYearSettingsResponse, TaxYearType } from '@/lib/types';

const BUSINESS_TYPES: { value: BusinessType; label: string }[] = [
  { value: 'sole_trader', label: 'Sole trader / landlord' },
  { value: 'ltd', label: 'Limited company (Ltd)' },
  { value: 'llp', label: 'LLP' },
  { value: 'plc', label: 'PLC' },
  { value: 'lbg', label: 'Limited by Guarantee (LBG)' },
];

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const PERIOD_OPTIONS: { value: TaxYearType; label: string; sub: string }[] = [
  {
    value: 'apr_mar',
    label: '6 April – 5 April',
    sub: 'Self Assessment / MTD (sole traders & landlords)',
  },
  {
    value: 'financial',
    label: 'Custom financial year',
    sub: 'Default 1 April – 31 March for companies',
  },
  {
    value: 'jan_dec',
    label: '1 January – 31 December',
    sub: 'Calendar year',
  },
];

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addMonthsClamped(date: Date, months: number): Date {
  const monthIndex = date.getUTCMonth() + months;
  const year = date.getUTCFullYear() + Math.floor(monthIndex / 12);
  const month = (monthIndex % 12) + 1;
  return new Date(Date.UTC(year, month - 1, Math.min(date.getUTCDate(), daysInMonth(year, month))));
}

function autoEndLabel(day: number, month: number): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;
  const startYear =
    currentMonth < month || (currentMonth === month && now.getUTCDate() < day)
      ? year - 1
      : year;
  const start = new Date(Date.UTC(startYear, month - 1, Math.min(day, daysInMonth(startYear, month))));
  const end = new Date(addMonthsClamped(start, 12).getTime() - 86_400_000);
  return `${end.getUTCDate()} ${MONTH_NAMES[end.getUTCMonth()]} ${end.getUTCFullYear()}`;
}

// `nativeAppVersion` is the version baked into the installed build, which is the
// real answer under EAS remote versioning. `expoConfig.version` is only a
// fallback because it reflects app.json, which remote versioning ignores.
// No hardcoded fallback: a stale literal would show the wrong build forever.
const APP_VERSION =
  Constants.nativeAppVersion ?? Constants.expoConfig?.version ?? 'dev';

export default function SettingsScreen() {
  const { session, signOut } = useSession();
  const userId = session?.user.id ?? null;

  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [proOnWeb, setProOnWeb] = useState(false);
  const [price, setPrice] = useState<string | null>(null);
  const [storeReady, setStoreReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [taxSettings, setTaxSettings] = useState<TaxYearSettingsResponse | null>(null);
  const [savingTaxYear, setSavingTaxYear] = useState(false);
  const [picker, setPicker] = useState<'business' | 'day' | 'month' | null>(null);

  // Store purchases update RevenueCat immediately, but Pro features are gated on
  // the server from Supabase. Mirror the entitlement into that row after a
  // purchase/restore so features unlock without waiting for the webhook.
  const syncSubscription = useCallback(async (): Promise<boolean> => {
    try {
      const result = await api<{
        synced: boolean;
        status?: string;
        plan?: string;
        outcome?: string;
      }>('/api/subscription/sync', { method: 'POST' });
      const pro =
        result.data.plan === 'pro' &&
        (result.data.status === 'active' || result.data.status === 'trialing');
      setProOnWeb(pro);
      // A 200 only means the request ran; the entitlement may still be missing
      // from the server row (for example if RevenueCat lookup failed).
      return pro;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;

    (async () => {
      // Sequential on purpose: the offering lookup must wait for configure.
      const info = await initializePurchases(userId);
      const pkg = await getProPackage();
      if (!active) return;
      setCustomerInfo(info);
      setPrice(pkg?.product.priceString ?? null);
      setStoreReady(Boolean(pkg));
      // Recover store purchases whose webhook has not reached Supabase yet.
      if (hasProEntitlement(info)) await syncSubscription();
    })().catch(() => {
      // Store state is non-critical; the account section still renders.
    });

    return () => {
      active = false;
    };
  }, [userId, syncSubscription]);

  // A web subscription also grants Pro, so the store must not offer a
  // second purchase to someone who already pays on the web.
  useEffect(() => {
    if (!userId) return;
    let active = true;

    supabase
      .from('subscriptions')
      .select('plan, status')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        setProOnWeb(
          data?.plan === 'pro' &&
            (data.status === 'active' || data.status === 'trialing'),
        );
      });

    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    let active = true;
    api<TaxYearSettingsResponse>('/api/settings/tax-year')
      .then((result) => {
        if (active) setTaxSettings(result.data);
      })
      .catch(() => {
        // Keep the selector hidden if the setting cannot be loaded.
      });
    return () => {
      active = false;
    };
  }, []);

  const saveTaxSettings = async (patch: Record<string, unknown>) => {
    setSavingTaxYear(true);
    try {
      const result = await api<TaxYearSettingsResponse>(
        '/api/settings/tax-year',
        { method: 'PATCH', body: patch }
      );
      setTaxSettings(result.data);
    } catch (err) {
      Alert.alert(
        'Could not save tax year',
        err instanceof Error ? err.message : 'Try again'
      );
    } finally {
      setSavingTaxYear(false);
    }
  };

  const confirmSignOut = () => {
    Alert.alert('Sign out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/login');
        },
      },
    ]);
  };

  const runPurchase = async () => {
    setBusy(true);
    try {
      const result = await purchasePro();

      if (result.status === 'success') {
        setCustomerInfo(result.customerInfo);
        const synced = await syncSubscription();
        if (!synced) {
          Alert.alert(
            'Pro activated',
            'Your subscription is active. Access will update shortly; reopen the app if a Pro feature still looks locked.'
          );
        }
        return;
      }
      if (result.status === 'cancelled') return;

      Alert.alert(
        'Purchase not completed',
        result.message ?? 'Please try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const runRestore = async () => {
    setBusy(true);
    try {
      const result = await restorePro();
      if (result.status === 'success') {
        setCustomerInfo(result.customerInfo);
        const synced = await syncSubscription();
        Alert.alert(
          'Restored',
          synced
            ? 'Your subscription is active on this account.'
            : 'Your subscription is active on this account. Access will update shortly.'
        );
        return;
      }
      Alert.alert(
        'Nothing to restore',
        result.message ?? 'No active subscription was found.',
      );
    } finally {
      setBusy(false);
    }
  };

  const manageSubscription = async () => {
    if (proOnWeb) {
      Alert.alert(
        'Web subscription',
        'This Pro subscription is managed through your web account. Sign in on the website to change or cancel it.',
      );
      return;
    }
    if (hasProEntitlement(customerInfo)) {
      await openSubscriptionManagement(customerInfo);
      return;
    }
    Alert.alert('No subscription to manage', 'Your current plan is Free.');
  };

  const proOnStore = hasProEntitlement(customerInfo);
  const isPro = proOnStore || proOnWeb;
  const canBuyInApp = isPurchasesSupported() && storeReady && !isPro;

  return (
    <>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.sectionTitle}>Subscription</Text>
      <View style={styles.card}>
        <Text style={styles.label}>Current plan</Text>
        <Text style={styles.value}>{isPro ? 'Pro' : 'Free'}</Text>
        {isPro ? (
          <>
            <Text style={styles.hint}>
              {proOnStore
                ? 'Renews through the App Store or Google Play.'
                : 'Renews through your web account. Subscriptions bought in this app are managed by the store.'}
            </Text>
            <Pressable
              style={styles.secondaryButton}
              onPress={manageSubscription}
              disabled={busy}
            >
              <Text style={styles.secondaryButtonText}>
                {proOnStore ? 'Manage subscription' : proOnWeb ? 'Web subscription' : 'Manage subscription'}
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.hint}>
              {price
                ? `Start a ${PRO_TRIAL_LABEL}, then ${price} per month. Billed by the App Store or Google Play.`
                : `Unlock unlimited quotes, invoices and reports with ${PRO_TRIAL_MONTHS} months free.`}
            </Text>
            {canBuyInApp ? (
              <Pressable
                style={styles.upgradeButton}
                onPress={runPurchase}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.upgradeText}>Start {PRO_TRIAL_LABEL}</Text>
                )}
              </Pressable>
            ) : (
              <Text style={styles.hint}>
                {isPurchasesSupported()
                  ? 'The Pro subscription is not available right now. Please try again later.'
                  : 'In-app purchase is unavailable in this build.'}
              </Text>
            )}
          </>
        )}
        <Pressable
          style={styles.secondaryButton}
          onPress={runRestore}
          disabled={busy}
        >
          <Text style={styles.secondaryButtonText}>Restore purchases</Text>
        </Pressable>
      </View>

      {taxSettings ? (
        <>
          <Text style={styles.sectionTitle}>Business &amp; tax year</Text>
          <View style={styles.card}>
            <Text style={styles.hint}>
              Choose your business type and 12-month reporting period. Companies
              default to 1 April – 31 March; sole traders and landlords default to
              6 April – 5 April. Previous years are always available on the Tax
              Report screen.
            </Text>

            <Pressable
              onPress={() => setPicker('business')}
              disabled={savingTaxYear}
              style={styles.taxYearOption}>
              <View style={styles.taxYearOptionText}>
                <Text style={styles.taxYearOptionSub}>Business type</Text>
                <Text style={styles.taxYearOptionLabel}>
                  {taxSettings.businessTypeLabel}
                </Text>
              </View>
              <Ionicons name="chevron-down" size={18} color="#4f46e5" />
            </Pressable>

            {PERIOD_OPTIONS.map((option) => {
              const selected = taxSettings.taxYearType === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() =>
                    selected
                      ? undefined
                      : saveTaxSettings({ tax_year_type: option.value })
                  }
                  disabled={savingTaxYear}
                  style={[styles.taxYearOption, selected && styles.taxYearOptionSelected]}>
                  <View style={styles.taxYearOptionText}>
                    <Text style={styles.taxYearOptionLabel}>{option.label}</Text>
                    <Text style={styles.taxYearOptionSub}>{option.sub}</Text>
                  </View>
                  <Ionicons
                    name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={20}
                    color={selected ? '#4f46e5' : '#9ca3af'}
                  />
                </Pressable>
              );
            })}

            {taxSettings.taxYearType === 'financial' ? (
              <View style={styles.financialYearBox}>
                <Text style={styles.taxYearOptionLabel}>Financial year start</Text>
                <View style={styles.dateFieldRow}>
                  <Pressable
                    onPress={() => setPicker('day')}
                    disabled={savingTaxYear}
                    style={styles.dateField}>
                    <Text style={styles.taxYearOptionSub}>Day</Text>
                    <Text style={styles.dateFieldValue}>
                      {taxSettings.financialYearStartDay}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setPicker('month')}
                    disabled={savingTaxYear}
                    style={styles.dateField}>
                    <Text style={styles.taxYearOptionSub}>Month</Text>
                    <Text style={styles.dateFieldValue}>
                      {MONTH_NAMES[taxSettings.financialYearStartMonth - 1]}
                    </Text>
                  </Pressable>
                </View>
                <Text style={styles.taxYearOptionSub}>
                  Auto end date (12 months):{' '}
                  {autoEndLabel(
                    taxSettings.financialYearStartDay,
                    taxSettings.financialYearStartMonth
                  )}
                </Text>
                <Text style={styles.taxYearOptionSub}>
                  Current period: {taxSettings.currentPeriodLabel}
                </Text>
              </View>
            ) : null}

            {savingTaxYear ? <ActivityIndicator color="#4f46e5" /> : null}
          </View>
        </>
      ) : null}

      <Text style={styles.sectionTitle}>Account</Text>
      <View style={styles.card}>
        <Text style={styles.label}>Signed in as</Text>
        <Text style={styles.value}>{session?.user.email ?? '—'}</Text>
      </View>

      <Text style={styles.sectionTitle}>Server</Text>
      <View style={styles.card}>
        <Text style={styles.label}>API URL</Text>
        <Text style={styles.value}>{API_URL}</Text>
      </View>

      <Text style={styles.sectionTitle}>Legal</Text>
      <View style={styles.card}>
        <Pressable
          onPress={() => Linking.openURL(`${API_URL}/privacy`)}
          accessibilityRole="link"
          accessibilityLabel="Open the privacy policy"
        >
          <Text style={styles.link}>Privacy policy</Text>
        </Pressable>
        <Pressable
          onPress={() => Linking.openURL(`${API_URL}/terms`)}
          accessibilityRole="link"
          accessibilityLabel="Open the terms of service"
        >
          <Text style={styles.link}>Terms of service</Text>
        </Pressable>
        <Pressable
          onPress={() => Linking.openURL(`${API_URL}/delete-account`)}
          accessibilityRole="link"
          accessibilityLabel="Open the account deletion instructions"
        >
          <Text style={styles.link}>Delete my account</Text>
        </Pressable>
      </View>

      <Pressable style={styles.signOut} onPress={confirmSignOut}>
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>

      <Text style={styles.footer}>MicroCRM v{APP_VERSION}</Text>
    </ScrollView>

    <Modal
      visible={picker !== null}
      transparent
      animationType="fade"
      onRequestClose={() => setPicker(null)}>
      <Pressable style={styles.pickerBackdrop} onPress={() => setPicker(null)}>
        <Pressable style={styles.pickerCard} onPress={() => {}}>
          <Text style={styles.pickerTitle}>
            {picker === 'business'
              ? 'Business type'
              : picker === 'day'
                ? 'Financial year start day'
                : 'Financial year start month'}
          </Text>
          <ScrollView style={styles.pickerList}>
            {picker === 'business'
              ? BUSINESS_TYPES.map((option) => (
                  <Pressable
                    key={option.value}
                    onPress={() => {
                      setPicker(null);
                      if (taxSettings?.businessType !== option.value) {
                        void saveTaxSettings({ business_type: option.value });
                      }
                    }}
                    style={[
                      styles.pickerOption,
                      taxSettings?.businessType === option.value &&
                        styles.pickerOptionSelected,
                    ]}>
                    <Text
                      style={[
                        styles.pickerOptionText,
                        taxSettings?.businessType === option.value &&
                          styles.pickerOptionTextSelected,
                      ]}>
                      {option.label}
                    </Text>
                  </Pressable>
                ))
              : picker === 'day'
                ? Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                    <Pressable
                      key={day}
                      onPress={() => {
                        setPicker(null);
                        if (taxSettings?.financialYearStartDay !== day) {
                          void saveTaxSettings({ financial_year_start_day: day });
                        }
                      }}
                      style={[
                        styles.pickerOption,
                        taxSettings?.financialYearStartDay === day &&
                          styles.pickerOptionSelected,
                      ]}>
                      <Text
                        style={[
                          styles.pickerOptionText,
                          taxSettings?.financialYearStartDay === day &&
                            styles.pickerOptionTextSelected,
                        ]}>
                        {day}
                      </Text>
                    </Pressable>
                  ))
                : MONTH_NAMES.map((name, index) => {
                    const month = index + 1;
                    return (
                      <Pressable
                        key={name}
                        onPress={() => {
                          setPicker(null);
                          if (taxSettings?.financialYearStartMonth !== month) {
                            void saveTaxSettings({ financial_year_start_month: month });
                          }
                        }}
                        style={[
                          styles.pickerOption,
                          taxSettings?.financialYearStartMonth === month &&
                            styles.pickerOptionSelected,
                        ]}>
                        <Text
                          style={[
                            styles.pickerOptionText,
                            taxSettings?.financialYearStartMonth === month &&
                              styles.pickerOptionTextSelected,
                          ]}>
                          {name}
                        </Text>
                      </Pressable>
                    );
                  })}
          </ScrollView>
          <Pressable style={styles.doneButton} onPress={() => setPicker(null)}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#6b7280',
    textTransform: 'uppercase',
    marginTop: 10,
  },
  card: {
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    padding: 14,
    gap: 4,
  },
  label: {
    fontSize: 15,
    color: '#6b7280',
  },
  value: {
    fontSize: 17,
    color: '#111827',
    fontWeight: '600',
  },
  hint: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 2,
  },
  link: {
    fontSize: 16,
    color: '#4F46E5',
    fontWeight: '600',
    paddingVertical: 6,
  },
  upgradeButton: {
    marginTop: 12,
    borderRadius: 8,
    backgroundColor: '#4F46E5',
    paddingVertical: 13,
    alignItems: 'center',
  },
  upgradeText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 16,
  },
  secondaryButton: {
    marginTop: 10,
    alignItems: 'center',
    paddingVertical: 6,
  },
  secondaryButtonText: {
    color: '#4F46E5',
    fontWeight: '600',
    fontSize: 15,
  },
  taxYearOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
  },
  taxYearOptionSelected: {
    borderColor: '#4f46e5',
    backgroundColor: '#eef2ff',
  },
  taxYearOptionText: {
    flex: 1,
    gap: 2,
  },
  taxYearOptionLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  taxYearOptionSub: {
    fontSize: 13,
    color: '#6b7280',
  },
  financialYearBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    gap: 8,
  },
  dateFieldRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dateField: {
    flex: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d1d5db',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  dateFieldValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  pickerCard: {
    width: 340,
    maxWidth: '100%',
    maxHeight: '80%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    gap: 10,
  },
  pickerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
    textAlign: 'center',
  },
  pickerList: {
    maxHeight: 380,
  },
  pickerOption: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#f9fafb',
    marginBottom: 6,
  },
  pickerOptionSelected: {
    backgroundColor: '#4f46e5',
  },
  pickerOptionText: {
    fontSize: 15,
    color: '#374151',
  },
  pickerOptionTextSelected: {
    color: '#ffffff',
    fontWeight: '700',
  },
  doneButton: {
    backgroundColor: '#4f46e5',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  doneText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  signOut: {
    marginTop: 20,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#dc2626',
    paddingVertical: 12,
    alignItems: 'center',
  },
  signOutText: {
    color: '#dc2626',
    fontWeight: '700',
    fontSize: 17,
  },
  footer: {
    textAlign: 'center',
    color: '#9ca3af',
    fontSize: 14,
    marginTop: 24,
  },
});