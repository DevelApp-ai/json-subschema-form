import type { Type } from "@angular/core";
import type { WidgetRegistry } from "./types.ts";
import { ArrayWidget } from "./widgets/array.widget.ts";
import { CheckboxWidget } from "./widgets/checkbox.widget.ts";
import { GroupWidget } from "./widgets/group.widget.ts";
import { NumberWidget } from "./widgets/number.widget.ts";
import { OptionsWidget } from "./widgets/options.widget.ts";
import { SelectWidget } from "./widgets/select.widget.ts";
import { TextWidget } from "./widgets/text.widget.ts";

/** Default widgets keyed by name; jsf-form's `widgets` input merges over it. */
export const DefaultWidgets: WidgetRegistry = {
  text: TextWidget as Type<unknown>,
  number: NumberWidget as Type<unknown>,
  checkbox: CheckboxWidget as Type<unknown>,
  select: SelectWidget as Type<unknown>,
  group: GroupWidget as Type<unknown>,
  options: OptionsWidget as Type<unknown>,
  array: ArrayWidget as Type<unknown>,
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
