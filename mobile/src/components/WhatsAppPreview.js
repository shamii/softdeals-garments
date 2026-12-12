import { Text, View } from 'react-native';

/** WhatsApp-style chat bubble preview. */
export default function WhatsAppPreview({ text }) {
  return (
    <View style={{ backgroundColor: '#efeae2', borderRadius: 16, padding: 12 }}>
      <View style={{ alignSelf: 'flex-end', maxWidth: '92%', backgroundColor: '#d9fdd3', borderRadius: 12, borderTopRightRadius: 3, paddingHorizontal: 10, paddingVertical: 7 }}>
        <Text style={{ color: '#111b21', fontSize: 14, lineHeight: 20 }}>{text || 'Your message preview appears here'}</Text>
        <Text style={{ alignSelf: 'flex-end', fontSize: 10, color: '#667781', marginTop: 2 }}>{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} ✓✓</Text>
      </View>
    </View>
  );
}
