import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, IconButton, Input } from '../../components/ui';
import { emitScan } from '../../lib/scanBus';

/** Full-screen barcode / QR scanner. Product codes like "P5425" can be printed as Code 128 or QR. */
export default function Scan() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [manual, setManual] = useState('');
  const done = useRef(false);

  const finish = (code) => {
    if (done.current || !code) return;
    done.current = true;
    emitScan(String(code).trim());
    router.back();
  };

  if (!permission) return <View style={styles.black} />;

  if (!permission.granted)
    return (
      <SafeAreaView style={[styles.black, { padding: 24, justifyContent: 'center' }]}>
        <Text style={styles.title}>Camera access needed</Text>
        <Text style={styles.text}>Allow the camera to scan product barcodes. You can also type the product code below.</Text>
        <Button title="Allow camera" variant="brand" onPress={requestPermission} style={{ marginTop: 16 }} />
        <Input value={manual} onChangeText={setManual} placeholder="Product code, e.g. P5425" autoCapitalize="characters" style={{ marginTop: 16 }} onSubmitEditing={() => finish(manual)} returnKeyType="done" />
        <Button title="Cancel" variant="ghost" onPress={() => router.back()} style={{ marginTop: 8 }} />
      </SafeAreaView>
    );

  return (
    <View style={styles.black}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'code93', 'ean13', 'ean8', 'upc_a', 'upc_e', 'itf14', 'codabar', 'datamatrix'] }}
        onBarcodeScanned={({ data }) => finish(data)}
      />
      <SafeAreaView style={styles.overlay}>
        <View style={styles.topBar}>
          <IconButton icon="close" color="#fff" size={26} onPress={() => router.back()} label="Close scanner" />
          <Text style={styles.title}>Scan a barcode</Text>
          <IconButton icon={torch ? 'flash' : 'flash-outline'} color="#fff" size={24} onPress={() => setTorch((t) => !t)} label="Torch" />
        </View>
        <View style={styles.frame} />
        <View style={{ padding: 20 }}>
          <Text style={[styles.text, { textAlign: 'center', marginBottom: 10 }]}>Point at the product&apos;s barcode or QR code</Text>
          <Input value={manual} onChangeText={setManual} placeholder="Or type the code, e.g. P5425" autoCapitalize="characters" onSubmitEditing={() => finish(manual)} returnKeyType="done" />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  black: { flex: 1, backgroundColor: '#000' },
  overlay: { flex: 1, justifyContent: 'space-between' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 8 },
  title: { color: '#fff', fontSize: 18, fontWeight: '700' },
  text: { color: 'rgba(255,255,255,0.85)', fontSize: 14, marginTop: 6 },
  frame: { alignSelf: 'center', width: 260, height: 180, borderRadius: 18, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
});
