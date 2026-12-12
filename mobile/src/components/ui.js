import { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal as RNModal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, ink, radius, tones } from '../lib/theme';

export { Ionicons };

/* ---------- Layout ---------- */

/** Scrollable screen body with pull-to-refresh support via `refreshControl`. */
export function Screen({ children, scroll = true, padded = true, refreshControl, style, contentStyle }) {
  if (!scroll) return <View style={[styles.screen, padded && styles.padded, style]}>{children}</View>;
  return (
    <ScrollView style={[styles.screen, style]} contentContainerStyle={[padded && styles.padded, { paddingBottom: 32 }, contentStyle]} refreshControl={refreshControl} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function KeyboardView({ children }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      {children}
    </KeyboardAvoidingView>
  );
}

export function Card({ title, accent, action, children, style, bodyStyle }) {
  const tone = accent && tones[accent];
  return (
    <View style={[styles.card, tone && { borderTopWidth: 4, borderTopColor: tone.solid }, style]}>
      {(title || action) && (
        <View style={styles.cardHeader}>
          <View style={styles.row}>
            {tone && <View style={[styles.cardDot, { backgroundColor: tone.solid }]} />}
            {typeof title === 'string' ? <Text style={styles.cardTitle}>{title}</Text> : title}
          </View>
          {action}
        </View>
      )}
      <View style={[styles.cardBody, bodyStyle]}>{children}</View>
    </View>
  );
}

export const Row = ({ children, style, gap = 8 }) => <View style={[styles.row, { gap }, style]}>{children}</View>;
export const Spacer = ({ h = 12 }) => <View style={{ height: h }} />;
export const Divider = () => <View style={styles.divider} />;

/* ---------- Text ---------- */

export const H1 = ({ children, style }) => <Text style={[styles.h1, style]}>{children}</Text>;
export const Muted = ({ children, style, numberOfLines }) => (
  <Text style={[styles.muted, style]} numberOfLines={numberOfLines}>
    {children}
  </Text>
);
export const Label = ({ children }) => <Text style={styles.label}>{children}</Text>;

/** "Label ...... value" line used in totals and detail screens. */
export function KeyValue({ label, value, bold, color }) {
  return (
    <View style={styles.kv}>
      <Text style={[styles.kvLabel, bold && styles.bold]}>{label}</Text>
      <Text style={[styles.kvValue, bold && styles.bold, color && { color }]}>{value}</Text>
    </View>
  );
}

/* ---------- Controls ---------- */

const BTN = {
  primary: { bg: colors.primary, fg: '#fff' },
  brand: { bg: colors.brand, fg: '#fff' },
  success: { bg: colors.whatsapp, fg: '#fff' },
  danger: { bg: colors.danger, fg: '#fff' },
  outline: { bg: '#fff', fg: ink[700], border: ink[200] },
  'danger-outline': { bg: '#fff', fg: colors.danger, border: '#fecaca' },
  ghost: { bg: 'transparent', fg: ink[600] },
};

export function Button({ title, onPress, variant = 'primary', icon, loading, disabled, size = 'md', style }) {
  const v = BTN[variant];
  const h = size === 'sm' ? 36 : size === 'lg' ? 52 : 44;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: v.bg, height: h, paddingHorizontal: size === 'sm' ? 12 : 16, borderWidth: v.border ? 1 : 0, borderColor: v.border },
        (disabled || loading) && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={v.fg} size="small" /> : icon ? <Ionicons name={icon} size={size === 'sm' ? 16 : 18} color={v.fg} /> : null}
      {!!title && <Text style={[styles.btnText, { color: v.fg, fontSize: size === 'sm' ? 13 : size === 'lg' ? 16 : 15 }]}>{title}</Text>}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, color = ink[500], size = 20, style, label, disabled }) {
  return (
    <Pressable accessibilityLabel={label} onPress={onPress} disabled={disabled} hitSlop={8} style={({ pressed }) => [styles.iconBtn, pressed && { backgroundColor: ink[100] }, disabled && { opacity: 0.4 }, style]}>
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Field({ label, error, hint, children, style }) {
  return (
    <View style={[{ marginBottom: 14 }, style]}>
      {!!label && <Text style={styles.label}>{label}</Text>}
      {children}
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Input({ style, multiline, icon, right, ...props }) {
  return (
    <View style={[styles.inputWrap, multiline && { minHeight: 90, alignItems: 'flex-start' }, style]}>
      {icon && <Ionicons name={icon} size={18} color={ink[300]} style={{ marginRight: 8, marginTop: multiline ? 12 : 0 }} />}
      <TextInput placeholderTextColor={ink[300]} style={[styles.input, multiline && { textAlignVertical: 'top', paddingTop: 12 }]} multiline={multiline} {...props} />
      {right}
    </View>
  );
}

export function SearchBar({ value, onChangeText, placeholder = 'Search…', right, autoFocus, onSubmitEditing }) {
  return (
    <Input
      icon="search"
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType="search"
      autoFocus={autoFocus}
      onSubmitEditing={onSubmitEditing}
      right={
        <>
          {!!value && <IconButton icon="close-circle" size={18} color={ink[300]} onPress={() => onChangeText('')} label="Clear" />}
          {right}
        </>
      }
    />
  );
}

/** Pill-style single choice (like the web Segmented control). */
export function Segmented({ value, onChange, options, style, scroll }) {
  const content = options.map((o) => {
    const active = o.value === value;
    return (
      <Pressable key={String(o.value)} onPress={() => onChange(o.value)} style={[styles.seg, active && styles.segActive, scroll && styles.segScroll]}>
        {/* In a horizontal scroller the pill sizes to its label; numberOfLines would clip it to zero width on web. */}
        <Text style={[styles.segText, active && styles.segTextActive]} numberOfLines={scroll ? undefined : 1}>
          {o.label}
        </Text>
      </Pressable>
    );
  });
  if (scroll)
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.segWrap, { alignSelf: 'flex-start' }]} style={style}>
        {content}
      </ScrollView>
    );
  return <View style={[styles.segWrap, style]}>{content}</View>;
}

/** Chips for filters / templates. */
export function Chip({ label, active, onPress, tone = 'emerald' }) {
  const t = tones[tone];
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && { borderColor: t.solid, backgroundColor: t.bg }]}>
      <Text style={[styles.chipText, active && { color: t.fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Toggle({ value, onChange, label, hint }) {
  return (
    <Pressable onPress={() => onChange(!value)} style={[styles.toggleRow]}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={styles.toggleLabel}>{label}</Text>
        {!!hint && <Text style={styles.hint}>{hint}</Text>}
      </View>
      <View style={[styles.switch, value && { backgroundColor: colors.success }]}>
        <View style={[styles.knob, value && { transform: [{ translateX: 18 }] }]} />
      </View>
    </Pressable>
  );
}

export function Checkbox({ value, onChange, label, hint }) {
  return (
    <Pressable onPress={() => onChange(!value)} style={styles.checkRow}>
      <View style={[styles.checkbox, value && { backgroundColor: colors.whatsapp, borderColor: colors.whatsapp }]}>{value && <Ionicons name="checkmark" size={14} color="#fff" />}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleLabel}>{label}</Text>
        {!!hint && <Text style={styles.hint}>{hint}</Text>}
      </View>
    </Pressable>
  );
}

/* ---------- Display ---------- */

const BADGE = {
  green: { bg: '#ecfdf5', fg: '#047857', border: '#a7f3d0' },
  red: { bg: '#fef2f2', fg: '#b91c1c', border: '#fecaca' },
  amber: { bg: '#fffbeb', fg: '#b45309', border: '#fde68a' },
  blue: { bg: '#f1f1fb', fg: '#4a4c93', border: '#c9cbee' },
  gray: { bg: ink[50], fg: ink[600], border: ink[200] },
};
export function Badge({ children, color = 'gray', style }) {
  const c = BADGE[color];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg, borderColor: c.border }, style]}>
      <Text style={[styles.badgeText, { color: c.fg }]}>{children}</Text>
    </View>
  );
}

