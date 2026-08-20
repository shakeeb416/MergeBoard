import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Modal, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { roomDeepLink } from '@/lib/deep-link';

interface ShareSheetProps {
  roomId: string;
  visible: boolean;
  onClose: () => void;
}

export function ShareSheet({ roomId, visible, onClose }: ShareSheetProps) {
  const [copied, setCopied] = useState(false);
  const link = roomDeepLink(roomId);

  const copyCode = async () => {
    await Clipboard.setStringAsync(roomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const shareLink = async () => {
    try {
      await Share.share({
        message: `Join my MergeBoard whiteboard — code ${roomId}\n${link}`,
      });
    } catch {
      // Share sheet dismissal throws on some platforms; nothing to do.
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.title}>Invite someone to this board</Text>
          <Text style={styles.subtitle}>
            They can scan this code, or enter it manually — even offline, they&apos;ll see your
            edits the moment you&apos;re both back online.
          </Text>

          <View style={styles.qrWrapper}>
            <QRCode value={link} size={180} />
          </View>

          <Pressable style={styles.codeRow} onPress={copyCode}>
            <Text style={styles.code}>{roomId}</Text>
            <Text style={styles.copyHint}>{copied ? 'Copied!' : 'Tap to copy'}</Text>
          </Pressable>

          <Pressable style={styles.shareButton} onPress={shareLink}>
            <Text style={styles.shareButtonText}>Share link</Text>
          </Pressable>

          <Pressable style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeButtonText}>Done</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#00000066',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 32,
    alignItems: 'center',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 6,
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 18,
  },
  qrWrapper: {
    marginVertical: 24,
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  codeRow: {
    alignItems: 'center',
    marginBottom: 20,
  },
  code: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 6,
    color: '#111827',
  },
  copyHint: {
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 4,
  },
  shareButton: {
    width: '100%',
    backgroundColor: '#111827',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  shareButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  closeButton: {
    marginTop: 12,
    paddingVertical: 10,
  },
  closeButtonText: {
    color: '#6B7280',
    fontWeight: '600',
  },
});
