import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { FONTS } from '../constants/fonts';
import { isValidQrWorksheet } from '../utils/lessonQr';
import common from '../styles/common';

export default function WorksheetScreen({ worksheet, onBack, onSubmit }) {
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);

  if (!isValidQrWorksheet(worksheet)) {
    return (
      <View style={common.emptyBox}>
        <Text style={common.emptyDesc}>Data LKPD tidak valid.</Text>
        <TouchableOpacity onPress={onBack} style={styles.backButton}>
          <Text style={common.quizButtonText}>Kembali</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleSubmit = async () => {
    const unanswered = worksheet.questions.some(
      (_, index) => !answers[`q${index + 1}`]?.trim(),
    );
    if (unanswered) {
      Alert.alert('Jawaban belum lengkap', 'Isi semua jawaban sebelum mengirim LKPD.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit?.({
        worksheetId: worksheet.worksheetId,
        title: worksheet.title,
        answers,
      });
      Alert.alert('LKPD terkirim', 'Jawabanmu berhasil disimpan untuk ditinjau Guru.', [
        { text: 'Selesai', onPress: onBack },
      ]);
    } catch (error) {
      console.warn('Gagal mengirim LKPD:', error);
      Alert.alert('Gagal mengirim LKPD', 'Periksa koneksi internet lalu coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <TouchableOpacity onPress={onBack} hitSlop={12} style={common.formBackIcon}>
        <Ionicons name="arrow-back" size={28} color={COLORS.secondary} />
      </TouchableOpacity>
      <Text style={[common.title, common.formTitle]}>{worksheet.title}</Text>
      <Text style={styles.description}>Jawab semua pertanyaan, lalu kirim ke Guru.</Text>
      {worksheet.questions.map((question, index) => {
        const key = `q${index + 1}`;
        return (
          <View key={key} style={styles.question}>
            <Text style={styles.questionTitle}>{index + 1}. {question}</Text>
            <TextInput
              accessibilityLabel={`Jawaban nomor ${index + 1}`}
              style={styles.answerInput}
              value={answers[key] || ''}
              onChangeText={(value) =>
                setAnswers((current) => ({ ...current, [key]: value }))
              }
              placeholder="Tulis jawaban di sini"
              placeholderTextColor={COLORS.muted}
              multiline
              maxLength={1500}
              textAlignVertical="top"
            />
          </View>
        );
      })}
      <TouchableOpacity
        style={common.quizButton}
        disabled={submitting}
        onPress={handleSubmit}
      >
        {submitting ? (
          <ActivityIndicator color={COLORS.ink} />
        ) : (
          <Text style={common.quizButtonText}>Kirim LKPD</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, paddingVertical: 20 },
  description: {
    fontFamily: FONTS.sans,
    color: COLORS.text,
    lineHeight: 20,
    marginBottom: 18,
  },
  question: { marginBottom: 18 },
  questionTitle: {
    fontFamily: FONTS.sansMedium,
    color: COLORS.ink,
    marginBottom: 8,
  },
  answerInput: {
    minHeight: 100,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.addAmber,
    borderRadius: 8,
    color: COLORS.ink,
    backgroundColor: COLORS.white,
  },
  backButton: { padding: 12, marginTop: 16 },
});
