import { Component, computed, input } from "@angular/core";
import type { SubschemaNode, ValidationError } from "@json-subschema-form/core";

/** Radio group over the schema enum (UISchema override; enum defaults to select). */
@Component({
  standalone: true,
  template: `
    <fieldset [class]="fieldClass()">
      <legend class="jsf-legend">{{ labelText() }}{{ requiredStar() }}</legend>
      <div class="jsf-radios">
        @for (option of enumOptions(); track $index) {
          <label class="jsf-radio-option">
            <input
              class="jsf-input"
              type="radio"
              name="{{ nodeId() }}"
              [value]="option"
              [checked]="stringValue() === option"
              (change)="onPick($event)"
            />
            <span>{{ option }}</span>
          </label>
        }
      </div>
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
    </fieldset>
  `,
})
export class RadioWidget {
  readonly node = input.required<SubschemaNode>();
  readonly value = input<unknown>();
  readonly errors = input.required<ValidationError[]>();
  readonly onChange = input.required<(value: unknown) => void>();

  protected readonly labelText = computed(() => this.node().label ?? this.node().pointer);
  protected readonly requiredStar = computed(() => (this.node().required === true ? " *" : ""));
  protected readonly nodeId = computed(() => this.node().id);
  protected readonly fieldClass = computed(() => {
    const ui = this.node().ui;
    const base = "jsf-field jsf-field-radio";
    return ui.kind === "field" && ui.classNames !== undefined ? `${base} ${ui.classNames}` : base;
  });
  protected readonly helpText = computed(() => {
    const ui = this.node().ui;
    return ui.kind === "field" ? ui.help : undefined;
  });
  protected readonly enumOptions = computed(() =>
    Array.isArray(this.node().schema.enum) ? (this.node().schema.enum as unknown[]).map((o) => String(o)) : [],
  );
  protected readonly stringValue = computed(() => (typeof this.value() === "string" ? this.value() : ""));

  protected onPick(event: Event): void {
    this.onChange()((event.target as HTMLInputElement).value);
  }
}
