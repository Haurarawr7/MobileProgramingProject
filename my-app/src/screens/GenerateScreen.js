import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { COLORS } from '../constants/colors';
import {
  createLessonFromTopic,
  SUPPORTED_LESSON_TOPICS,
} from '../utils/lessonQr';
import common from '../styles/common';

export default function GenerateScreen({ onBack }) {
  const [qrType, setQrType] = useState('lesson');
  const [topic, setTopic] = useState('');
  const [worksheetTitle, setWorksheetTitle] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [qrValue, setQrValue] = useState(null);

  const updateTopic = (value) => {
    setTopic(value);
    setQrValue(null);
  };

  const generateLesson = () => {
    const normalizedTopic = topic.trim();
    if (!normalizedTopic || normalizedTopic.length > 100) {
      Alert.alert('Topik belum valid', 'Isi topik pelajaran (maksimal 100 karakter).');
      return;
    }

    if (!createLessonFromTopic(normalizedTopic)) {
      Alert.alert(
        'Topik belum didukung',
        `Coba salah satu topik ini: ${SUPPORTED_LESSON_TOPICS}.`,
      );
      return;
    }

    const payload = {
      type: 'lesson-topic',
      version: 1,
      topic: normalizedTopic,
    };
    const value = JSON.stringify(payload);
    setQrValue(value);
  };

  const generateWorksheet = () => {
    const title = worksheetTitle.trim();
    const questions = questionText
      .split('\n')
      .map((question) => question.trim())
      .filter(Boolean);
    if (!title || title.length > 100) {
      Alert.alert('Judul belum valid', 'Isi judul LKPD (maksimal 100 karakter).');
      return;
    }
    if (!questions.length || questions.length > 10 || questions.some((question) => question.length > 250)) {
      Alert.alert('Soal belum valid', 'Masukkan 1–10 soal, maksimal 250 karakter per soal.');
      return;
    }
    const value = JSON.stringify({
      type: 'lkpd',
      version: 1,
      worksheetId: `lkpd_${Date.now().toString(36)}`,
      title,
      questions,
    });
    setQrValue(value);
  };

  const updateQuestionText = (value) => {
    setQuestionText(value);
    setQrValue(null);
  };

  return (
    <ScrollView
      contentContainerStyle={common.content}
      keyboardShouldPersistTaps="handled"
    >
      <TouchableOpacity onPress={onBack} hitSlop={12} style={common.formBackIcon}>
        <Ionicons name="arrow-back" size={28} color={COLORS.secondary} />
      </TouchableOpacity>
      <Text style={[common.title, common.formTitle]}>Buat QR Pelajaran</Text>
      <Text style={styles.description}>
        Buat QR materi atau LKPD untuk dipindai siswa dari aplikasi.
      </Text>

      <View style={styles.typeRow}>
        {[
          { id: 'lesson', label: 'Materi' },
          { id: 'worksheet', label: 'LKPD' },
        ].map((item) => (
          <TouchableOpacity
            key={item.id}
            style={[styles.typeButton, qrType === item.id && styles.typeButtonActive]}
            onPress={() => {
              setQrType(item.id);
              setQrValue(null);
            }}
          >
            <Text style={styles.typeButtonText}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {qrType === 'lesson' ? (
        <>
          <View style={common.searchBox}>
            <TextInput
              style={[common.searchInput, common.formInput]}
              placeholder="Topik (contoh: tree, OOP, binary search)"
              placeholderTextColor={COLORS.muted}
              value={topic}
              maxLength={100}
              onChangeText={updateTopic}
            />
          </View>
          <Text style={styles.supportedTopics}>
            Topik yang tersedia: {SUPPORTED_LESSON_TOPICS}.
          </Text>
          <TouchableOpacity style={common.quizButton} onPress={generateLesson}>
            <Text style={common.quizButtonText}>Generate QR Materi</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <View style={common.searchBox}>
            <TextInput
              style={[common.searchInput, common.formInput]}
              placeholder="Judul LKPD"
              placeholderTextColor={COLORS.muted}
              value={worksheetTitle}
              maxLength={100}
              onChangeText={(value) => {
                setWorksheetTitle(value);
                setQrValue(null);
              }}
            />
          </View>
          <TextInput
            style={styles.questionInput}
            placeholder={'Tulis satu soal per baris\nContoh: Jelaskan apa itu class.'}
            placeholderTextColor={COLORS.muted}
            value={questionText}
            onChangeText={updateQuestionText}
            multiline
            maxLength={2600}
            textAlignVertical="top"
          />
          <Text style={styles.supportedTopics}>
            Maksimal 10 soal; siswa mengisi dan mengirim jawaban lewat aplikasi.
          </Text>
          <TouchableOpacity style={common.quizButton} onPress={generateWorksheet}>
            <Text style={common.quizButtonText}>Generate QR LKPD</Text>
          </TouchableOpacity>
        </>
      )}

      {qrValue ? (
        <View style={styles.generatedQr}>
          <QRCode value={qrValue} size={220} />
          <Text style={styles.qrCaption}>
            Pindai QR untuk membuka {qrType === 'worksheet' ? 'LKPD' : 'materi'}.
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  typeRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  typeButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.white,
  },
  typeButtonActive: { backgroundColor: COLORS.yellow, borderWidth: 1.5 },
  typeButtonText: { color: COLORS.ink, fontWeight: '600' },
  questionInput: {
    minHeight: 150,
    marginBottom: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.addAmber,
    borderRadius: 8,
    color: COLORS.ink,
    backgroundColor: COLORS.white,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.text,
    marginBottom: 20,
  },
  supportedTopics: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.text,
    marginTop: -18,
    marginBottom: 20,
  },
  generatedQr: {
    alignItems: 'center',
    padding: 24,
    marginTop: 8,
    borderRadius: 8,
    backgroundColor: COLORS.white,
  },
  qrCaption: { marginTop: 16, color: COLORS.text, textAlign: 'center' },
});
