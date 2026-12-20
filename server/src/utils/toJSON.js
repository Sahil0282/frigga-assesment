/** Mongoose toJSON options: expose `id`, drop `_id`, `__v` and any internal fields. */
export function cleanJSON(hidden = []) {
  return {
    virtuals: false,
    transform(_doc, ret) {
      ret.id = ret._id.toString();
      delete ret._id;
      delete ret.__v;
      for (const field of hidden) delete ret[field];
      return ret;
    },
  };
}
