import { EDITOR_DEFAULT_FACE_INFO, type FaceInfo } from '../../src/index';
import type { ResolveFont } from '../../src/render/fonts';

/**
 * Purpose: replay the Unity 6000.3.25f1 / 6000.0.40f1 runtime panel after the 6.7 switch (PR #30).
 *   The old runtime panel drew text with the Standard generator and NotInter-Regular,
 *   whose FaceInfo is Inter's (tests/layout/unity/<version>/probe-panel/*.json unityTextGenerator, fontDefinition).
 *   The golden harness replays it the same way (tests/golden/harness.ts, 'runtime-6.3').
 * Deps/Effects: USS on :root, so an element's own -unity-text-generator still wins, as on the old panel.
 */
export const RUNTIME_63_USS =
  ':root { -unity-text-generator: standard; -unity-font-definition: url("project://database/Assets/Fonts/NotInter-Regular.ttf"); }\n';
export const runtime63Font: ResolveFont = () => ({ family: 'NotInter-Regular', faceInfo: EDITOR_DEFAULT_FACE_INFO });

// The 6.3 editor used the ascent-to-descent span for Advanced line advance.
export function advanced63(face: FaceInfo): FaceInfo {
  return { ...face, lineHeight: face.ascentLine - face.descentLine };
}
