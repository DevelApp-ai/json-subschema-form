import { Component, computed, input } from "@angular/core";
import type { SubschemaNode, ValidationError } from "@json-subschema-form/core";

/** Multiline strings (format: "textarea"); a plain textarea, not an input. */
@Component({
  standalone: true,
  template: `
    <label [class]="fieldClass()">
      <span class="jsf-label">{{ labelText() }}{{ requiredStar() }}</span>
      <textarea
        class="jsf-input"
        rows="3"
        [placeholder]="placeholder()"
        [value]="stringValue()"
        (input)="onInput($event)"
      ></textarea>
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
export class TextareaWidget {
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
  protected readonly stringValue = computed(() => (typeof this.value() === "string" ? this.value() : ""));

  protected onInput(event: Event): void {
    this.onChange()((event.target as HTMLTextAreaElement).value);
  }
}
