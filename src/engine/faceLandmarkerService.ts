import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

export type LandmarkerMode = 'IMAGE' | 'VIDEO';

let landmarkerInstance: FaceLandmarker | null = null;
let currentMode: LandmarkerMode = 'VIDEO';
let initPromise: Promise<FaceLandmarker> | null = null;
let modeSwitchPromise: Promise<void> = Promise.resolve();

async function createLandmarker(mode: LandmarkerMode): Promise<FaceLandmarker> {
  const vision = await FilesetResolver.forVisionTasks('/wasm');
  try {
    return await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: '/models/face_landmarker.task',
        delegate: 'GPU',
      },
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
      runningMode: mode,
      numFaces: 2,
      minFaceDetectionConfidence: 0.45,
      minFacePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  } catch {
    // Fallback to CPU delegate if WebGL/GPU initialization fails in headless environments
    return await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: '/models/face_landmarker.task',
        delegate: 'CPU',
      },
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
      runningMode: mode,
      numFaces: 2,
      minFaceDetectionConfidence: 0.45,
      minFacePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  }
}

export async function getFaceLandmarker(mode: LandmarkerMode): Promise<FaceLandmarker> {
  if (!landmarkerInstance) {
    if (!initPromise) {
      currentMode = mode;
      initPromise = createLandmarker(mode).then((instance) => {
        landmarkerInstance = instance;
        return instance;
      });
    }
    const instance = await initPromise;
    if (currentMode !== mode) {
      modeSwitchPromise = modeSwitchPromise.then(async () => {
        if (currentMode !== mode && landmarkerInstance) {
          await landmarkerInstance.setOptions({ runningMode: mode });
          currentMode = mode;
        }
      });
      await modeSwitchPromise;
    }
    return instance;
  }

  if (currentMode !== mode) {
    modeSwitchPromise = modeSwitchPromise.then(async () => {
      if (currentMode !== mode && landmarkerInstance) {
        await landmarkerInstance.setOptions({ runningMode: mode });
        currentMode = mode;
      }
    });
    await modeSwitchPromise;
  }

  return landmarkerInstance;
}
