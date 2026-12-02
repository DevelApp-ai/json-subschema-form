import type { WidgetRegistry } from "./types.ts";
import TextWidget from "./widgets/TextWidget.svelte";
import NumberWidget from "./widgets/NumberWidget.svelte";
import CheckboxWidget from "./widgets/CheckboxWidget.svelte";
import SelectWidget from "./widgets/SelectWidget.svelte";
import GroupWidget from "./widgets/GroupWidget.svelte";
import OptionsWidget from "./widgets/OptionsWidget.svelte";
import ArrayWidget from "./widgets/ArrayWidget.svelte";

/**
 * The default widget registry, mirroring the TS adapters'
 * DefaultRenderObjects: unstyled semantic markup over the jsf-* classes.
 * Consumers override entries through JsfForm's `widgets` prop.
 */
export const defaultWidgets: WidgetRegistry = {
  text: TextWidget,
  number: NumberWidget,
  checkbox: CheckboxWidget,
  select: SelectWidget,
  group: GroupWidget,
  options: OptionsWidget,
  array: ArrayWidget,
};

export {
  TextWidget,
  NumberWidget,
  CheckboxWidget,
  SelectWidget,
  GroupWidget,
  OptionsWidget,
  ArrayWidget,
};
