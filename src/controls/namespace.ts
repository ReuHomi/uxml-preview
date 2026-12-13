import type { ElementNode, UxmlDocument, Warning } from '../model/types';
import { decodeEntities } from '../parser/entities';
import { isNonVisual, supportedControlNames } from './registry';

const unity = 'UnityEngine.UIElements';
const controls = new Set(supportedControlNames());

/** Use the same runtime type for selectors, measurement and paint. Keep source IDs
 * and share unchanged branches. See 6000.7.0f1/m2/namespace-*.json. */
export function resolveNamespaces(doc: UxmlDocument, warnings: Warning[]): UxmlDocument {
  function visit(node: ElementNode, inherited: ReadonlyMap<string, string>): ElementNode {
    // An imported file has its own namespace scope. An Instance child moved into a
    // template keeps the scope of the file it is written in (m2/g-slot-ns-*.json).
    let bindings: Map<string, string> | undefined = node.derived
      ? new Map()
      : node.namespaceScope
        ? new Map(Object.entries(node.namespaceScope))
        : undefined;
    for (const attr of node.attributes) {
      if (attr.name === 'xmlns' || attr.name.startsWith('xmlns:')) {
        bindings ??= new Map(inherited);
        bindings.set(attr.name.slice(6), decodeEntities(attr.value));
      }
    }
    const scope = bindings ?? inherited;
    const { prefix, local } = node.name;
    const ns = scope.get(prefix ?? '');
    let result = node;
    if (node !== doc.root && !node.derived && !isNonVisual(node)) {
      if (!prefix && !ns && local.startsWith(unity + '.')) {
        const type = local.slice(unity.length + 1);
        if (controls.has(type)) result = { ...node, name: { prefix: null, local: type } };
      } else if (ns && ns !== unity && ns !== 'UnityEditor.UIElements' && controls.has(local)) {
        // A foreign name can collide with a built-in. Keep the existing fallback
        // for project-specific controls such as MyGame.UI.HealthBar.
        const type = ns + '.' + local;
        const text = "Unknown type: '" + type + "'";
        warnings.push({
          kind: 'unsupported-control', node: node.id, reason: 'not-rendered',
          ...(node.sourceDocument && { sourceDocument: node.sourceDocument }),
          subject: { kind: 'control', type },
          message: text + '. The preview draws a diagnostic Label.',
        });
        result = {
          ...node, name: { prefix: null, local: 'Label' },
          attributes: [{ name: 'text', value: text.replaceAll('&', '&amp;'), span: node.spans.openTag }],
        };
      }
    }
    const children = node.children.map(child => visit(child, scope));
    return children.some((child, i) => child !== node.children[i]) ? { ...result, children } : result;
  }
  const root = visit(doc.root, new Map());
  return root === doc.root ? doc : { ...doc, root };
}
