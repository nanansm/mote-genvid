/**
 * Style preset library for the 4-step generate wizard.
 *
 * Each preset defines:
 *   - the chip metadata (icon, label, blurb)
 *   - the photo slots the user fills (label + required flag + helper hint)
 *   - the instruction template that gets sent to nano-banana/edit
 *
 * Custom style has no slot labels — user uploads 2-5 photos free-form and
 * writes the instruction prompt themselves.
 */

export type StylePresetId = 'ootd' | 'beauty' | 'promo' | 'custom';

export interface PhotoSlot {
  label: string;
  hint: string;
  required: boolean;
}

export interface StylePreset {
  id: StylePresetId;
  emoji: string;
  title: string;
  blurb: string;
  slots: PhotoSlot[];
  /**
   * Instruction template — placeholder tokens:
   *   {#1}, {#2}, ... refer to slot positions.
   * This becomes `jobs.prompt` (the instruction sent to nano-banana/edit).
   */
  instructionTemplate: string;
  motionPromptDefault: string;
}

export const STYLE_PRESETS: Record<StylePresetId, StylePreset> = {
  ootd: {
    id: 'ootd',
    emoji: '👗',
    title: 'OOTD',
    blurb: 'Try outfit ke foto kamu',
    slots: [
      {
        label: 'Foto kamu',
        hint: 'Foto wajah + badan, full atau half body. Pakai pose natural.',
        required: true,
      },
      {
        label: 'Outfit yang mau dicoba',
        hint: 'Foto baju/produk fashion. Mannequin atau produk saja juga OK.',
        required: true,
      },
      {
        label: 'Setting / lokasi (opsional)',
        hint: 'Background mau di kafe? Kamar tidur? Studio? Upload ref.',
        required: false,
      },
    ],
    instructionTemplate:
      'Ganti baju/outfit yang dipakai orang di foto pertama dengan outfit yang ada di foto kedua. Pertahankan wajah, identitas, gaya rambut, dan pose orang di foto pertama dengan akurat. Jika ada foto ketiga, ganti background dengan setting di foto ketiga. Hasilkan foto realistis 9:16 untuk konten TikTok.',
    motionPromptDefault:
      'subtle catwalk movement, soft smile, slow camera push-in, cinematic',
  },
  beauty: {
    id: 'beauty',
    emoji: '💄',
    title: 'Beauty',
    blurb: 'Try produk skincare/makeup',
    slots: [
      {
        label: 'Foto wajah kamu',
        hint: 'Close-up wajah, pencahayaan terang, ekspresi natural.',
        required: true,
      },
      {
        label: 'Produk beauty',
        hint: 'Foto produk skincare/makeup yang mau di-feature. Background bersih.',
        required: true,
      },
    ],
    instructionTemplate:
      'Foto orang di gambar pertama sedang memegang atau mengaplikasikan produk yang ada di gambar kedua. Pertahankan identitas wajah, kulit, dan gaya rambut orang dengan akurat. Tampilkan produk dengan jelas di tangan atau dekat wajah. Hasilkan foto realistis 9:16, pencahayaan natural seperti vlog beauty TikTok.',
    motionPromptDefault: 'natural smile, slight head turn, soft camera focus pull',
  },
  promo: {
    id: 'promo',
    emoji: '🛍️',
    title: 'Promo Produk',
    blurb: 'Iklan affiliator',
    slots: [
      {
        label: 'Foto kamu',
        hint: 'Foto half/full body, pose natural seperti lagi review produk.',
        required: true,
      },
      {
        label: 'Produk',
        hint: 'Produk yang mau dipromosikan: gadget, makanan, fashion, dll.',
        required: true,
      },
      {
        label: 'Background (opsional)',
        hint: 'Setting iklan: rumah, kafe, mall, studio, dll.',
        required: false,
      },
    ],
    instructionTemplate:
      'Foto orang di gambar pertama memegang dan memperlihatkan produk yang ada di gambar kedua, seperti seorang affiliator TikTok lagi review produk. Pertahankan identitas wajah orang. Posisikan produk jelas terlihat. Jika ada foto ketiga, gunakan sebagai background. Hasilkan foto realistis 9:16, vibe natural, dan engaging.',
    motionPromptDefault:
      'natural product reveal gesture, friendly smile, slow zoom-in to product',
  },
  custom: {
    id: 'custom',
    emoji: '✍️',
    title: 'Custom',
    blurb: 'Tulis instruksi sendiri',
    slots: [
      { label: 'Foto #1', hint: 'Upload foto referensi pertama.', required: true },
      { label: 'Foto #2', hint: 'Upload foto referensi kedua.', required: true },
      { label: 'Foto #3', hint: 'Opsional — referensi tambahan.', required: false },
      { label: 'Foto #4', hint: 'Opsional — referensi tambahan.', required: false },
      { label: 'Foto #5', hint: 'Opsional — referensi tambahan.', required: false },
    ],
    instructionTemplate:
      'Gabungkan foto-foto referensi sesuai instruksi: ...\n(Contoh: Ganti orang di foto pertama dengan orang di foto kedua. Ubah baju jadi seperti di foto ketiga. Pertahankan setting foto pertama.)',
    motionPromptDefault: 'subtle natural movement, cinematic',
  },
};

export function getPreset(id: StylePresetId): StylePreset {
  return STYLE_PRESETS[id];
}

export const PRESET_ORDER: StylePresetId[] = ['ootd', 'beauty', 'promo', 'custom'];
