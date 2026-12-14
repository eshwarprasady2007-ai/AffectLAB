import type { Classifications, Matrix } from '@mediapipe/tasks-vision';
import {
  ActionUnitScore,
  AffectFrame,
  EmotionKey,
  EmotionScores,
  HeadPose,
} from '../types/emotion';

const ZERO_SCORES: EmotionScores = {
  happy: 0,
  neutral: 1,
  surprised: 0,
  sad: 0,
  angry: 0,
  fearful: 0,
  disgusted: 0,
};

function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

function getBlendshapeMap(classifications?: Classifications): Record<string, number> {
  const map: Record<string, number> = {};
  if (!classifications?.categories) return map;
  for (const cat of classifications.categories) {
    map[cat.categoryName] = cat.score;
  }
  return map;
}

function avg(a = 0, b = 0): number {
  return (a + b) * 0.5;
}

export function extractHeadPose(matrix?: Matrix): HeadPose {
  if (!matrix?.data || matrix.data.length < 16) {
    return { pitch: 0, yaw: 0, roll: 0 };
  }
  const m = matrix.data;
  // Row-major / column-major 4x4 rotation extraction
  // MediaPipe face transformation matrix uses column-major ordering
  const r00 = m[0];
  const r10 = m[1];
  const r20 = m[2];
  const r21 = m[6];
  const r22 = m[10];

  const sy = Math.sqrt(r00 * r00 + r10 * r10);
  const singular = sy < 1e-6;

  let pitch: number;
  let yaw: number;
  let roll: number;

  if (!singular) {
    pitch = Math.atan2(r21, r22);
    yaw = Math.atan2(-r20, sy);
    roll = Math.atan2(r10, r00);
  } else {
    pitch = Math.atan2(-m[9], m[5]);
    yaw = Math.atan2(-r20, sy);
    roll = 0;
  }

  const radToDeg = 180 / Math.PI;
  return {
    pitch: Math.round(pitch * radToDeg * 10) / 10,
    yaw: Math.round(yaw * radToDeg * 10) / 10,
    roll: Math.round(roll * radToDeg * 10) / 10,
  };
}

