import type { Type } from "@angular/core";
import type { WidgetRegistry } from "./types.ts";
import { ArrayWidget } from "./widgets/array.widget.ts";
import { CheckboxWidget } from "./widgets/checkbox.widget.ts";
import { GroupWidget } from "./widgets/group.widget.ts";
import { NumberWidget } from "./widgets/number.widget.ts";
import { OptionsWidget } from "./widgets/options.widget.ts";
import { RadioWidget } from "./widgets/radio.widget.ts";
import { RangeWidget } from "./widgets/range.widget.ts";
import { SelectWidget } from "./widgets/select.widget.ts";
import { TextWidget } from "./widgets/text.widget.ts";
import { TextareaWidget } from "./widgets/textarea.widget.ts";
import {
  DateWidget,
  DateTimeWidget,
  EmailWidget,
  PasswordWidget,
  TimeWidget,
  UrlWidget,
} from "./widgets/typed-input.widget.ts";

/** Default widgets keyed by name; jsf-form's `widgets` input merges over it. */
export const DefaultWidgets: WidgetRegistry = {
  text: TextWidget as Type<unknown>,
  number: NumberWidget as Type<unknown>,
  checkbox: CheckboxWidget as Type<unknown>,
  select: SelectWidget as Type<unknown>,
  textarea: TextareaWidget as Type<unknown>,
  date: DateWidget as Type<unknown>,
  datetime: DateTimeWidget as Type<unknown>,
  time: TimeWidget as Type<unknown>,
  email: EmailWidget as Type<unknown>,
  url: UrlWidget as Type<unknown>,
  password: PasswordWidget as Type<unknown>,
  radio: RadioWidget as Type<unknown>,
  range: RangeWidget as Type<unknown>,
  group: GroupWidget as Type<unknown>,
  options: OptionsWidget as Type<unknown>,
  array: ArrayWidget as Type<unknown>,
};

export {
  TextWidget,
  NumberWidget,
  CheckboxWidget,
  SelectWidget,
  TextareaWidget,
  DateWidget,
  DateTimeWidget,
  TimeWidget,
  EmailWidget,
  UrlWidget,
  PasswordWidget,
  RadioWidget,
  RangeWidget,
  GroupWidget,
  OptionsWidget,
  ArrayWidget,
};
