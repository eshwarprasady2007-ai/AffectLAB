import { FaceLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { EmotionKey, EMOTION_META_MAP, OverlayOptions } from '../types/emotion';

interface Connection {
  start: number;
  end: number;
}

function drawConnections(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  connections: Connection[],
  toCanvasX: (nx: number) => number,
  toCanvasY: (ny: number) => number,
  strokeStyle: string,
  lineWidth: number,
) {
  ctx.beginPath();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  for (let i = 0; i < connections.length; i++) {
    const { start, end } = connections[i];
    const p1 = landmarks[start];
    const p2 = landmarks[end];
    if (!p1 || !p2) continue;
    ctx.moveTo(toCanvasX(p1.x), toCanvasY(p1.y));
    ctx.lineTo(toCanvasX(p2.x), toCanvasY(p2.y));
  }
  ctx.stroke();
}

export function renderFaceTelemetryOverlay(
  canvas: HTMLCanvasElement,
  sourceWidth: number,
  sourceHeight: number,
  landmarksList: NormalizedLandmark[][],
  dominantEmotion: EmotionKey | null,
  confidence: number,
  options: OverlayOptions,
) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0 || sourceWidth === 0 || sourceHeight === 0) {
    return;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, rect.width, rect.height);

  if (!landmarksList.length) return;

  // Match CSS object-contain projection
  const scale = Math.min(rect.width / sourceWidth, rect.height / sourceHeight);
  const renderedW = sourceWidth * scale;
  const renderedH = sourceHeight * scale;
  const offsetX = (rect.width - renderedW) * 0.5;
  const offsetY = (rect.height - renderedH) * 0.5;

  const toCanvasX = (nx: number) => {
    const effectiveX = options.mirrorVideo ? 1 - nx : nx;
    return offsetX + effectiveX * renderedW;
  };
  const toCanvasY = (ny: number) => offsetY + ny * renderedH;

  const accentColor = dominantEmotion
    ? EMOTION_META_MAP[dominantEmotion].color
    : '#06b6d4';

  landmarksList.forEach((landmarks, faceIdx) => {
    if (options.showMesh) {
      drawConnections(
        ctx,
        landmarks,
        FaceLandmarker.FACE_LANDMARKS_TESSELATION,
        toCanvasX,
        toCanvasY,
        'rgba(148, 163, 184, 0.16)',
        0.65,
      );
    }

    if (options.showContours) {
      drawConnections(
        ctx,
        landmarks,
        FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,
        toCanvasX,
        toCanvasY,
        'rgba(148, 163, 184, 0.42)',
        1.1,
      );
      drawConnections(
        ctx,
        landmarks,
        FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW,
        toCanvasX,
        toCanvasY,
        'rgba(34, 211, 238, 0.78)',
        1.35,
      );
      drawConnections(
        ctx,
        landmarks,
        FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW,
        toCanvasX,
        toCanvasY,
        'rgba(34, 211, 238, 0.78)',
        1.35,
      );
      drawConnections(
        ctx,
        landmarks,
        FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,
        toCanvasX,
        toCanvasY,
        'rgba(34, 211, 238, 0.85)',
        1.25,
      );
      drawConnections(
        ctx,
        landmarks,
        FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
        toCanvasX,
        toCanvasY,
        'rgba(34, 211, 238, 0.85)',
        1.25,
      );
      drawConnections(
        ctx,
        landmarks,
        FaceLandmarker.FACE_LANDMARKS_LEFT_IRIS,
        toCanvasX,
        toCanvasY,
        accentColor,
        1.4,
      );
      drawConnections(
        ctx,
        landmarks,
        FaceLandmarker.FACE_LANDMARKS_RIGHT_IRIS,
        toCanvasX,
        toCanvasY,
        accentColor,
        1.4,
      );
      drawConnections(
        ctx,
        landmarks,
        FaceLandmarker.FACE_LANDMARKS_LIPS,
        toCanvasX,
        toCanvasY,
        accentColor,
        1.4,
      );
    }

    if (options.showBoundingBox) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      for (let i = 0; i < landmarks.length; i++) {
        const cx = toCanvasX(landmarks[i].x);
        const cy = toCanvasY(landmarks[i].y);
        if (cx < minX) minX = cx;
        if (cy < minY) minY = cy;
        if (cx > maxX) maxX = cx;
        if (cy > maxY) maxY = cy;
      }

      const pad = 14;
      const x1 = minX - pad;
      const y1 = minY - pad;
      const x2 = maxX + pad;
      const y2 = maxY + pad;
      const corner = Math.min(20, (x2 - x1) * 0.16, (y2 - y1) * 0.16);

      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(x1, y1 + corner);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1 + corner, y1);
      // Top-right
      ctx.moveTo(x2 - corner, y1);
      ctx.lineTo(x2, y1);
      ctx.lineTo(x2, y1 + corner);
      // Bottom-right
      ctx.moveTo(x2, y2 - corner);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2 - corner, y2);
      // Bottom-left
      ctx.moveTo(x1 + corner, y2);
      ctx.lineTo(x1, y2);
      ctx.lineTo(x1, y2 - corner);
      ctx.stroke();

      // Subtle hairline bounding frame
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.14)';
      ctx.lineWidth = 0.75;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

      if (faceIdx === 0 && dominantEmotion) {
        const label = `${EMOTION_META_MAP[dominantEmotion].label.toUpperCase()} ${(
          confidence * 100
        ).toFixed(1)}%`;
        ctx.font = '500 11px "IBM Plex Mono", monospace';
        const textWidth = ctx.measureText(label).width;
        const boxW = textWidth + 14;
        const boxH = 22;
        const labelY = Math.max(8, y1 - boxH - 6);

        ctx.fillStyle = 'rgba(7, 9, 14, 0.84)';
        ctx.fillRect(x1, labelY, boxW, boxH);
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 1;
        ctx.strokeRect(x1, labelY, boxW, boxH);

        ctx.fillStyle = '#f8fafc';
        ctx.fillText(label, x1 + 7, labelY + 15);
      }
    }
  });
}