export function StockBadge({ quantity, threshold = 5 }) {
  if (quantity <= 0) return <Badge color="red">Out of stock</Badge>;
  if (quantity <= threshold) return <Badge color="amber">Low: {quantity}</Badge>;
  return <Badge color="green">{quantity} in stock</Badge>;
}

/** Colourful stat tile (like the web dashboard StatCard). */
export function StatCard({ icon, tone = 'violet', label, value, footnote, trend, onPress, style }) {
  const t = tones[tone];
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={[styles.stat, { backgroundColor: t.bg, borderColor: t.border }, style]}>
      <View style={[styles.statIcon, { backgroundColor: t.solid }]}>
        <Ionicons name={icon} size={18} color="#fff" />
      </View>
      <Text style={[styles.statLabel, { color: t.fg }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {(trend !== undefined || footnote) && (
        <Text style={styles.statFoot} numberOfLines={1}>
          {trend !== undefined && trend !== null && (
            <Text style={{ color: trend >= 0 ? colors.success : colors.danger, fontWeight: '600' }}>
              {trend >= 0 ? '▲' : '▼'} {Math.abs(trend).toFixed(0)}%{'  '}
            </Text>
          )}
          {footnote}
        </Text>
      )}
    </Pressable>
  );
}

/** Simple vertical bar chart (no native chart library needed). */
export function BarChart({ data, height = 140, color = tones.violet.solid, formatValue = String, labelEvery = 1 }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View>
      <View style={[styles.chart, { height }]}>
        {data.map((d, i) => (
          <View key={i} style={styles.barCol}>
            <View style={[styles.bar, { height: Math.max(2, (d.value / max) * (height - 4)), backgroundColor: d.value ? color : ink[100] }]} />
          </View>
        ))}
      </View>
      <View style={styles.chartLabels}>
        {data.map((d, i) => (
          <Text key={i} style={styles.chartLabel} numberOfLines={1}>
            {i % labelEvery === 0 ? d.label : ''}
          </Text>
        ))}
      </View>
      <Muted style={{ marginTop: 4, fontSize: 11 }}>Highest: {formatValue(max)}</Muted>
    </View>
  );
}

