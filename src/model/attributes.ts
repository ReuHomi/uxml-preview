import { decodeEntities } from '../parser/entities';
import type { ElementNode } from './types';

/**
 * An attribute exactly as the file wrote it, XML entities included. Undefined when it is absent.
 * The first one wins if malformed input repeats a name.
 */
export function rawAttribute(node: ElementNode, name: string): string | undefined {
  return node.attributes.find((a) => a.name === name)?.value;
}

/** The text an attribute stands for. The model keeps the raw text so that the file round-trips. */
export function decodedAttribute(node: ElementNode, name: string): string | undefined {
  const value = rawAttribute(node, name);
  return value === undefined ? undefined : decodeEntities(value);
}
