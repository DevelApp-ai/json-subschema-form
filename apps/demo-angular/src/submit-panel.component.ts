import { Component, computed, input, signal } from "@angular/core";
import type { FormEngine, SubmitResult } from "@json-subschema-form/core";

@Component({
  selector: "demo-submit",
  standalone: true,
  template: `
    <div class="submit-panel">
      <button type="button" (click)="submit()">Submit</button>
      @if (resultText(); as text) {
        <pre [class]="resultClass()">{{ text }}</pre>
      }
    </div>
  `,
})
export class SubmitPanelComponent {
  /** The form's engine, bound from a jsf-form template reference. */
  readonly engine = input.required<FormEngine>();

  protected readonly result = signal<SubmitResult | null>(null);
  protected readonly resultText = computed(() =>
    this.result() === null ? null : JSON.stringify(this.result(), null, 2),
  );
  protected readonly resultClass = computed(() =>
    this.result()?.ok === true ? "result result-ok" : "result result-error",
  );

  protected submit(): void {
    this.result.set(this.engine().submit());
  }
}