export function classifyFaceAffect(
  blendshapes: Classifications | undefined,
  transformMatrix: Matrix | undefined,
  faceCount: number,
  previousScores: EmotionScores | null,
  smoothingAlpha: number,
): AffectFrame {
  const bs = getBlendshapeMap(blendshapes);

  const smile = avg(bs.mouthSmileLeft, bs.mouthSmileRight);
  const cheekSquint = avg(bs.cheekSquintLeft, bs.cheekSquintRight);
  const eyeSquint = avg(bs.eyeSquintLeft, bs.eyeSquintRight);
  const browDown = avg(bs.browDownLeft, bs.browDownRight);
  const browInnerUp = bs.browInnerUp ?? 0;
  const browOuterUp = avg(bs.browOuterUpLeft, bs.browOuterUpRight);
  const eyeWide = avg(bs.eyeWideLeft, bs.eyeWideRight);
  const jawOpen = bs.jawOpen ?? 0;
  const jawForward = bs.jawForward ?? 0;
  const mouthFrown = avg(bs.mouthFrownLeft, bs.mouthFrownRight);
  const mouthPress = avg(bs.mouthPressLeft, bs.mouthPressRight);
  const mouthStretch = avg(bs.mouthStretchLeft, bs.mouthStretchRight);
  const mouthLowerDown = avg(bs.mouthLowerDownLeft, bs.mouthLowerDownRight);
  const mouthUpperUp = avg(bs.mouthUpperUpLeft, bs.mouthUpperUpRight);
  const noseSneer = avg(bs.noseSneerLeft, bs.noseSneerRight);
  const mouthShrugLower = bs.mouthShrugLower ?? 0;
  const blink = avg(bs.eyeBlinkLeft, bs.eyeBlinkRight);

  // Calibrated FACS Action Unit -> Emotion logits
  const happyRaw = Math.max(
    0,
    smile * 1.75 + cheekSquint * 0.72 + eyeSquint * 0.2 - browDown * 0.55 - mouthFrown * 0.65,
  );
  const surprisedRaw = Math.max(
    0,
    eyeWide * 1.2 +
      browOuterUp * 0.9 +
      browInnerUp * 0.75 +
      jawOpen * 0.95 -
      browDown * 0.75 -
      smile * 0.45 -
      mouthStretch * 0.35,
  );
  const angryRaw = Math.max(
    0,
    browDown * 1.55 +
      mouthPress * 0.65 +
      noseSneer * 0.35 +
      eyeSquint * 0.3 +
      jawForward * 0.35 +
      mouthFrown * 0.25 -
      smile * 0.75 -
      browInnerUp * 0.35,
  );
  const sadRaw = Math.max(
    0,
    browInnerUp * 0.92 +
      mouthFrown * 1.42 +
      mouthLowerDown * 0.42 +
      mouthShrugLower * 0.32 -
      smile * 0.85 -
      eyeWide * 0.3 -
      browDown * 0.2,
  );
  const disgustedRaw = Math.max(
    0,
    noseSneer * 1.5 +
      mouthUpperUp * 0.9 +
      browDown * 0.3 +
      mouthFrown * 0.28 -
      smile * 0.65,
  );
  const fearfulRaw = Math.max(
    0,
    eyeWide * 1.05 +
      browInnerUp * 0.85 +
      mouthStretch * 1.25 +
      jawOpen * 0.4 -
      smile * 0.65 -
      browDown * 0.25,
  );

  const peakActive = Math.max(
    happyRaw,
    surprisedRaw,
    angryRaw,
    sadRaw,
    disgustedRaw,
    fearfulRaw,
  );
  const neutralRaw = Math.max(0.06, 0.68 - peakActive * 0.86);

  const rawMap: EmotionScores = {
    happy: happyRaw,
    neutral: neutralRaw,
    surprised: surprisedRaw,
    sad: sadRaw,
    angry: angryRaw,
    fearful: fearfulRaw,
    disgusted: disgustedRaw,
  };

  // Sharpened softmax normalization
  const temperature = 3.4;
  const exps: Record<EmotionKey, number> = {
    happy: Math.exp(rawMap.happy * temperature),
    neutral: Math.exp(rawMap.neutral * temperature),
    surprised: Math.exp(rawMap.surprised * temperature),
    sad: Math.exp(rawMap.sad * temperature),
    angry: Math.exp(rawMap.angry * temperature),
    fearful: Math.exp(rawMap.fearful * temperature),
    disgusted: Math.exp(rawMap.disgusted * temperature),
  };

  const sumExp =
    exps.happy +
    exps.neutral +
    exps.surprised +
    exps.sad +
    exps.angry +
    exps.fearful +
    exps.disgusted;

  const instantScores: EmotionScores = {
    happy: exps.happy / sumExp,
    neutral: exps.neutral / sumExp,
    surprised: exps.surprised / sumExp,
    sad: exps.sad / sumExp,
    angry: exps.angry / sumExp,
    fearful: exps.fearful / sumExp,
    disgusted: exps.disgusted / sumExp,
  };

  // Exponential moving average smoothing across frames
  const alpha = clamp(smoothingAlpha, 0.08, 1);
  const base = previousScores ?? ZERO_SCORES;
  const scores: EmotionScores = {
    happy: previousScores ? base.happy * (1 - alpha) + instantScores.happy * alpha : instantScores.happy,
    neutral: previousScores ? base.neutral * (1 - alpha) + instantScores.neutral * alpha : instantScores.neutral,
    surprised: previousScores ? base.surprised * (1 - alpha) + instantScores.surprised * alpha : instantScores.surprised,
    sad: previousScores ? base.sad * (1 - alpha) + instantScores.sad * alpha : instantScores.sad,
    angry: previousScores ? base.angry * (1 - alpha) + instantScores.angry * alpha : instantScores.angry,
    fearful: previousScores ? base.fearful * (1 - alpha) + instantScores.fearful * alpha : instantScores.fearful,
    disgusted: previousScores ? base.disgusted * (1 - alpha) + instantScores.disgusted * alpha : instantScores.disgusted,
  };

  let dominant: EmotionKey = 'neutral';
  let confidence = 0;
  for (const key of Object.keys(scores) as EmotionKey[]) {
    if (scores[key] > confidence) {
      confidence = scores[key];
      dominant = key;
    }
  }

  // Russell Circumplex Valence (-1..1) & Arousal (0..1)
  const valence = clamp(
    scores.happy * 0.95 +
      scores.surprised * 0.15 -
      scores.sad * 0.8 -
      scores.angry * 0.85 -
      scores.disgusted * 0.85 -
      scores.fearful * 0.75,
    -1,
    1,
  );

  const arousal = clamp(
    0.16 +
      scores.surprised * 0.82 +
      scores.angry * 0.76 +
      scores.fearful * 0.82 +
      scores.happy * 0.56 +
      scores.disgusted * 0.5 -
      scores.sad * 0.12 -
      scores.neutral * 0.12,
    0,
    1,
  );

  const actionUnits: ActionUnitScore[] = [
    {
      code: 'AU1+2',
      name: 'Brow Raiser',
      value: clamp(Math.max(browInnerUp, browOuterUp)),
      region: 'Upper Face',
    },
    {
      code: 'AU4',
      name: 'Brow Lowerer',
      value: clamp(browDown),
      region: 'Upper Face',
    },
    {
      code: 'AU5',
      name: 'Upper Lid Raiser',
      value: clamp(eyeWide),
      region: 'Upper Face',
    },
    {
      code: 'AU6',
      name: 'Cheek Raiser',
      value: clamp(cheekSquint),
      region: 'Upper Face',
    },
    {
      code: 'AU9',
      name: 'Nose Wrinkler',
      value: clamp(noseSneer),
      region: 'Lower Face',
    },
    {
      code: 'AU12',
      name: 'Lip Corner Puller',
      value: clamp(smile),
      region: 'Lower Face',
    },
    {
      code: 'AU15',
      name: 'Lip Corner Depressor',
      value: clamp(mouthFrown),
      region: 'Lower Face',
    },
    {
      code: 'AU26',
      name: 'Jaw Drop',
      value: clamp(jawOpen),
      region: 'Lower Face',
    },
    {
      code: 'AU45',
      name: 'Eye Closure',
      value: clamp(blink),
      region: 'Upper Face',
    },
  ];

  return {
    timestamp: Date.now(),
    dominant,
    confidence,
    scores,
    valence,
    arousal,
    actionUnits,
    headPose: extractHeadPose(transformMatrix),
    faceCount,
  };
}
