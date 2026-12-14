import {
  Camera,
  Eye,
  Grid,
  Image as ImageIcon,
  Pause,
  Play,
  ScanFace,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionUnitsMatrix } from './components/ActionUnitsMatrix';
import { AffectTimelineChart } from './components/AffectTimelineChart';
import { CircumplexRadar } from './components/CircumplexRadar';
import { EmotionSpectrumPanel } from './components/EmotionSpectrumPanel';
import { SessionLogPanel } from './components/SessionLogPanel';
import { TopBar } from './components/TopBar';
import { renderFaceTelemetryOverlay } from './engine/canvasRenderer';
import { classifyFaceAffect } from './engine/emotionClassifier';
import { getFaceLandmarker } from './engine/faceLandmarkerService';
import {
  AffectFrame,
  EMOTION_META_MAP,
  EmotionScores,
  InputMode,
  OverlayOptions,
  SamplePortrait,
  SessionSnapshot,
  TimelinePoint,
} from './types/emotion';

const SAMPLE_PORTRAITS: SamplePortrait[] = [
  {
    id: 'happy',
    label: 'Joyful Smile',
    expectedEmotion: 'Happy',
    src: '/src/assets/images/sample_portrait_happy_1797233147269.jpg',
  },
  {
    id: 'surprised',
    label: 'Astonished',
    expectedEmotion: 'Surprised',
    src: '/src/assets/images/sample_portrait_surprised_1797233147588.jpg',
  },
  {
    id: 'angry',
    label: 'Stern / Furrowed',
    expectedEmotion: 'Angry',
    src: '/src/assets/images/sample_portrait_angry_1797233149257.jpg',
  },
  {
    id: 'neutral',
    label: 'Calm Baseline',
    expectedEmotion: 'Neutral',
    src: '/src/assets/images/sample_portrait_neutral_1797233147696.jpg',
  },
];

const SNAPSHOT_STORAGE_KEY = 'affectlab_snapshots_v1';

