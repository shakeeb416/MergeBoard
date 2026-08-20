import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { roomIdFromScannedValue } from '@/lib/deep-link';

export default function ScanScreen() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState<string | null>(null);
  const handledRef = useRef(false);

  const handleScan = useCallback(
    ({ data }: { data: string }) => {
      if (handledRef.current) return;
      const roomId = roomIdFromScannedValue(data);
      if (!roomId) {
        setError("That QR code isn't a MergeBoard invite.");
        return;
      }
      handledRef.current = true;
      router.replace(`/board/${roomId}`);
    },
    [router],
  );

  if (!permission) {
    return <View style={styles.container} />;
  }

  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <Text style={styles.message}>
          MergeBoard needs camera access to scan a board&apos;s invite code.
        </Text>
        <Pressable style={styles.primaryButton} onPress={requestPermission}>
          <Text style={styles.primaryButtonText}>Allow camera</Text>
        </Pressable>
        <Pressable style={styles.secondaryButton} onPress={() => router.back()}>
          <Text style={styles.secondaryButtonText}>Enter code instead</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={handleScan}
      />
      <View style={[StyleSheet.absoluteFill, styles.overlay]}>
        <View style={styles.frame} />
        <Text style={styles.hint}>{error ?? 'Point the camera at a MergeBoard invite'}</Text>
        <Pressable style={styles.cancelButton} onPress={() => router.back()}>
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  message: {
    color: '#F9FAFB',
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 24,
  },
  primaryButton: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
  },
  primaryButtonText: {
    color: '#111827',
    fontWeight: '700',
  },
  secondaryButton: {
    marginTop: 12,
    paddingVertical: 10,
  },
  secondaryButtonText: {
    color: '#9CA3AF',
    fontWeight: '600',
  },
  overlay: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    width: 240,
    height: 240,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: '#FFFFFFCC',
  },
  hint: {
    marginTop: 20,
    color: '#F9FAFB',
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  cancelButton: {
    position: 'absolute',
    bottom: 48,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF22',
    borderRadius: 999,
  },
  cancelButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