/** Horizontal progress/share bar. */
export function ShareBar({ label, value, total, color = tones.sky.solid, right }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <View style={{ marginBottom: 10 }}>
      <View style={[styles.kv, { marginBottom: 4 }]}>
        <Text style={styles.kvLabel}>{label}</Text>
        <Text style={styles.kvValue}>{right ?? `${pct}%`}</Text>
      </View>
      <View style={styles.track}>
        <View style={{ width: `${pct}%`, height: '100%', backgroundColor: color, borderRadius: 99 }} />
      </View>
    </View>
  );
}

export function ProductThumb({ uri, size = 48 }) {
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: 10, backgroundColor: ink[100] }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: 10, backgroundColor: ink[100], alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="shirt-outline" size={size * 0.45} color={ink[300]} />
    </View>
  );
}

/** Tappable list row. */
export function ListRow({ title, subtitle, right, left, onPress, style }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.listRow, pressed && { backgroundColor: ink[50] }, style]}>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.listTitle} numberOfLines={1}>
          {title}
        </Text>
        {!!subtitle && (typeof subtitle === 'string' ? <Muted numberOfLines={2}>{subtitle}</Muted> : subtitle)}
      </View>
      {right}
    </Pressable>
  );
}

/* ---------- States ---------- */

export function Loading({ label = 'Loading…' }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.brand} />
      <Muted style={{ marginTop: 8 }}>{label}</Muted>
    </View>
  );
}

export function EmptyState({ icon = 'file-tray-outline', title = 'Nothing here yet', text, action }) {
  return (
    <View style={styles.center}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={26} color={ink[400]} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {!!text && <Muted style={{ textAlign: 'center', marginTop: 4 }}>{text}</Muted>}
      {action && <View style={{ marginTop: 14 }}>{action}</View>}
    </View>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <View style={styles.center}>
      <Ionicons name="warning-outline" size={28} color={colors.danger} />
      <Text style={[styles.emptyTitle, { marginTop: 8 }]}>Couldn’t load this</Text>
      <Muted style={{ textAlign: 'center', marginTop: 4 }}>{message}</Muted>
      {onRetry && <Button title="Try again" variant="outline" size="sm" onPress={onRetry} style={{ marginTop: 14 }} />}
    </View>
  );
}

export function Notice({ tone = 'amber', icon = 'information-circle', children }) {
  const t = tones[tone];
  return (
    <View style={[styles.notice, { backgroundColor: t.bg, borderColor: t.border }]}>
      <Ionicons name={icon} size={18} color={t.solid} style={{ marginTop: 1 }} />
      <Text style={{ flex: 1, color: ink[700], fontSize: 13, lineHeight: 19 }}>{children}</Text>
    </View>
  );
}

/* ---------- Bottom sheet modal ---------- */

export function Sheet({ visible, onClose, title, children, footer }) {
  return (
    <RNModal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetWrap}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 12 }]}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <IconButton icon="close" onPress={onClose} label="Close" />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 520 }}>
            {children}
          </ScrollView>
          {footer && <View style={{ marginTop: 12 }}>{footer}</View>}
        </SafeAreaView>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

