export type EmotionKey =
  | 'happy'
  | 'neutral'
  | 'surprised'
  | 'sad'
  | 'angry'
  | 'fearful'
  | 'disgusted';

export type EmotionScores = Record<EmotionKey, number>;

export interface EmotionMeta {
  key: EmotionKey;
  label: string;
  color: string;
  barClass: string;
  description: string;
}

export const EMOTION_LIST: EmotionMeta[] = [
  {
    key: 'happy',
    label: 'Happy',
    color: '#10b981',
    barClass: 'bg-emerald-500',
    description: 'Zygomaticus major & orbicularis oculi activation',
  },
  {
    key: 'neutral',
    label: 'Neutral',
    color: '#94a3b8',
    barClass: 'bg-slate-400',
    description: 'Resting facial musculature baseline',
  },
  {
    key: 'surprised',
    label: 'Surprised',
    color: '#06b6d4',
    barClass: 'bg-cyan-500',
    description: 'Elevated brows, widened eyelids & jaw drop',
  },
  {
    key: 'sad',
    label: 'Sad',
    color: '#3b82f6',
    barClass: 'bg-blue-500',
    description: 'Inner brow elevation & depressed lip corners',
  },
  {
    key: 'angry',
    label: 'Angry',
    color: '#ef4444',
    barClass: 'bg-rose-500',
    description: 'Corrugator brow lowering & compressed lips',
  },
  {
    key: 'fearful',
    label: 'Fearful',
    color: '#f59e0b',
    barClass: 'bg-amber-500',
    description: 'Widened upper lids & horizontal lip stretch',
  },
  {
    key: 'disgusted',
    label: 'Disgusted',
    color: '#84cc16',
    barClass: 'bg-lime-500',
    description: 'Levator labii nose wrinkling & upper lip raise',
  },
];

export const EMOTION_META_MAP: Record<EmotionKey, EmotionMeta> = EMOTION_LIST.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<EmotionKey, EmotionMeta>,
);

export interface ActionUnitScore {
  code: string;
  name: string;
  value: number;
  region: 'Upper Face' | 'Lower Face';
}

export interface HeadPose {
  pitch: number;
  yaw: number;
  roll: number;
}

export interface AffectFrame {
  timestamp: number;
  dominant: EmotionKey;
  confidence: number;
  scores: EmotionScores;
  valence: number;
  arousal: number;
  actionUnits: ActionUnitScore[];
  headPose: HeadPose;
  faceCount: number;
}

export interface TimelinePoint {
  t: number;
  timeLabel: string;
  dominant: EmotionKey;
  scores: EmotionScores;
  valence: number;
  arousal: number;
}

export interface SessionSnapshot {
  id: string;
  timestamp: number;
  sourceLabel: string;
  dominant: EmotionKey;
  confidence: number;
  valence: number;
  arousal: number;
  scores: EmotionScores;
  thumbnailDataUrl: string;
}

export type InputMode = 'webcam' | 'sample' | 'upload';

export interface OverlayOptions {
  showMesh: boolean;
  showContours: boolean;
  showBoundingBox: boolean;
  mirrorVideo: boolean;
}

export interface SamplePortrait {
  id: string;
  label: string;
  expectedEmotion: string;
  src: string;
}
