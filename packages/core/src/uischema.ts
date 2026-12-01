import type { SubschemaNode, UiRule } from "./types.ts";

/**
 * Applies UISchema rules to a split tree, in one pass, at split time.
 *
 * Keys are node ids (JSON Pointer, `pointer#i` for anyOf/oneOf branches, ""
 * for the root). Rules are render-only: they refine UINodes and node labels
 * and reorder group children, but never touch schemas, data, or validation.
 *
 * Robustness contract: UISchema is raw JSON, so entries are coerced, never
 * trusted. Malformed entries and unknown keys are ignored, so a future rule
 * vocabulary does not break older cores.
 */

/** Coerces one raw UISchema entry into a typed rule; anything else becomes {}. */
export function coerceUiRule(entry: unknown): UiRule {
  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) return {};
  const source = entry as Record<string, unknown>;
  const rule: UiRule = {};
  if (typeof source.widget === "string") rule.widget = source.widget;
  if (typeof source.label === "string") rule.label = source.label;
  if (source.hidden === true) rule.hidden = true;
  if (typeof source.order === "number" && Number.isFinite(source.order)) rule.order = source.order;
  if (typeof source.placeholder === "string") rule.placeholder = source.placeholder;
  if (typeof source.help === "string") rule.help = source.help;
  if (typeof source.classNames === "string") rule.classNames = source.classNames;
  return rule;
}

function applyRule(node: SubschemaNode, rule: UiRule): void {
  if (rule.label !== undefined) {
    node.label = rule.label;
    node.ui.label = rule.label;
  }
  const ui = node.ui;
  if (rule.hidden === true) ui.hidden = true;
  if (rule.classNames !== undefined) ui.classNames = rule.classNames;
  if (ui.kind === "field") {
    if (rule.widget !== undefined) ui.widget = rule.widget;
    if (rule.placeholder !== undefined) ui.placeholder = rule.placeholder;
    if (rule.help !== undefined) ui.help = rule.help;
  }
}

/**
 * Mutates the tree in place. Parent UINodes share their children's UINode
 * objects, so in-place refinement keeps the ui view and the node view in
 * sync; only reordering rebuilds the parent's ui.children array.
 */
export function applyUiSchema(
  tree: SubschemaNode,
  uiSchema: Record<string, unknown> | undefined,
): void {
  if (uiSchema === undefined) return;
  const orderOf = (node: SubschemaNode): number =>
    coerceUiRule(uiSchema[node.id]).order ?? 0;

  const walk = (node: SubschemaNode): void => {
    applyRule(node, coerceUiRule(uiSchema[node.id]));

    for (const child of node.children) walk(child);
    if (node.options !== undefined) for (const option of node.options) walk(option);
    if (node.itemNode !== undefined) walk(node.itemNode);

    // Stable sort by order weight; ties keep schema order. The parent's
    // ui.children shares child UINode objects, so it is rebuilt to match.
    if (node.children.length > 1) {
      const sorted = [...node.children].sort((a, b) => orderOf(a) - orderOf(b));
      if (sorted.some((child, index) => child !== node.children[index])) {
        node.children = sorted;
        if (node.ui.kind === "group") node.ui.children = sorted.map((child) => child.ui);
      }
    }
  };

  walk(tree);
}
