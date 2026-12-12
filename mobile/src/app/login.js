import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../lib/auth';
import { DEFAULT_API_URL, getApiUrl, request, setApiUrl } from '../lib/api';
import { Button, Field, IconButton, Input, Ionicons, KeyboardView, Muted } from '../components/ui';
import { brand, colors, ink } from '../lib/theme';

export default function Login() {
  const { login } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [serverOpen, setServerOpen] = useState(false);
  const [server, setServer] = useState(getApiUrl());
  const [serverMsg, setServerMsg] = useState('');

  const submit = async () => {
    setError('');
    if (!form.email.trim() || !form.password) return setError('Enter your email and password.');
    setBusy(true);
    try {
      await login(form.email.trim().toLowerCase(), form.password);
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  const saveServer = async () => {
    setServerMsg('Checking…');
    const url = await setApiUrl(server);
    setServer(url);
    try {
      await request('GET', '/health', { timeout: 10000 });
      setServerMsg('✓ Connected');
    } catch (err) {
      setServerMsg(`✗ ${err.message}`);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: brand[600] }} edges={['top']}>
      <KeyboardView>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <View style={styles.logo}>
              <Ionicons name="shirt-outline" size={26} color="#fff" />
            </View>
            <Text style={styles.brand}>Garment Shop Manager</Text>
            <Text style={styles.tagline}>Products, stock and billing for your clothing store, in one place.</Text>
          </View>

          <View style={styles.panel}>
            <Text style={styles.title}>Admin sign in</Text>
            <Muted style={{ marginBottom: 20 }}>Enter your credentials to manage the shop.</Muted>

            {!!error && (
              <View style={styles.error}>
                <Text style={{ color: '#b91c1c', fontSize: 13 }}>{error}</Text>
              </View>
            )}

            <Field label="Email">
              <Input icon="mail-outline" value={form.email} onChangeText={(email) => setForm({ ...form, email })} placeholder="admin@shop.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username" />
            </Field>
            <Field label="Password">
              <Input
                icon="lock-closed-outline"
                value={form.password}
                onChangeText={(password) => setForm({ ...form, password })}
                placeholder="••••••••"
                secureTextEntry={!show}
                autoCapitalize="none"
                autoComplete="password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={submit}
                right={<IconButton icon={show ? 'eye-off-outline' : 'eye-outline'} onPress={() => setShow((s) => !s)} label={show ? 'Hide password' : 'Show password'} />}
              />
            </Field>
            <Button title="Sign in" size="lg" onPress={submit} loading={busy} style={{ marginTop: 6 }} />

            <Pressable onPress={() => setServerOpen((o) => !o)} style={styles.serverToggle}>
              <Ionicons name="server-outline" size={14} color={ink[400]} />
              <Text style={{ color: ink[500], fontSize: 12 }}>Server: {getApiUrl().replace(/^https?:\/\//, '')}</Text>
              <Ionicons name={serverOpen ? 'chevron-up' : 'chevron-down'} size={14} color={ink[400]} />
            </Pressable>
            {serverOpen && (
              <View style={styles.serverBox}>
                <Field label="Server address" hint={`Default: ${DEFAULT_API_URL}. For the app on this Wi-Fi, use your computer's address, e.g. http://192.168.1.20:5000`}>
                  <Input value={server} onChangeText={setServer} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder={DEFAULT_API_URL} />
                </Field>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Button title="Save & test" size="sm" variant="outline" onPress={saveServer} />
                  <Button
                    title="Use default"
                    size="sm"
                    variant="ghost"
                    onPress={async () => {
                      setServer(await setApiUrl(''));
                      setServerMsg('');
                    }}
                  />
                </View>
                {!!serverMsg && <Text style={{ marginTop: 8, fontSize: 12, color: serverMsg.startsWith('✓') ? colors.success : serverMsg.startsWith('✗') ? colors.danger : ink[500] }}>{serverMsg}</Text>}
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 24, paddingTop: 28, paddingBottom: 32 },
  logo: { width: 48, height: 48, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  brand: { color: '#fff', fontSize: 20, fontWeight: '700' },
  tagline: { color: 'rgba(255,255,255,0.85)', fontSize: 15, marginTop: 8, lineHeight: 21 },
  panel: { flex: 1, backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24 },
  title: { fontSize: 24, fontWeight: '700', color: colors.text },
  error: { backgroundColor: '#fef2f2', borderColor: '#fecaca', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 14 },
  serverToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 24, padding: 8 },
  serverBox: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: ink[100], padding: 14, marginTop: 4 },
});
