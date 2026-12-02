import { Component, computed, input } from "@angular/core";
import type { SubschemaNode, ValidationError } from "@json-subschema-form/core";

/** Number slider (UISchema override); bounds come from minimum/maximum/multipleOf. */
@Component({
  standalone: true,
  template: `
    <label [class]="fieldClass()">
      <span class="jsf-label">{{ labelText() }}{{ requiredStar() }}</span>
      <input
        class="jsf-input"
        type="range"
        [attr.min]="minBound()"
        [attr.max]="maxBound()"
        [attr.step]="stepSize()"
        [value]="numberString()"
        (input)="onInput($event)"
      />
      @if (helpText(); as help) {
        <p class="jsf-help">{{ help }}</p>
      }
      @if (errors().length > 0) {
        <ul class="jsf-errors">
          @for (error of errors(); track $index) {
            <li [class]="'jsf-error jsf-error-' + error.scope">{{ error.message }}</li>
          }
        </ul>
      }
    </label>
  `,
})
export class RangeWidget {
  readonly node = input.required<SubschemaNode>();
  readonly value = input<unknown>();
  readonly errors = input.required<ValidationError[]>();
  readonly onChange = input.required<(value: unknown) => void>();

  protected readonly labelText = computed(() => this.node().label ?? this.node().pointer);
  protected readonly requiredStar = computed(() => (this.node().required === true ? " *" : ""));
  protected readonly fieldClass = computed(() => {
    const ui = this.node().ui;
    return ui.kind === "field" && ui.classNames !== undefined ? `jsf-field ${ui.classNames}` : "jsf-field";
  });
  protected readonly helpText = computed(() => {
    const ui = this.node().ui;
    return ui.kind === "field" ? ui.help : undefined;
  });
  protected readonly minBound = computed(() => {
    const minimum = (this.node().schema as { minimum?: number }).minimum;
    return typeof minimum === "number" ? String(minimum) : undefined;
  });
  protected readonly maxBound = computed(() => {
    const maximum = (this.node().schema as { maximum?: number }).maximum;
    return typeof maximum === "number" ? String(maximum) : undefined;
  });
  protected readonly stepSize = computed(() => {
    const multipleOf = (this.node().schema as { multipleOf?: number }).multipleOf;
    return typeof multipleOf === "number" ? String(multipleOf) : undefined;
  });
  protected readonly numberString = computed(() => (typeof this.value() === "number" ? String(this.value()) : ""));

  protected onInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.onChange()(raw === "" ? undefined : Number(raw));
  }
}
