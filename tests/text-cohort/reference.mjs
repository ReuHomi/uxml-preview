// The comparison uses one browser input for all versions. A new dump must
// never change a historical result through directory order.
const EDITOR_REFERENCE = '6000.3.25f1';

export function editorReference(versions, fonts) {
  const advanced = versions?.[EDITOR_REFERENCE];
  if (!advanced) throw new Error(`Missing editor text reference for ${EDITOR_REFERENCE}`);
  const faceInfo = {};
  for (const [name, row] of Object.entries(advanced)) {
    const font = fonts.find(f => name.startsWith(f.id + '-'));
    if (font && row.faceInfo) faceInfo[font.id] = row.faceInfo;
  }
  for (const { id } of fonts) {
    if (!faceInfo[id]) throw new Error(`Missing FaceInfo for ${id} in ${EDITOR_REFERENCE}`);
  }
  return { advanced, faceInfo };
}
