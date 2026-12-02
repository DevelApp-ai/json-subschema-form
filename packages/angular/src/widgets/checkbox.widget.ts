import { Component, computed, input } from "@angular/core";
import type { SubschemaNode, ValidationError } from "@json-subschema-form/core";

@Component({
  standalone: true,
  template: `
    <label [class]="fieldClass()">
      <input class="jsf-input" type="checkbox" [checked]="checkedValue()" (change)="onChange($event)" />
      <span class="jsf-label">{{ labelText() }}{{ requiredStar() }}</span>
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
export class CheckboxWidget {
  readonly node = input.required<SubschemaNode>();
  readonly value = input<unknown>();
  readonly errors = input.required<ValidationError[]>();
  readonly onChange = input.required<(value: unknown) => void>();

  protected readonly labelText = computed(() => this.node().label ?? this.node().pointer);
  protected readonly requiredStar = computed(() => (this.node().required === true ? " *" : ""));
  protected readonly fieldClass = computed(() => {
    const ui = this.node().ui;
    return ui.kind === "field" && ui.classNames !== undefined
      ? `jsf-field jsf-field-boolean ${ui.classNames}`
      : "jsf-field jsf-field-boolean";
  });
  protected readonly checkedValue = computed(() => this.value() === true);

  protected onChange(event: Event): void {
    this.onChange()((event.target as HTMLInputElement).checked);
  }
}
