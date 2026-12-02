import { Component, computed, input } from "@angular/core";
import type { SubschemaNode, ValidationError } from "@json-subschema-form/core";

/**
 * M13 typed string widgets: the TextWidget markup with a different input
 * type. One shared component body; each subclass pins `inputType`
 * (date, datetime-local, time, email, url, password).
 */
const TEMPLATE = `
    <label [class]="fieldClass()">
      <span class="jsf-label">{{ labelText() }}{{ requiredStar() }}</span>
      <input
        class="jsf-input"
        type="{{ inputType }}"
        [placeholder]="placeholder()"
        [value]="stringValue()"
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
  `;

/** Shared body for the typed string widgets; subclasses pin the input type. */
@Component({ standalone: true, template: TEMPLATE })
export abstract class TypedInputWidget {
  readonly node = input.required<SubschemaNode>();
  readonly value = input<unknown>();
  readonly errors = input.required<ValidationError[]>();
  readonly onChange = input.required<(value: unknown) => void>();

  protected abstract readonly inputType: string;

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
    this.onChange()((event.target as HTMLInputElement).value);
  }
}

@Component({ standalone: true, template: TEMPLATE })
export class DateWidget extends TypedInputWidget {
  protected readonly inputType = "date";
}

@Component({ standalone: true, template: TEMPLATE })
export class DateTimeWidget extends TypedInputWidget {
  protected readonly inputType = "datetime-local";
}

@Component({ standalone: true, template: TEMPLATE })
export class TimeWidget extends TypedInputWidget {
  protected readonly inputType = "time";
}

@Component({ standalone: true, template: TEMPLATE })
export class EmailWidget extends TypedInputWidget {
  protected readonly inputType = "email";
}

@Component({ standalone: true, template: TEMPLATE })
export class UrlWidget extends TypedInputWidget {
  protected readonly inputType = "url";
}

@Component({ standalone: true, template: TEMPLATE })
export class PasswordWidget extends TypedInputWidget {
  protected readonly inputType = "password";
}