function loadStoredSnapshots(): SessionSnapshot[] {
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [inputMode, setInputMode] = useState<InputMode>('sample');
  const [selectedSampleId, setSelectedSampleId] = useState<string>(SAMPLE_PORTRAITS[0].id);
  const [uploadedMedia, setUploadedMedia] = useState<{
    url: string;
    kind: 'image' | 'video';
    name: string;
  } | null>(null);

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(true);
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [smoothing, setSmoothing] = useState(0.35);
  const [overlays, setOverlays] = useState<OverlayOptions>({
    showMesh: true,
    showContours: true,
    showBoundingBox: true,
    mirrorVideo: true,
  });

  const [affect, setAffect] = useState<AffectFrame | null>(null);
  const [status, setStatus] = useState<
    'standby' | 'loading' | 'tracking' | 'no-face' | 'analyzed' | 'error'
  >('loading');
  const [fps, setFps] = useState(0);
  const [history, setHistory] = useState<TimelinePoint[]>([]);
  const [snapshots, setSnapshots] = useState<SessionSnapshot[]>(() => loadStoredSnapshots());

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const previousScoresRef = useRef<EmotionScores | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastTimelinePushRef = useRef<number>(0);
  const frameTimestampsRef = useRef<number[]>([]);
  const lastLandmarksRef = useRef<{
    landmarks: Parameters<typeof renderFaceTelemetryOverlay>[3];
    width: number;
    height: number;
    dominant: AffectFrame['dominant'] | null;
    confidence: number;
  } | null>(null);

  // Sync snapshots to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshots));
    } catch {
      // Ignore storage quota errors
    }
  }, [snapshots]);

  // Pre-warm FaceLandmarker on initial mount
  useEffect(() => {
    let cancelled = false;
    setIsModelLoading(true);
    setStatus('loading');
    getFaceLandmarker('IMAGE')
      .then(() => {
        if (!cancelled) {
          setIsModelLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setIsModelLoading(false);
          setStatus('error');
          setErrorMessage(
            err instanceof Error
              ? `Vision engine failed to initialize: ${err.message}`
              : 'Vision engine failed to initialize.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stopCameraStream = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setFps(0);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  // Helper to redraw latest overlay (for resize or overlay toggle in static image mode)
  const redrawCurrentOverlay = useCallback(() => {
    const canvas = canvasRef.current;
    const cached = lastLandmarksRef.current;
    if (!canvas) return;
    if (!cached) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    renderFaceTelemetryOverlay(
      canvas,
      cached.width,
      cached.height,
      cached.landmarks,
      cached.dominant,
      cached.confidence,
      {
        ...overlays,
        mirrorVideo: inputMode === 'webcam' ? overlays.mirrorVideo : false,
      },
    );
  }, [overlays, inputMode]);

  useEffect(() => {
    redrawCurrentOverlay();
  }, [redrawCurrentOverlay]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() => {
      redrawCurrentOverlay();
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [redrawCurrentOverlay]);

  // Analyze a static image (Sample Portrait or Uploaded Photo)
  const analyzeStaticImage = useCallback(async () => {
    const img = imageRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas || !img.complete || img.naturalWidth === 0) return;

    try {
      setErrorMessage(null);
      setStatus('loading');
      const landmarker = await getFaceLandmarker('IMAGE');
      setIsModelLoading(false);

      const result = landmarker.detect(img);
      const faceCount = result.faceLandmarks.length;

      if (faceCount === 0) {
        previousScoresRef.current = null;
        lastLandmarksRef.current = null;
        setAffect(null);
        setStatus('no-face');
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }

      const frame = classifyFaceAffect(
        result.faceBlendshapes?.[0],
        result.facialTransformationMatrixes?.[0],
        faceCount,
        null,
        1,
      );

      previousScoresRef.current = frame.scores;
      lastLandmarksRef.current = {
        landmarks: result.faceLandmarks,
        width: img.naturalWidth,
        height: img.naturalHeight,
        dominant: frame.dominant,
        confidence: frame.confidence,
      };

      setAffect(frame);
      setStatus('analyzed');

      renderFaceTelemetryOverlay(
        canvas,
        img.naturalWidth,
        img.naturalHeight,
        result.faceLandmarks,
        frame.dominant,
        frame.confidence,
        {
          ...overlays,
          mirrorVideo: false,
        },
      );
    } catch (err) {
      setStatus('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to analyze portrait image.',
      );
    }
  }, [overlays]);

  // Video / Webcam real-time tracking loop
  const runVideoDetectionLoop = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    try {
      const landmarker = await getFaceLandmarker('VIDEO');
      setIsModelLoading(false);

      const tick = () => {
        const vid = videoRef.current;
        const cvs = canvasRef.current;
        if (!vid || !cvs) return;

        const isActiveSource =
          (inputMode === 'webcam' && streamRef.current !== null) ||
          (inputMode === 'upload' && uploadedMedia?.kind === 'video');

        if (!isActiveSource) return;

        if (vid.readyState >= 2 && !vid.paused && !vid.ended) {
          if (vid.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = vid.currentTime;
            const nowMs = performance.now();
            const result = landmarker.detectForVideo(vid, nowMs);

            // Compute actual detection FPS
            frameTimestampsRef.current.push(nowMs);
            while (
              frameTimestampsRef.current.length > 0 &&
              nowMs - frameTimestampsRef.current[0] > 1000
            ) {
              frameTimestampsRef.current.shift();
            }
            setFps(frameTimestampsRef.current.length);

            const faceCount = result.faceLandmarks.length;
            if (faceCount > 0) {
              const frame = classifyFaceAffect(
                result.faceBlendshapes?.[0],
                result.facialTransformationMatrixes?.[0],
                faceCount,
                previousScoresRef.current,
                smoothing,
              );
              previousScoresRef.current = frame.scores;
              lastLandmarksRef.current = {
                landmarks: result.faceLandmarks,
                width: vid.videoWidth,
                height: vid.videoHeight,
                dominant: frame.dominant,
                confidence: frame.confidence,
              };

              setAffect(frame);
              setStatus('tracking');

              renderFaceTelemetryOverlay(
                cvs,
                vid.videoWidth,
                vid.videoHeight,
                result.faceLandmarks,
                frame.dominant,
                frame.confidence,
                {
                  ...overlays,
                  mirrorVideo: inputMode === 'webcam' ? overlays.mirrorVideo : false,
                },
              );

              if (nowMs - lastTimelinePushRef.current >= 220) {
                lastTimelinePushRef.current = nowMs;
                const timeLabel = new Date().toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                });
                setHistory((prev) => [
                  ...prev.slice(-59),
                  {
                    t: Date.now(),
                    timeLabel,
                    dominant: frame.dominant,
                    scores: frame.scores,
                    valence: frame.valence,
                    arousal: frame.arousal,
                  },
                ]);
              }
            } else {
              lastLandmarksRef.current = null;
              setAffect(null);
              setStatus('no-face');
              const ctx = cvs.getContext('2d');
              ctx?.clearRect(0, 0, cvs.width, cvs.height);
            }
          }
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      setStatus('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to start video detection pipeline.',
      );
    }
  }, [inputMode, uploadedMedia, overlays, smoothing]);

  // Restart loop when smoothing/overlays change during active video
  useEffect(() => {
    const isVideoMode =
      (inputMode === 'webcam' && isCameraActive) ||
      (inputMode === 'upload' && uploadedMedia?.kind === 'video');

    if (isVideoMode) {
      runVideoDetectionLoop();
      return () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      };
    }
  }, [inputMode, isCameraActive, uploadedMedia, runVideoDetectionLoop]);

  const startWebcam = useCallback(async () => {
    setErrorMessage(null);
    setInputMode('webcam');
    previousScoresRef.current = null;
    lastVideoTimeRef.current = -1;

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setErrorMessage('Camera API is not supported in this browser context.');
      return;
    }

    try {
      setStatus('loading');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsCameraActive(true);
      setIsVideoPlaying(true);
    } catch (err) {
      setIsCameraActive(false);
      setStatus('error');
      const message =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access or use Sample Portraits / Upload Media.'
          : 'No active camera device was detected. Try Sample Portraits or Upload Media.';
      setErrorMessage(message);
    }
  }, []);

  const handleToggleCamera = useCallback(() => {
    if (isCameraActive) {
      stopCameraStream();
      setStatus('standby');
      setAffect(null);
      lastLandmarksRef.current = null;
      const cvs = canvasRef.current;
      cvs?.getContext('2d')?.clearRect(0, 0, cvs.width, cvs.height);
    } else {
      startWebcam();
    }
  }, [isCameraActive, startWebcam, stopCameraStream]);

  const handleModeSwitch = (mode: InputMode) => {
    if (mode === inputMode) return;
    setErrorMessage(null);
    previousScoresRef.current = null;
    lastLandmarksRef.current = null;

    if (mode !== 'webcam' && isCameraActive) {
      stopCameraStream();
    }

    setInputMode(mode);
    if (mode === 'webcam') {
      startWebcam();
    } else if (mode === 'upload' && !uploadedMedia) {
      setAffect(null);
      setStatus('standby');
      const cvs = canvasRef.current;
      cvs?.getContext('2d')?.clearRect(0, 0, cvs.width, cvs.height);
    }
  };

  const handleFileSelected = (file: File) => {
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isImage) {
      setErrorMessage('Please select a valid image (PNG, JPG, WebP) or video (MP4, WebM) file.');
      return;
    }

    if (uploadedMedia?.url) {
      URL.revokeObjectURL(uploadedMedia.url);
    }
    if (isCameraActive) {
      stopCameraStream();
    }

    const url = URL.createObjectURL(file);
    previousScoresRef.current = null;
    lastVideoTimeRef.current = -1;
    setErrorMessage(null);
    setInputMode('upload');
    setIsVideoPlaying(true);
    setUploadedMedia({
      url,
      kind: isVideo ? 'video' : 'image',
      name: file.name,
    });
  };

  const handleCaptureSnapshot = () => {
    if (!affect) return;

    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 320;
    thumbCanvas.height = 240;
    const ctx = thumbCanvas.getContext('2d');
    let thumbnailDataUrl = '';

    if (ctx) {
      const sourceEl =
        inputMode === 'webcam' || (inputMode === 'upload' && uploadedMedia?.kind === 'video')
          ? videoRef.current
          : imageRef.current;

      if (sourceEl) {
        const srcW =
          sourceEl instanceof HTMLVideoElement ? sourceEl.videoWidth : sourceEl.naturalWidth;
        const srcH =
          sourceEl instanceof HTMLVideoElement ? sourceEl.videoHeight : sourceEl.naturalHeight;

        if (srcW > 0 && srcH > 0) {
          // Cover crop to 4:3 thumbnail
          const scale = Math.max(320 / srcW, 240 / srcH);
          const drawW = srcW * scale;
          const drawH = srcH * scale;
          const dx = (320 - drawW) * 0.5;
          const dy = (240 - drawH) * 0.5;

          ctx.save();
          if (inputMode === 'webcam' && overlays.mirrorVideo) {
            ctx.translate(320, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(sourceEl, dx, dy, drawW, drawH);
          ctx.restore();
          thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.84);
        }
      }
    }

    const sourceLabel =
      inputMode === 'webcam'
        ? 'Live Webcam'
        : inputMode === 'sample'
          ? SAMPLE_PORTRAITS.find((s) => s.id === selectedSampleId)?.label ?? 'Sample'
          : uploadedMedia?.name ?? 'Uploaded Media';

    const entry: SessionSnapshot = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      sourceLabel,
      dominant: affect.dominant,
      confidence: affect.confidence,
      valence: affect.valence,
      arousal: affect.arousal,
      scores: affect.scores,
      thumbnailDataUrl,
    };

    setSnapshots((prev) => [entry, ...prev].slice(0, 24));
  };

  const handleExportCsv = () => {
    if (snapshots.length === 0) return;
    const headers = [
      'timestamp',
      'source',
      'dominant_emotion',
      'confidence',
      'valence',
      'arousal',
      'happy',
      'neutral',
      'surprised',
      'sad',
      'angry',
      'fearful',
      'disgusted',
    ];
    const rows = snapshots.map((s) => [
      new Date(s.timestamp).toISOString(),
      `"${s.sourceLabel.replace(/"/g, '""')}"`,
      s.dominant,
      s.confidence.toFixed(4),
      s.valence.toFixed(4),
      s.arousal.toFixed(4),
      s.scores.happy.toFixed(4),
      s.scores.neutral.toFixed(4),
      s.scores.surprised.toFixed(4),
      s.scores.sad.toFixed(4),
      s.scores.angry.toFixed(4),
      s.scores.fearful.toFixed(4),
      s.scores.disgusted.toFixed(4),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `affectlab-session-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    if (snapshots.length === 0) return;
    const payload = snapshots.map(({ thumbnailDataUrl: _omit, ...rest }) => rest);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `affectlab-session-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeSample =
    SAMPLE_PORTRAITS.find((s) => s.id === selectedSampleId) ?? SAMPLE_PORTRAITS[0];

  const isVideoView =
    inputMode === 'webcam' ||
    (inputMode === 'upload' && uploadedMedia?.kind === 'video');

  const activeImageSrc =
    inputMode === 'sample'
      ? activeSample.src
      : inputMode === 'upload' && uploadedMedia?.kind === 'image'
        ? uploadedMedia.url
        : null;

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100">
      <TopBar
        isCameraActive={isCameraActive}
        isModelLoading={isModelLoading}
        onToggleCamera={handleToggleCamera}
      />

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
        {/* Workspace Toolbar */}
        <section
          aria-label="Detection controls"
          className="flex flex-wrap items-center justify-between gap-4 border border-slate-800 bg-[#0b0f17] px-4 py-3"
        >
          {/* Input Source Segmented Control */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="Input source"
              className="inline-flex items-center border border-slate-800 bg-[#07090e] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'webcam'}
                onClick={() => handleModeSwitch('webcam')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'webcam'
                    ? 'bg-slate-800 text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Live Webcam</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'sample'}
                onClick={() => handleModeSwitch('sample')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'sample'
                    ? 'bg-slate-800 text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sample Portraits</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'upload'}
                onClick={() => handleModeSwitch('upload')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'upload'
                    ? 'bg-slate-800 text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload Media</span>
              </button>
            </div>

            {inputMode === 'upload' && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{uploadedMedia ? 'Change File' : 'Choose Image or Video'}</span>
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileSelected(file);
                e.target.value = '';
              }}
            />
          </div>

          {/* Overlay, Smoothing & Capture Controls */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setOverlays((prev) => ({ ...prev, showMesh: !prev.showMesh }))
                }
                aria-pressed={overlays.showMesh}
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  overlays.showMesh
                    ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300'
                    : 'border-slate-800 bg-[#07090e] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Grid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mesh</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setOverlays((prev) => ({ ...prev, showContours: !prev.showContours }))
                }
                aria-pressed={overlays.showContours}
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  overlays.showContours
                    ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300'
                    : 'border-slate-800 bg-[#07090e] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Contours</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setOverlays((prev) => ({
                    ...prev,
                    showBoundingBox: !prev.showBoundingBox,
                  }))
                }
                aria-pressed={overlays.showBoundingBox}
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  overlays.showBoundingBox
                    ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300'
                    : 'border-slate-800 bg-[#07090e] text-slate-400 hover:text-slate-200'
                }`}
              >
                <ScanFace className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Frame</span>
              </button>
              {inputMode === 'webcam' && (
                <button
                  type="button"
                  onClick={() =>
                    setOverlays((prev) => ({
                      ...prev,
                      mirrorVideo: !prev.mirrorVideo,
                    }))
                  }
                  aria-pressed={overlays.mirrorVideo}
                  className={`border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    overlays.mirrorVideo
                      ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300'
                      : 'border-slate-800 bg-[#07090e] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Mirror
                </button>
              )}
            </div>

            {/* Temporal Smoothing Slider (active for video streams) */}
            <label className="hidden sm:flex items-center gap-2 border-l border-slate-800 pl-3 text-xs text-slate-400">
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span className="whitespace-nowrap">Responsiveness</span>
              <input
                type="range"
                min={0.15}
                max={0.9}
                step={0.05}
                value={smoothing}
                onChange={(e) => setSmoothing(parseFloat(e.target.value))}
                className="telemetry-slider w-20"
                aria-label="Temporal responsiveness"
              />
              <span className="w-8 font-mono text-xs tabular-nums text-slate-300">
                {smoothing.toFixed(2)}
              </span>
            </label>

            <button
              type="button"
              onClick={handleCaptureSnapshot}
              disabled={!affect}
              className="border border-slate-700 bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-800 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              Capture Snapshot
            </button>
          </div>
        </section>

        {/* Primary Split Console: Viewport (Left) + Telemetry Console (Right) */}
        <section
          id="monitor"
          className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch"
        >
          {/* Left Vision Viewport */}
          <div className="flex flex-col gap-3 lg:col-span-8">
            <div
              ref={stageRef}
              className="relative flex min-h-[380px] flex-1 items-center justify-center overflow-hidden border border-slate-800 bg-[#05070b] sm:min-h-[460px] lg:min-h-[510px]"
            >
              {/* Video Element (Webcam or Uploaded Video) */}
              <video
                ref={videoRef}
                playsInline
                muted
                loop={inputMode === 'upload'}
                src={
                  inputMode === 'upload' && uploadedMedia?.kind === 'video'
                    ? uploadedMedia.url
                    : undefined
                }
                onLoadedData={() => {
                  if (inputMode === 'upload' && uploadedMedia?.kind === 'video') {
                    videoRef.current?.play().catch(() => {});
                  }
                }}
                className={`h-full w-full object-contain ${
                  isVideoView && (isCameraActive || uploadedMedia?.kind === 'video')
                    ? 'block'
                    : 'hidden'
                } ${inputMode === 'webcam' && overlays.mirrorVideo ? '-scale-x-100' : ''}`}
              />

              {/* Static Image Element (Sample Portrait or Uploaded Photo) */}
              {activeImageSrc && (
                <img
                  ref={imageRef}
                  src={activeImageSrc}
                  alt={
                    inputMode === 'sample'
                      ? `${activeSample.label} sample portrait`
                      : uploadedMedia?.name ?? 'Uploaded portrait'
                  }
                  referrerPolicy="no-referrer"
                  onLoad={analyzeStaticImage}
                  className="h-full max-h-[520px] w-full object-contain"
                />
              )}

              {/* Synchronized Telemetry Canvas */}
              <canvas
                ref={canvasRef}
                className="pointer-events-none absolute inset-0 h-full w-full"
              />

              {/* Webcam Standby / Error Overlay */}
              {inputMode === 'webcam' && !isCameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07090e]/95 px-6 text-center">
                  <Camera className="h-9 w-9 text-slate-500" aria-hidden="true" />
                  <h1 className="mt-3 text-lg font-semibold text-slate-100">
                    {errorMessage ? 'Camera Access Needed' : 'Live Webcam Ready'}
                  </h1>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                    {errorMessage ??
                      'Enable your webcam to run 478-point facial landmark tracking and emotion inference in real time directly in your browser.'}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={startWebcam}
                      className="bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
                    >
                      Enable Webcam
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeSwitch('sample')}
                      className="border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      Try Sample Portraits
                    </button>
                  </div>
                </div>
              )}

              {/* Upload Dropzone Empty State */}
              {inputMode === 'upload' && !uploadedMedia && (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleFileSelected(file);
                  }}
                  className="absolute inset-0 flex flex-col items-center justify-center bg-[#07090e] px-6 text-center"
                >
                  <Upload className="h-9 w-9 text-slate-500" aria-hidden="true" />
                  <h2 className="mt-3 text-base font-semibold text-slate-100">
                    Drop an image or video to analyze
                  </h2>
                  <p className="mt-1 max-w-md text-xs text-slate-400">
                    Supports JPG, PNG, WebP photos and MP4 or WebM videos. All inference runs locally on your device.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-4 bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
                  >
                    Select Media File
                  </button>
                </div>
              )}

              {/* Video Play/Pause control for uploaded video */}
              {inputMode === 'upload' && uploadedMedia?.kind === 'video' && (
                <button
                  type="button"
                  onClick={() => {
                    const vid = videoRef.current;
                    if (!vid) return;
                    if (vid.paused) {
                      vid.play().catch(() => {});
                      setIsVideoPlaying(true);
                    } else {
                      vid.pause();
                      setIsVideoPlaying(false);
                    }
                  }}
                  className="absolute top-3 right-3 inline-flex items-center gap-1.5 border border-slate-700 bg-[#07090e]/85 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-800 transition-colors"
                >
                  {isVideoPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Play</span>
                    </>
                  )}
                </button>
              )}

              {/* Bottom Contrast Scrim HUD */}
              {affect && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 py-3">
                  <div className="flex items-baseline gap-3">
                    <span
                      className="h-2.5 w-2.5 shrink-0"
                      style={{ backgroundColor: EMOTION_META_MAP[affect.dominant].color }}
                    />
                    <span className="text-base font-semibold text-slate-50">
                      {EMOTION_META_MAP[affect.dominant].label}
                    </span>
                    <span className="font-mono text-sm tabular-nums text-slate-200">
                      {(affect.confidence * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="hidden sm:flex items-center gap-2 font-mono text-xs tabular-nums text-slate-300">
                    <span>478 Landmarks</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span>
                      V {affect.valence >= 0 ? '+' : ''}
                      {affect.valence.toFixed(2)}
                    </span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span>A {affect.arousal.toFixed(2)}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Sample Portrait Switcher Strip */}
            {inputMode === 'sample' && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {SAMPLE_PORTRAITS.map((sample) => {
                  const selected = sample.id === selectedSampleId;
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => setSelectedSampleId(sample.id)}
                      className={`group flex items-center gap-3 border p-2 text-left transition-colors ${
                        selected
                          ? 'border-cyan-500/70 bg-slate-900'
                          : 'border-slate-800 bg-[#0b0f17] hover:border-slate-700'
                      }`}
                    >
                      <img
                        src={sample.src}
                        alt={sample.label}
                        referrerPolicy="no-referrer"
                        className="h-11 w-14 shrink-0 object-cover bg-slate-950"
                      />
                      <div className="min-w-0">
                        <div
                          className={`truncate text-xs font-semibold ${
                            selected ? 'text-slate-50' : 'text-slate-300 group-hover:text-slate-100'
                          }`}
                        >
                          {sample.label}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {sample.expectedEmotion}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {errorMessage && inputMode !== 'webcam' && (
              <div
                role="alert"
                className="border border-rose-900/60 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200"
              >
                {errorMessage}
              </div>
            )}
          </div>

          {/* Right Live Telemetry Console */}
          <div className="lg:col-span-4">
            <EmotionSpectrumPanel affect={affect} status={status} fps={fps} />
          </div>
        </section>

        {/* Secondary Telemetry Row: Timeline (Left) + Circumplex (Right) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <AffectTimelineChart
              history={history}
              onClearHistory={() => setHistory([])}
            />
          </div>
          <div className="lg:col-span-4">
            <CircumplexRadar
              valence={affect?.valence ?? 0}
              arousal={affect?.arousal ?? 0.2}
              hasFace={Boolean(affect)}
              history={history}
            />
          </div>
        </div>

        {/* FACS Action Units Matrix */}
        <ActionUnitsMatrix actionUnits={affect?.actionUnits ?? []} />

        {/* Session Snapshots & Export */}
        <SessionLogPanel
          snapshots={snapshots}
          onDeleteSnapshot={(id) =>
            setSnapshots((prev) => prev.filter((item) => item.id !== id))
          }
          onClearAll={() => setSnapshots([])}
          onExportCsv={handleExportCsv}
          onExportJson={handleExportJson}
        />
      </main>
    </div>
  );
}
