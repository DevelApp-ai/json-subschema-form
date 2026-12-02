import { Component, computed, input } from "@angular/core";
import type { SubschemaNode, ValidationError } from "@json-subschema-form/core";

@Component({
  standalone: true,
  template: `
    <label [class]="fieldClass()">
      <span class="jsf-label">{{ labelText() }}{{ requiredStar() }}</span>
      <input
        class="jsf-input"
        type="number"
        [placeholder]="placeholder()"
        [value]="numberValue()"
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
export class NumberWidget {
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
  protected readonly placeholder = computed(() => {
    const ui = this.node().ui;
    return ui.kind === "field" ? ui.placeholder : undefined;
  });
  protected readonly helpText = computed(() => {
    const ui = this.node().ui;
    return ui.kind === "field" ? ui.help : undefined;
  });
  protected readonly numberValue = computed(() =>
    typeof this.value() === "number" ? String(this.value()) : "",
  );

  protected onInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.onChange()(raw === "" ? undefined : Number(raw));
  }
}