/** Confirmation sheet, optionally asking for a reason (as on the web ConfirmDialog). */
export function ConfirmSheet({ visible, onClose, onConfirm, title, message, confirmLabel = 'Confirm', danger = true, requireReason, reasonLabel = 'Reason' }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await onConfirm(reason.trim());
      setReason('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      onClose={busy ? () => {} : onClose}
      title={title}
      footer={
        <Row>
          <Button title="Cancel" variant="outline" onPress={onClose} disabled={busy} style={{ flex: 1 }} />
          <Button title={confirmLabel} variant={danger ? 'danger' : 'primary'} onPress={go} loading={busy} disabled={requireReason && reason.trim().length < 3} style={{ flex: 1 }} />
        </Row>
      }
    >
      {typeof message === 'string' ? <Text style={{ color: ink[600], fontSize: 14, lineHeight: 20 }}>{message}</Text> : message}
      {requireReason && (
        <Field label={reasonLabel} style={{ marginTop: 14 }}>
          <Input value={reason} onChangeText={setReason} placeholder="At least 3 characters" multiline />
        </Field>
      )}
    </Sheet>
  );
}

/* ---------- Styles ---------- */

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  padded: { padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, marginBottom: 14, overflow: 'hidden' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  cardDot: { width: 5, height: 16, borderRadius: 99, marginRight: 8 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  cardBody: { padding: 16 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 10 },
  h1: { fontSize: 22, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  label: { fontSize: 13, fontWeight: '600', color: ink[600], marginBottom: 6 },
  bold: { fontWeight: '700', color: colors.text },
  kv: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3 },
  kvLabel: { color: ink[600], fontSize: 14 },
  kvValue: { color: ink[800], fontSize: 14, fontVariant: ['tabular-nums'] },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.md },
  btnText: { fontWeight: '600' },
  iconBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: ink[200], borderRadius: radius.md, paddingHorizontal: 12, minHeight: 46 },
  input: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10 },
  error: { marginTop: 4, fontSize: 12, color: colors.danger },
  hint: { marginTop: 4, fontSize: 12, color: colors.faint },
  segWrap: { flexDirection: 'row', backgroundColor: ink[50], borderWidth: 1, borderColor: ink[100], borderRadius: radius.md, padding: 3 },
  seg: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  segScroll: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 14 },
  segActive: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: 13, fontWeight: '600', color: ink[500] },
  segTextActive: { color: colors.text },
  chip: { borderWidth: 1, borderColor: ink[200], borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#fff' },
  chipText: { fontSize: 12, fontWeight: '600', color: ink[600] },
  toggleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  toggleLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  switch: { width: 44, height: 26, borderRadius: 99, backgroundColor: ink[200], padding: 3 },
  knob: { width: 20, height: 20, borderRadius: 99, backgroundColor: '#fff' },
  checkRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: '#a7f3d0', backgroundColor: '#f0fdf4' },
  checkbox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: ink[300], alignItems: 'center', justifyContent: 'center', marginTop: 1, backgroundColor: '#fff' },
  badge: { borderWidth: 1, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '600' },
  stat: { flex: 1, borderWidth: 1, borderRadius: radius.lg, padding: 14, minWidth: 150 },
  statIcon: { width: 34, height: 34, borderRadius: 99, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  statLabel: { fontSize: 13, fontWeight: '700' },
  statValue: { fontSize: 22, fontWeight: '700', color: colors.text, marginTop: 2 },
  statFoot: { fontSize: 12, color: ink[500], marginTop: 4 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  barCol: { flex: 1, justifyContent: 'flex-end', height: '100%' },
  bar: { borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  chartLabels: { flexDirection: 'row', gap: 3, marginTop: 4 },
  chartLabel: { flex: 1, fontSize: 9, color: ink[400], textAlign: 'center' },
  track: { height: 8, backgroundColor: ink[100], borderRadius: 99, overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border },
  listTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, minHeight: 220 },
  emptyIcon: { width: 56, height: 56, borderRadius: 99, backgroundColor: ink[100], alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  notice: { flexDirection: 'row', gap: 10, borderWidth: 1, borderRadius: radius.md, padding: 12, marginBottom: 14 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(28,33,49,0.45)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 12 },
  sheetHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 99, backgroundColor: ink[200], marginBottom: 10 },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
});
