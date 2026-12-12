import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useAuth } from '../../../lib/auth';
import { getApiUrl } from '../../../lib/api';
import { Card, Ionicons, Muted, Screen } from '../../../components/ui';
import { colors, ink, tones } from '../../../lib/theme';

function Item({ icon, tone, title, subtitle, onPress, last }) {
  const t = tones[tone];
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }, pressed && { opacity: 0.6 }]}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: t.bg, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={20} color={t.solid} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '600', color: colors.text, fontSize: 15 }}>{title}</Text>
        {!!subtitle && <Muted>{subtitle}</Muted>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={ink[400]} />
    </Pressable>
  );
}

export default function More() {
  const router = useRouter();
  const { user, settings, isAdmin, logout } = useAuth();

  const items = [
    { icon: 'cube-outline', tone: 'teal', title: 'Inventory', subtitle: 'Stock value, low stock, stock history', href: '/inventory' },
    { icon: 'people-outline', tone: 'sky', title: 'Customers', subtitle: 'Contacts, purchases, loyalty points', href: '/customers' },
    { icon: 'bar-chart-outline', tone: 'violet', title: 'Reports', subtitle: 'Sales, profit, top products', href: '/reports' },
    ...(isAdmin ? [{ icon: 'logo-whatsapp', tone: 'emerald', title: 'WhatsApp offers', subtitle: 'Send offers to opted-in customers', href: '/offers' }] : []),
    { icon: 'settings-outline', tone: 'amber', title: 'Settings', subtitle: isAdmin ? 'Shop details, GST, invoice, password' : 'Change password', href: '/settings' },
  ];

  return (
    <Screen>
      <Card accent="violet">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 48, height: 48, borderRadius: 99, backgroundColor: tones.violet.solid, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 18 }}>{(user?.name || '?').slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{user?.name}</Text>
            <Muted>
              {user?.email} · {user?.role === 'admin' ? 'Admin' : 'Staff'}
            </Muted>
            {!!settings?.shopName && <Muted>{settings.shopName}</Muted>}
          </View>
        </View>
      </Card>

      <Card bodyStyle={{ paddingVertical: 4 }}>
        {items.map((it, i) => (
          <Item key={it.href} {...it} last={i === items.length - 1} onPress={() => router.push(it.href)} />
        ))}
      </Card>

      <Card bodyStyle={{ paddingVertical: 4 }}>
        <Item icon="log-out-outline" tone="red" title="Log out" onPress={logout} last />
      </Card>

      <Muted style={{ textAlign: 'center', marginTop: 4 }}>
        Version {Constants.expoConfig?.version || '1.0.0'} · Server {getApiUrl().replace(/^https?:\/\//, '')}
      </Muted>
    </Screen>
  );
}
