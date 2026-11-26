import React, { useCallback, useMemo, useState } from 'react';
import {
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { FONTS } from '../constants/fonts';
import { shuffle } from '../constants/lessonContent';
import common from '../styles/common';

const CODE_BLOCKS = [
  { id: 'class', order: 0, text: 'class Buku:' },
  { id: 'constructor', order: 1, text: '    def __init__(self, judul):' },
  { id: 'attribute', order: 2, text: '        self.judul = judul' },
  { id: 'method', order: 3, text: '    def ringkasan(self):' },
  { id: 'return', order: 4, text: '        return self.judul' },
  { id: 'instance', order: 5, text: 'novel = Buku("Pohon Biner")' },
  { id: 'call', order: 6, text: 'print(novel.ringkasan())' },
];
const ROW_STEP = 76;

function CodeBlock({ block, index, active, dropTarget, onDragStart, onDragMove, onDrop }) {
  const panResponder = useMemo(
    () => PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 5,
      onPanResponderGrant: () => onDragStart(index),
      onPanResponderMove: (_, gesture) => onDragMove(index, gesture.dy),
      onPanResponderRelease: (_, gesture) => onDrop(index, gesture.dy),
      onPanResponderTerminate: () => onDrop(index, 0),
    }),
    [index, onDragStart, onDragMove, onDrop],
  );

  return (
    <View
      {...panResponder.panHandlers}
      accessibilityRole="button"
      accessibilityLabel={`Blok kode ${index + 1}: ${block.text}`}
      style={[
        styles.block,
        active && styles.blockActive,
        dropTarget && styles.blockTarget,
      ]}
    >
      <Ionicons name="reorder-three-outline" size={22} color={COLORS.ink} />
      <Text style={styles.blockText} numberOfLines={2}>{block.text}</Text>
      <Text style={styles.blockNumber}>{index + 1}</Text>
    </View>
  );
}

export default function CodeOrderingScreen({ onBack, onReward = () => {} }) {
  const [blocks, setBlocks] = useState(() => shuffle(CODE_BLOCKS));
  const [draggingIndex, setDraggingIndex] = useState(null);
  const [dropIndex, setDropIndex] = useState(null);
  const [complete, setComplete] = useState(false);

  const startDrag = useCallback((index) => {
    setDraggingIndex(index);
    setDropIndex(index);
  }, []);
  const moveDrag = useCallback((index, dy) => {
    const offset = Math.round(dy / ROW_STEP);
    setDropIndex(Math.max(0, Math.min(blocks.length - 1, index + offset)));
  }, [blocks.length]);
  const finishDrag = useCallback((index, dy) => {
    const target = Math.max(
      0,
      Math.min(blocks.length - 1, index + Math.round(dy / ROW_STEP)),
    );
    if (target !== index) {
      setBlocks((current) => {
        const next = [...current];
        const [moved] = next.splice(index, 1);
        next.splice(target, 0, moved);
        return next;
      });
    }
    setDraggingIndex(null);
    setDropIndex(null);
  }, [blocks.length]);

  const checkAnswer = () => {
    const isCorrect = blocks.every((block, index) => block.order === index);
    if (isCorrect && !complete) {
      setComplete(true);
      onReward({ correct: 1, total: 1 });
    }
    return isCorrect;
  };
  const [feedback, setFeedback] = useState('');
  const handleCheck = () => {
    setFeedback(checkAnswer()
      ? 'Benar! Urutan kode sudah tepat.'
      : 'Belum tepat. Seret blok untuk mengubah urutannya.');
  };
  const restart = () => {
    setBlocks(shuffle(CODE_BLOCKS));
    setComplete(false);
    setFeedback('');
  };

  return (
    <View style={common.mScreen}>
      <View style={common.mHeader}>
        <TouchableOpacity onPress={onBack} hitSlop={12}>
          <Ionicons name="arrow-back" size={28} color={COLORS.secondary} />
        </TouchableOpacity>
        <Text style={common.mHeaderTitle}>Susun Kode OOP</Text>
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        scrollEnabled={draggingIndex === null}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.instruction}>
          Seret blok kode ke atas atau ke bawah hingga membentuk class Buku yang benar.
        </Text>
        {blocks.map((block, index) => (
          <CodeBlock
            key={block.id}
            block={block}
            index={index}
            active={draggingIndex === index}
            dropTarget={dropIndex === index && draggingIndex !== index}
            onDragStart={startDrag}
            onDragMove={moveDrag}
            onDrop={finishDrag}
          />
        ))}
        {feedback ? (
          <Text style={[styles.feedback, complete && styles.success]}>{feedback}</Text>
        ) : null}
        {complete ? (
          <TouchableOpacity style={styles.secondaryButton} onPress={restart}>
            <Text style={styles.secondaryText}>Coba lagi</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={common.quizButton} onPress={handleCheck}>
            <Text style={common.quizButtonText}>Periksa urutan</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, paddingBottom: 32 },
  instruction: {
    fontFamily: FONTS.sans,
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.text,
    marginBottom: 16,
  },
  block: {
    height: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.white,
    marginBottom: 8,
  },
  blockActive: { backgroundColor: COLORS.yellow, opacity: 0.8 },
  blockTarget: { borderColor: COLORS.blue, borderWidth: 3 },
  blockText: {
    flex: 1,
    fontFamily: 'monospace',
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.ink,
  },
  blockNumber: { fontFamily: FONTS.sansMedium, color: COLORS.muted },
  feedback: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.secondary,
    textAlign: 'center',
    marginVertical: 12,
  },
  success: { color: COLORS.blue },
  secondaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: COLORS.sky,
    marginTop: 12,
  },
  secondaryText: { fontFamily: FONTS.sansMedium, color: COLORS.ink },
});
