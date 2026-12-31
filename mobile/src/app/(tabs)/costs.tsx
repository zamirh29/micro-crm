import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { MonthPicker } from '@/components/month-picker';
import { ScreenState } from '@/components/screen-state';
import { api, useApi } from '@/lib/api';
import { currentMonth, formatDate, formatMoney, monthLabel } from '@/lib/format';
import type { Expense, ExpenseCadence } from '@/lib/types';

const CATEGORIES = [
  'Parts & materials',
  'Travel',
  'Rent & utilities',
  'Phone & internet',
  'Insurance',
  'Tools & equipment',
  'Professional fees',
  'Marketing',
  'Other',
];

const RECURRENCE_HEADER = 'Repeat this expense?';

const RECURRENCE_OPTIONS: {
  value: '' | ExpenseCadence;
  label: string;
  description: string;
}[] = [
  {
    value: '',
    label: 'One-off',
    description: 'Record a single expense on the date you choose.',
  },
  {
    value: 'weekly',
    label: 'Weekly',
    description: 'Repeats every week (or every N weeks) from the start date.',
  },
  {
    value: 'monthly',
    label: 'Monthly',
    description: 'Repeats every month — ideal for rent and utilities.',
  },
  {
    value: 'yearly',
    label: 'Yearly',
    description: 'Repeats every year — ideal for insurance and subscriptions.',
  },
];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default function CostsScreen() {
  const [month, setMonth] = useState(() => currentMonth());
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cadence, setCadence] = useState<'' | ExpenseCadence>('');
  const [interval, setInterval] = useState('1');
  const [endDate, setEndDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const listRef = useRef<FlatList<Expense>>(null);

  const { data, loading, error, offline, refresh } = useApi<{
    expenses: Expense[];
    total: number;
  }>(`/api/expenses?month=${month}`, `cache:expenses:${month}`);

  const { data: categoryData, refresh: refreshCategories } = useApi<{
    categories: string[];
  }>('/api/expense-categories', 'cache:expense-categories');

  const categories = categoryData?.categories ?? CATEGORIES;
  const expenses = data?.expenses ?? [];
  const total = data?.total ?? 0;

  function resetForm() {
    setAmount('');
    setCategory('');
    setDescription('');
    setDate(new Date().toISOString().slice(0, 10));
    setCadence('');
    setInterval('1');
    setEndDate('');
    setEditingId(null);
  }

  function openAdd() {
    resetForm();
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(item: Expense) {
    setEditingId(item.id);
    setAmount((item.amount / 100).toFixed(2));
    setCategory(item.category);
    setDescription(item.description ?? '');
    setDate(item.recurrence_start_date ?? item.incurred_on);
    setCadence(item.recurrence_cadence ?? '');
    setInterval(String(item.recurrence_interval ?? 1));
    setEndDate(item.recurrence_end_date ?? '');
    setFormError(null);
    setFormOpen(true);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }

  async function submit() {
    const pounds = Number.parseFloat(amount);
    if (!Number.isFinite(pounds) || pounds <= 0) {
      setFormError('Enter an amount greater than zero');
      return;
    }
    const chosen = category.trim();
    if (!chosen || chosen.length > 50) {
      setFormError('Pick a category or type your own (up to 50 characters)');
      return;
    }
    if (date && !DATE_RE.test(date)) {
      setFormError('Date must be YYYY-MM-DD');
      return;
    }

    let parsedInterval: number | null = null;
    const trimmedEnd = endDate.trim();
    if (cadence) {
      parsedInterval = Number.parseInt(interval.trim(), 10);
      if (!Number.isInteger(parsedInterval) || parsedInterval < 1 || parsedInterval > 100) {
        setFormError('Repeat interval must be between 1 and 100');
        return;
      }
      if (trimmedEnd && !DATE_RE.test(trimmedEnd)) {
        setFormError('End date must be YYYY-MM-DD');
        return;
      }
      const startDate = date || new Date().toISOString().slice(0, 10);
      if (trimmedEnd && trimmedEnd < startDate) {
        setFormError('End date must be on or after the start date');
        return;
      }
    }

    setSaving(true);
    setFormError(null);
    try {
      const body = {
        amount: Math.round(pounds * 100),
        category: chosen,
        description: description.trim() || null,
        incurred_on: date || null,
        recurrence_cadence: cadence || null,
        recurrence_interval: parsedInterval,
        recurrence_start_date: cadence ? date || new Date().toISOString().slice(0, 10) : null,
        recurrence_end_date: cadence ? trimmedEnd || null : null,
      };
      if (editingId) {
        await api(`/api/expenses/${editingId}`, { method: 'PATCH', body });
      } else {
        await api('/api/expenses', { method: 'POST', body });
      }
      resetForm();
      setFormOpen(false);
      refresh();
      refreshCategories();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  }

  function remove(item: Expense) {
    Alert.alert(
      'Delete expense',
      item.isRecurring
        ? 'This recurring expense and all of its occurrences will be removed. This cannot be undone.'
        : 'This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            api(`/api/expenses/${item.id}`, { method: 'DELETE' })
              .then(() => refresh())
              .catch((err: unknown) =>
                Alert.alert('Could not delete', err instanceof Error ? err.message : 'Try again')
              );
          },
        },
      ]
    );
  }

  return (
    <ScreenState loading={loading && !data} error={error} onRetry={refresh}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          ref={listRef}
          data={expenses}
          keyExtractor={(item) => item.occurrence_key ?? item.id}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
          ListHeaderComponent={
            <View>
              <View style={styles.header}>
                <MonthPicker value={month} onChange={setMonth} />
                <View style={styles.headerSpacer} />
                <Pressable
                  onPress={() => {
                    if (formOpen) {
                      resetForm();
                      setFormError(null);
                      setFormOpen(false);
                    } else {
                      openAdd();
                    }
                  }}
                  accessibilityLabel={formOpen ? 'Cancel' : 'Add expense'}
                  style={[styles.addButton, formOpen && styles.addButtonActive]}>
                  <Ionicons name={formOpen ? 'close' : 'add'} size={16} color="#ffffff" />
                  <Text style={styles.addButtonText}>{formOpen ? 'Cancel' : 'Add'}</Text>
                </Pressable>
              </View>

              <View style={styles.totalCard}>
                <Text style={styles.totalLabel}>Spent in {monthLabel(month)}</Text>
                <Text style={styles.totalValue}>{formatMoney(total)}</Text>
                <Text style={styles.totalSub}>
                  {expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'} recorded
                </Text>
              </View>

              {formOpen && (
                <View style={styles.form}>
                  <Text style={styles.formTitle}>
                    {editingId ? 'Edit expense' : 'Add an expense'}
                  </Text>
                  {formError ? <Text style={styles.formError}>{formError}</Text> : null}

                  <TextInput
                    style={styles.input}
                    value={amount}
                    onChangeText={setAmount}
                    placeholder="Amount (£)"
                    keyboardType="decimal-pad"
                    autoFocus
                  />

                  <View style={styles.chips}>
                    {categories.map((value) => {
                      const active = category === value;
                      return (
                        <Pressable
                          key={value}
                          onPress={() => setCategory(value)}
                          style={[styles.chip, active && styles.chipActive]}>
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {value}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <TextInput
                    style={styles.input}
                    value={category}
                    onChangeText={setCategory}
                    placeholder="Category — tap a chip or type your own"
                  />

                  <TextInput
                    style={styles.input}
                    value={description}
                    onChangeText={setDescription}
                    placeholder="Description (optional)"
                  />

                  <TextInput
                    style={styles.input}
                    value={date}
                    onChangeText={setDate}
                    placeholder={cadence ? 'Start date — YYYY-MM-DD' : 'Date — YYYY-MM-DD'}
                    keyboardType="numbers-and-punctuation"
                  />

                  <View style={styles.recurrenceBox}>
                    <Text style={styles.recurrenceHeader}>{RECURRENCE_HEADER}</Text>
                    {RECURRENCE_OPTIONS.map((option) => {
                      const active = cadence === option.value;
                      return (
                        <Pressable
                          key={option.value || 'once'}
                          onPress={() => setCadence(option.value)}
                          style={[styles.option, active && styles.optionActive]}>
                          <View style={[styles.radio, active && styles.radioActive]} />
                          <View style={styles.optionBody}>
                            <Text style={[styles.optionLabel, active && styles.optionLabelActive]}>
                              {option.label}
                            </Text>
                            <Text style={styles.optionDescription}>{option.description}</Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>

                  {cadence ? (
                    <View style={styles.recurrenceDetails}>
                      <Text style={styles.fieldLabel}>
                        Repeat every (in{' '}
                        {cadence === 'weekly' ? 'weeks' : cadence === 'monthly' ? 'months' : 'years'})
                      </Text>
                      <TextInput
                        style={styles.input}
                        value={interval}
                        onChangeText={setInterval}
                        placeholder="1"
                        keyboardType="number-pad"
                      />
                      <Text style={styles.fieldLabel}>End date (optional, inclusive)</Text>
                      <TextInput
                        style={styles.input}
                        value={endDate}
                        onChangeText={setEndDate}
                        placeholder="YYYY-MM-DD"
                        keyboardType="numbers-and-punctuation"
                      />
                    </View>
                  ) : null}

                  <Pressable
                    onPress={submit}
                    disabled={saving}
                    style={[styles.saveButton, saving && styles.saveButtonDisabled]}>
                    <Text style={styles.saveText}>
                      {saving ? 'Saving…' : editingId ? 'Save changes' : 'Save expense'}
                    </Text>
                  </Pressable>
                </View>
              )}

              {offline ? <Text style={styles.offlineNote}>Offline — saved data</Text> : null}
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={styles.main}>
                <View style={styles.rowTop}>
                  <Text style={styles.category}>{item.category}</Text>
                  <Text style={styles.amount}>{formatMoney(item.amount)}</Text>
                </View>
                <Text style={styles.sub} numberOfLines={1}>
                  {formatDate(item.incurred_on)}
                  {item.description ? ` · ${item.description}` : ''}
                </Text>
                {item.isRecurring ? (
                  <View style={styles.recurringBadge}>
                    <Ionicons name="repeat" size={12} color="#4f46e5" />
                    <Text style={styles.recurringText}>Recurring</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.rowActions}>
                <Pressable
                  onPress={() => openEdit(item)}
                  hitSlop={8}
                  accessibilityLabel="Edit expense">
                  <Ionicons name="create-outline" size={18} color="#9ca3af" />
                </Pressable>
                <Pressable
                  onPress={() => remove(item)}
                  hitSlop={8}
                  accessibilityLabel="Delete expense">
                  <Ionicons name="trash-outline" size={18} color="#9ca3af" />
                </Pressable>
              </View>
            </View>
          )}
          ListEmptyComponent={
            loading ? null : (
              <Text style={styles.empty}>No expenses for {monthLabel(month)} yet</Text>
            )
          }
        />
      </KeyboardAvoidingView>
    </ScreenState>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  headerSpacer: {
    flex: 1,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#4f46e5',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
  },
  addButtonActive: {
    backgroundColor: '#6b7280',
  },
  addButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  totalCard: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
  },
  totalLabel: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '600',
  },
  totalValue: {
    fontSize: 30,
    fontWeight: '800',
    color: '#111827',
    marginTop: 2,
  },
  totalSub: {
    fontSize: 13,
    color: '#9ca3af',
    marginTop: 2,
  },
  form: {
    margin: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    gap: 8,
  },
  formTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  formError: {
    color: '#b91c1c',
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 17,
    backgroundColor: '#ffffff',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#ffffff',
  },
  chipActive: {
    backgroundColor: '#4f46e5',
    borderColor: '#4f46e5',
  },
  chipText: {
    fontSize: 14,
    color: '#374151',
  },
  chipTextActive: {
    color: '#ffffff',
    fontWeight: '600',
  },
  recurrenceBox: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  recurrenceHeader: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    padding: 10,
    backgroundColor: '#ffffff',
  },
  optionActive: {
    borderColor: '#4f46e5',
    backgroundColor: '#eef2ff',
  },
  radio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#9ca3af',
    marginTop: 2,
  },
  radioActive: {
    borderColor: '#4f46e5',
    backgroundColor: '#4f46e5',
  },
  optionBody: {
    flex: 1,
  },
  optionLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  optionLabelActive: {
    color: '#4f46e5',
  },
  optionDescription: {
    fontSize: 13,
    color: '#6b7280',
    marginTop: 2,
  },
  recurrenceDetails: {
    gap: 6,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#f9fafb',
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  saveButton: {
    backgroundColor: '#4f46e5',
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveText: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '700',
  },
  offlineNote: {
    backgroundColor: '#fef2f2',
    color: '#b91c1c',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
  },
  main: {
    flex: 1,
    gap: 2,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  category: {
    fontSize: 17,
    fontWeight: '600',
    color: '#111827',
    flexShrink: 1,
  },
  amount: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  sub: {
    fontSize: 14,
    color: '#6b7280',
  },
  recurringBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  recurringText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4f46e5',
  },
  empty: {
    textAlign: 'center',
    color: '#9ca3af',
    paddingVertical: 32,
    fontSize: 15,
  },
});
