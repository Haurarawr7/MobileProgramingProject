import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';

if (WEB_CLIENT_ID) {
  GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
}

function GoogleButton({ action, loading, onPress, buttonStyle, contentStyle, textStyle }) {
  return (
    <TouchableOpacity
      style={buttonStyle}
      activeOpacity={0.85}
      onPress={onPress}
      disabled={loading}
    >
      {loading ? (
        <ActivityIndicator color="#1F2937" />
      ) : (
        <View style={contentStyle}>
          <Ionicons
            name="logo-google"
            size={18}
            color="#EA4335"
            style={{ marginRight: 10 }}
          />
          <Text style={textStyle}>{action} dengan Google</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export default function GoogleAuthButton({
  action,
  loading,
  onLoadingChange,
  onTokens,
  buttonStyle,
  contentStyle,
  textStyle,
}) {
  const handlePress = async () => {
    if (!WEB_CLIENT_ID) {
      Alert.alert(
        'Google belum dikonfigurasi',
        'Tambahkan EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID pada file .env untuk mengaktifkan Google Sign-In.',
      );
      return;
    }

    onLoadingChange(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (!isSuccessResponse(response)) return;

      const idToken = response.data.idToken;
      if (!idToken) {
        throw new Error('Google tidak mengembalikan token identitas.');
      }

      const { accessToken } = await GoogleSignin.getTokens();
      await onTokens(idToken, accessToken);
    } catch (error) {
      console.warn('Google native sign-in failed', error);
      let message = error instanceof Error ? error.message : 'Silakan coba lagi.';
      if (isErrorWithCode(error) && error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        message = 'Google Play Services tidak tersedia atau perlu diperbarui.';
      }
      Alert.alert(`Gagal ${action} dengan Google`, message);
    } finally {
      onLoadingChange(false);
    }
  };

  return (
    <GoogleButton
      action={action}
      loading={loading}
      onPress={handlePress}
      buttonStyle={buttonStyle}
      contentStyle={contentStyle}
      textStyle={textStyle}
    />
  );
}
