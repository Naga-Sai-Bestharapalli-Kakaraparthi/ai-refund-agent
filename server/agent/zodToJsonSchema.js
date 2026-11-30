function zodToJsonSchema(schema) {
  if (!schema || !schema._def) return { type: "string" };
  const typeName = schema._def.typeName;

  switch (typeName) {
    case "ZodDefault":
      return { ...zodToJsonSchema(schema._def.innerType), default: schema._def.defaultValue() };
    case "ZodOptional":
      return zodToJsonSchema(schema._def.innerType);
    case "ZodNullable":
      return { ...zodToJsonSchema(schema._def.innerType), nullable: true };
    case "ZodObject": {
      const shape = schema._def.shape();
      const properties = {};
      const required = [];
      for (const [key, value] of Object.entries(shape)) {
        properties[key] = zodToJsonSchema(value);
        if (!value.isOptional() && value._def.typeName !== "ZodDefault") {
          required.push(key);
        }
      }
      return { type: "object", properties, required };
    }
    case "ZodArray":
      return { type: "array", items: zodToJsonSchema(schema._def.type) };
    case "ZodString":
      return { type: "string" };
    case "ZodNumber":
      return { type: "number" };
    case "ZodBoolean":
      return { type: "boolean" };
    case "ZodEnum":
      return { type: "string", enum: schema._def.values };
    case "ZodLiteral":
      return { const: schema._def.value };
    case "ZodUnion":
      return { anyOf: schema._def.options.map(zodToJsonSchema) };
    case "ZodEffects":
      return zodToJsonSchema(schema._def.schema);
    default:
      return { type: "string" };
  }
}

module.exports = zodToJsonSchema;
