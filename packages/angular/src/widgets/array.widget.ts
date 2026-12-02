import { NgComponentOutlet } from "@angular/common";
import { Component, computed, input } from "@angular/core";
import type { ArrayOperations, SubschemaNode, ValidationError } from "@json-subschema-form/core";
import { defaultItemValue } from "../adapter.ts";
import type { ArrayItemView } from "../types.ts";

@Component({
  standalone: true,
  imports: [NgComponentOutlet],
  template: `
    <fieldset [class]="fieldClass()">
      @if (labelText(); as label) {
        <legend class="jsf-legend">{{ label }} ({{ items().length }})</legend>
      }
      @for (view of itemViews(); track $index; let i = $index) {
        <div class="jsf-item">
          <ng-container *ngComponentOutlet="view.component; inputs: view.inputs" />
          <div class="jsf-item-controls">
            <button type="button" class="jsf-move-up" [disabled]="i === 0" (click)="move(i, i - 1)">
              Move up
            </button>
            <button
              type="button"
              class="jsf-move-down"
              [disabled]="i === items().length - 1"
              (click)="move(i, i + 1)"
            >
              Move down
            </button>
            <button type="button" class="jsf-remove" (click)="remove(i)">Remove</button>
          </div>
        </div>
      }
      <button type="button" class="jsf-add" (click)="add()">Add item</button>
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
export class ArrayWidget {
  readonly node = input.required<SubschemaNode>();
  readonly value = input<unknown>();
  readonly errors = input.required<ValidationError[]>();
  readonly onChange = input.required<(value: unknown) => void>();
  /** M7 engine ops bound to the node's pointer; jsf-node always passes them. */
  readonly operations = input<ArrayOperations | undefined>();
  readonly itemNode = input<SubschemaNode | undefined>();
  /** Per-item widget views pre-computed by jsf-node (the renderItem port). */
  readonly itemViews = input<ArrayItemView[]>([]);

  protected readonly labelText = computed(() => this.node().label);
  protected readonly fieldClass = computed(() => {
    const ui = this.node().ui;
    return ui.classNames !== undefined ? `jsf-array ${ui.classNames}` : "jsf-array";
  });
  protected readonly items = computed(() => (Array.isArray(this.value()) ? (this.value() as unknown[]) : []));

  protected move(from: number, to: number): void {
    this.operations()?.moveItem(from, to);
  }

  protected remove(index: number): void {
    this.operations()?.removeItem(index);
  }

  protected add(): void {
    const ops = this.operations();
    if (ops !== undefined) {
      ops.addItem();
      return;
    }
    this.onChange()([...this.items(), defaultItemValue(this.itemNode())]);
  }
}
