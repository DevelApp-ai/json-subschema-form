import {
  defineComponent,
  h,
  provide,
  shallowRef,
  watch,
} from "vue";
import type { PropType } from "vue";
import type { JsonSchema } from "@json-subschema-form/core";
import { createFormEngine } from "@json-subschema-form/core";
import { FormContextKey, buildFormContextValue, type FormContextValue } from "./context.ts";
import { DefaultRenderObjects } from "./RenderObjects.ts";
import { SubFormLogic } from "./SubFormLogic.ts";
import type { PartialRenderObjectRegistry, RenderObjectRegistry } from "./types.ts";

/**
 * Creates the engine (single source of truth), provides it via inject, and
 * renders the subschema tree. The engine identity is held in a shallowRef;
 * changing the identity of schema/initialData/uiSchema/widgets rebuilds it,
 * and the tree remounts against the new engine.
 */
export const FormLogic = defineComponent({
  name: "FormLogic",
  props: {
    schema: { type: Object as PropType<JsonSchema>, required: true },
    /** Any JSON document: object, array, or scalar. */
    initialData: {
      type: [Object, Array, String, Number, Boolean] as PropType<
        Record<string, unknown> | unknown[] | string | number | boolean | null
      >,
      default: undefined,
    },
    uiSchema: { type: Object as PropType<Record<string, unknown>>, default: undefined },
    /** Override or extend the default RenderObjects (same mechanism as React). */
    widgets: { type: Object as PropType<PartialRenderObjectRegistry>, default: undefined },
  },
  setup(props, { slots }) {
    const build = (): FormContextValue => {
      const engine = createFormEngine(props.schema, props.initialData, {
        uiSchema: props.uiSchema,
      });
      const widgets = { ...DefaultRenderObjects, ...props.widgets } as RenderObjectRegistry;
      return buildFormContextValue(engine, widgets);
    };

    const context = shallowRef(build());
    let seq = 0;
    watch(
      [
        () => props.schema,
        () => props.initialData,
        () => props.uiSchema,
        () => props.widgets,
      ],
      () => {
        seq += 1;
        context.value = build();
      },
    );

    provide(FormContextKey, context);

    // The tree remounts against a rebuilt engine (keyed by seq); consumers
    // that swap schemas at runtime should key their slot content too.
    return () => [
      h(SubFormLogic, { key: seq, nodeId: context.value.engine.getTree().id }),
      ...(slots.default?.() ?? []),
    ];
  },
});
