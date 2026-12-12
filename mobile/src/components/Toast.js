import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

/** Small toast like react-hot-toast on the website: toast.success(msg), toast.error(msg). */
const ToastContext = createContext(null);
let globalToast = null;

export function ToastProvider({ children }) {
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const timer = useRef(null);

  const show = useCallback(
    (type, text, duration = 2800) => {
      clearTimeout(timer.current);
      setMsg({ type, text: String(text || '') });
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
      timer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setMsg(null));
      }, duration);
    },
    [opacity]
  );

  const api = useMemo(() => ({ success: (t, o) => show('success', t, o?.duration), error: (t, o) => show('error', t, o?.duration ?? 4500), info: (t, o) => show('info', t, o?.duration) }), [show]);
  useEffect(() => {
    globalToast = api;
  }, [api]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {msg && (
        <Animated.View pointerEvents="none" style={[styles.wrap, { top: insets.top + 8, opacity }]}>
          <View style={styles.toast}>
            <Ionicons name={msg.type === 'error' ? 'close-circle' : msg.type === 'success' ? 'checkmark-circle' : 'information-circle'} size={20} color={msg.type === 'error' ? '#ef4444' : msg.type === 'success' ? '#10b981' : '#6366f1'} />
            <Text style={styles.text}>{msg.text}</Text>
          </View>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
/** For use outside components. */
export const toast = {
  success: (t, o) => globalToast?.success(t, o),
  error: (t, o) => globalToast?.error(t, o),
  info: (t, o) => globalToast?.info(t, o),
};

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 1000 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, maxWidth: 480, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  text: { flexShrink: 1, fontSize: 14, color: '#1c2131', fontWeight: '500' },
});
