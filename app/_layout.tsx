import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: '#101418' },
            headerTintColor: '#F9FAFB',
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: '#F3F4F6' },
          }}
        >
          <Stack.Screen name="index" options={{ title: 'MergeBoard' }} />
          <Stack.Screen name="board/[roomId]" options={{ title: 'Board' }} />
          <Stack.Screen
            name="scan"
            options={{ presentation: 'modal', title: 'Scan invite', headerShown: false }}
          />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
