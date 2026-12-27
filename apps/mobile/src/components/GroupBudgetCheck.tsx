import { useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/services/dialog';
import { shareText } from '@/services/shareText';
import {
  compareBudgets,
  evaluateBudget,
  MAX_TRAVELERS,
  type BudgetResult,
  type BudgetScenario,
} from '@/services/groupBudget';
import { colors } from '@/theme/tokens';
import { ActionButton } from './ActionButton';
import { Field, StatusPill, Txt, ui } from './Wayfinder';

type Quote = { shared: string; perPerson: string };
const blankQuote = (): Quote => ({ shared: '', perPerson: '' });
const money = (paise: number) =>
  '₹' + (paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: paise % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
const shareAmount = (s: BudgetScenario) =>
  s.split.upperCount
    ? money(s.split.lowerPaise) + '–' + money(s.split.upperPaise)
    : money(s.split.lowerPaise);
const exactSplit = (s: BudgetScenario) =>
  s.split.upperCount > 0
    ? s.split.lowerCount + ' × ' + money(s.split.lowerPaise) +
      ' + ' + s.split.upperCount + ' × ' + money(s.split.upperPaise)
    : s.travelers + ' × ' + money(s.split.lowerPaise);

function MoneyField({
  label,
  value,
  onChange,
  optional,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
}) {
  return (
    <View style={{ gap: 5 }}>
      <Txt kind="labelMd">{label}</Txt>
      <Field
        accessibilityLabel={label}
        keyboardType="decimal-pad"
        value={value}
        onChangeText={onChange}
        placeholder={optional ? 'Optional' : 'Enter amount (0 if none)'}
        maxLength={13}
      />
    </View>
  );
}

function QuoteCard({
  label, quote, setQuote, result,
}: {
  label: string;
  quote: Quote;
  setQuote: (quote: Quote) => void;
  result: BudgetResult;
}) {
  return (
    <View style={[ui.card, { padding: 14, gap: 12 }]}>
      <Txt kind="titleMd">{label}</Txt>
      <MoneyField
        label={label + ' · Shared costs (₹)'}
        value={quote.shared}
        onChange={(shared) => setQuote({ ...quote, shared })}
      />
      <MoneyField
        label={label + ' · Per-person costs (₹)'}
        value={quote.perPerson}
        onChange={(perPerson) => setQuote({ ...quote, perPerson })}
      />
      {result.status === 'invalid' ? (
        <Txt kind="bodySm" style={ui.accent} accessibilityLiveRegion="polite">
          {result.field === 'travelers'
            ? 'Enter a whole number of paying friends from 1 to ' + MAX_TRAVELERS + '.'
            : 'Enter an amount from 0 to 10,00,000, using up to two decimal places and no commas.'}
        </Txt>
      ) : result.status === 'ready' ? (
        <View style={{ backgroundColor: colors.sand, padding: 12, borderRadius: 12, gap: 8 }}>
          <Txt kind="labelMd">Estimated share per friend</Txt>
          <Txt kind="headlineMd">{shareAmount(result)}</Txt>
          <Txt kind="bodySm">Total {money(result.totalPaise)} · {exactSplit(result)}</Txt>
          {result.affordable !== null && (
            <View style={{ alignSelf: 'flex-start' }}>
              <StatusPill
                label={result.affordable ? 'Within budget' : 'Over budget'}
                tone={result.affordable ? 'sage' : 'amber'}
              />
            </View>
          )}
          {result.capPaise !== null && (
            <Txt kind="bodySm">
              {result.minimumTravelers === null
                ? 'No group size can meet this cap with these costs.'
                : result.minimumTravelers > MAX_TRAVELERS
                  ? 'Meeting this cap would require more than ' + MAX_TRAVELERS + ' paying friends.'
                  : 'At least ' + result.minimumTravelers + ' paying ' +
                    (result.minimumTravelers === 1 ? 'friend' : 'friends') + ' needed for this cap.'}
            </Txt>
          )}
          {!!result.dropout && (
            <View style={[ui.line, { paddingTop: 8, gap: 3 }]}>
              <Txt kind="labelMd">If one friend drops out</Txt>
              <Txt kind="titleMd">{shareAmount(result.dropout)} each</Txt>
              <Txt kind="bodySm">
                {result.dropout.travelers} paying · {money(result.dropout.totalPaise)} total
                {result.dropout.affordable === null ? '' : result.dropout.affordable ? ' · Within budget' : ' · Over budget'}
              </Txt>
              <Txt kind="bodySm">Assumes the shared quote and individual rates stay unchanged.</Txt>
            </View>
          )}
        </View>
      ) : (
        <Txt kind="bodySm">Enter both costs to see the estimate. Use 0 when a cost does not apply.</Txt>
      )}
    </View>
  );
}

export function GroupBudgetCheck({ totalTravelers }: { totalTravelers: number }) {
  const [expanded, setExpanded] = useState(false);
  const [travelers, setTravelers] = useState(String(totalTravelers));
  const [cap, setCap] = useState('');
  const [a, setA] = useState(blankQuote);
  const [b, setB] = useState(blankQuote);
  const [showB, setShowB] = useState(false);
  const first = evaluateBudget({ travelers, cap, ...a });
  const second = evaluateBudget({ travelers, cap, ...b });
  const comparison = showB ? compareBudgets(first, second) : 'unavailable';
  const share = async () => {
    if (first.status !== 'ready' || (showB && second.status !== 'ready')) return;
    const summary = (label: string, r: Extract<BudgetResult, { status: 'ready' }>) =>
      label + ': ' + money(r.totalPaise) + ' total · ' + exactSplit(r) +
      (r.affordable === null ? '' : r.affordable ? ' · Within budget' : ' · Over budget') +
      (r.dropout ? '\nIf one drops out: ' + shareAmount(r.dropout) + ' each' : '');
    const lines = [
      'Wayfinder · Group budget estimate',
      first.travelers + ' paying friends' + (first.capPaise === null ? '' : ' · ' + money(first.capPaise) + ' each cap'),
      summary('Option A', first),
      ...(showB && second.status === 'ready' ? [summary('Option B', second)] : []),
      'Manually entered estimates. Dropout scenario assumes quoted rates remain unchanged. No booking or payment made.',
    ];
    try {
      await shareText(lines.join('\n\n'));
    } catch {
      Alert.alert('Couldn’t share this estimate.');
    }
  };
  if (!expanded) return (
    <View style={[ui.card, { padding: 16, gap: 8 }]}>
      <Txt kind="titleMd">Group budget check</Txt>
      <Txt kind="bodySm">Compare quotes, check the cost per friend and plan for last-minute cancellations.</Txt>
      <ActionButton label="Open budget check" icon="groups" secondary onPress={() => setExpanded(true)} />
    </View>
  );
  return (
    <View style={{ gap: 12 }}>
      <Txt kind="headlineMd">Group budget check</Txt>
      <ActionButton label="Collapse budget check" icon="expand_less" secondary onPress={() => setExpanded(false)} />
      <Txt kind="bodySm">
        Compare real quotes before everyone commits. Enter the full shared cost (rooms, taxi, fuel),
        then individual costs (tickets, meals, activities) for the whole trip.
      </Txt>
      <View style={[ui.card, { padding: 14, gap: 12 }]}>
        <Txt kind="labelMd">Paying friends</Txt>
        <Field
          accessibilityLabel="Paying friends"
          value={travelers}
          onChangeText={setTravelers}
          keyboardType="number-pad"
          maxLength={4}
        />
        <MoneyField label="Budget limit per friend (₹)" value={cap} onChange={setCap} optional />
        <Txt kind="bodySm">
          Estimate only. Figures are not live prices or saved expenses. Inputs reset when you leave this panel.
        </Txt>
      </View>
      <QuoteCard label="Option A" quote={a} setQuote={setA} result={first} />
      {showB && <QuoteCard label="Option B" quote={b} setQuote={setB} result={second} />}
      {comparison !== 'unavailable' && first.status === 'ready' && second.status === 'ready' && (
        <View style={{ backgroundColor: colors.successTint, padding: 12, borderRadius: 12, gap: 4 }} accessibilityLiveRegion="polite">
          <Txt kind="labelLg" style={ui.sage}>
            {comparison === 'tie' ? 'Both options cost the same' : (comparison === 'a' ? 'Option A' : 'Option B') + ' costs less'}
          </Txt>
          {comparison !== 'tie' && (
            <Txt kind="bodySm">{money(Math.abs(first.totalPaise - second.totalPaise))} less for the group.</Txt>
          )}
          <Txt kind="bodySm">Price comparison only. Check availability, inclusions and cancellation terms.</Txt>
        </View>
      )}
      <ActionButton
        label={showB ? 'Hide second option' : 'Compare another quote'}
        icon={showB ? 'remove' : 'add'}
        secondary
        onPress={() => setShowB(!showB)}
      />
      <ActionButton
        label="Share budget estimate"
        icon="share"
        secondary
        disabled={first.status !== 'ready' || (showB && second.status !== 'ready')}
        onPress={share}
      />
    </View>
  );
}
