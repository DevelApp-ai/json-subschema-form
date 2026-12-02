import { Component, computed, input } from "@angular/core";
import type { SubschemaNode, ValidationError } from "@json-subschema-form/core";
import { JsfNodeComponent } from "../jsf-node.component.ts";

/**
 * Structural widgets receive node lists instead of pre-rendered elements
 * (Angular views cannot cross the template boundary) and render the
 * adapter's own jsf-node component themselves, so widget overrides arrange
 * content but never touch the engine, schema, or data.
 */
@Component({
  standalone: true,
  imports: [JsfNodeComponent],
  template: `
    <fieldset [class]="fieldClass()">
      @if (labelText(); as label) {
        <legend class="jsf-legend">{{ label }}</legend>
      }
      @for (child of children(); track child.id) {
        <jsf-node [nodeId]="child.id" />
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
export class GroupWidget {
  readonly node = input.required<SubschemaNode>();
  readonly value = input<unknown>();
  readonly errors = input.required<ValidationError[]>();
  readonly onChange = input.required<(value: unknown) => void>();
  readonly children = input<SubschemaNode[]>([]);

  protected readonly labelText = computed(() => this.node().label);
  protected readonly fieldClass = computed(() => {
    const ui = this.node().ui;
    return ui.classNames !== undefined ? `jsf-group ${ui.classNames}` : "jsf-group";
  });
}
