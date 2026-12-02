import type { WidgetRegistry } from "./types.ts";
import TextWidget from "./widgets/TextWidget.svelte";
import NumberWidget from "./widgets/NumberWidget.svelte";
import CheckboxWidget from "./widgets/CheckboxWidget.svelte";
import SelectWidget from "./widgets/SelectWidget.svelte";
import TextareaWidget from "./widgets/TextareaWidget.svelte";
import DateWidget from "./widgets/DateWidget.svelte";
import DateTimeWidget from "./widgets/DateTimeWidget.svelte";
import TimeWidget from "./widgets/TimeWidget.svelte";
import EmailWidget from "./widgets/EmailWidget.svelte";
import UrlWidget from "./widgets/UrlWidget.svelte";
import PasswordWidget from "./widgets/PasswordWidget.svelte";
import RadioWidget from "./widgets/RadioWidget.svelte";
import RangeWidget from "./widgets/RangeWidget.svelte";
import GroupWidget from "./widgets/GroupWidget.svelte";
import OptionsWidget from "./widgets/OptionsWidget.svelte";
import ArrayWidget from "./widgets/ArrayWidget.svelte";

/**
 * The default widget registry, mirroring the TS adapters'
 * DefaultRenderObjects: unstyled semantic markup over the jsf-* classes.
 * The M13 additions (textarea, date, datetime, time, email, url, password,
 * radio, range) match the other adapters widget-for-widget. Consumers
 * override entries through JsfForm's `widgets` prop.
 */
export const defaultWidgets: WidgetRegistry = {
  text: TextWidget,
  number: NumberWidget,
  checkbox: CheckboxWidget,
  select: SelectWidget,
  textarea: TextareaWidget,
  date: DateWidget,
  datetime: DateTimeWidget,
  time: TimeWidget,
  email: EmailWidget,
  url: UrlWidget,
  password: PasswordWidget,
  radio: RadioWidget,
  range: RangeWidget,
  group: GroupWidget,
  options: OptionsWidget,
  array: ArrayWidget,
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
