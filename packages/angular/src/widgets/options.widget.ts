import { Component, computed, input } from "@angular/core";
import type { SubschemaNode, ValidationError } from "@json-subschema-form/core";
import { JsfNodeComponent } from "../jsf-node.component.ts";

@Component({
  standalone: true,
  imports: [JsfNodeComponent],
  template: `
    <fieldset [class]="fieldClass()">
      @if (labelText(); as label) {
        <legend class="jsf-legend">{{ label }}</legend>
      }
      <p class="jsf-hint">Fill in the branch that applies.</p>
      @for (option of options(); track option.id; let i = $index) {
        <div class="jsf-branch">
          <h4 class="jsf-branch-title">{{ option.label ?? fallbackTitle(i) }}</h4>
          <jsf-node [nodeId]="option.id" />
        </div>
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
export class OptionsWidget {
  readonly node = input.required<SubschemaNode>();
  readonly value = input<unknown>();
  readonly errors = input.required<ValidationError[]>();
  readonly onChange = input.required<(value: unknown) => void>();
  /** Visible branches (hidden ones filtered by jsf-node before rendering). */
  readonly options = input<SubschemaNode[]>([]);

  protected readonly labelText = computed(() => this.node().label);
  protected readonly fieldClass = computed(() => {
    const ui = this.node().ui;
    return ui.classNames !== undefined ? `jsf-options ${ui.classNames}` : "jsf-options";
  });

  protected fallbackTitle(index: number): string {
    return `Option ${index + 1}`;
  }
}
